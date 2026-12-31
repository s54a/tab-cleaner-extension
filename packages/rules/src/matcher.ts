export interface RuleEntry {
  pattern: string;
  kind: "regex" | "wildcard" | "substring";
  test: (url: string) => boolean;
}

export interface CompiledRules {
  include: RuleEntry[];
  exclude: RuleEntry[];
  errors: RuleValidationError[];
}

export interface RuleValidationError {
  line: string;
  reason: string;
  source: "close" | "keep";
}

export interface RuleMatchResult {
  action: "close" | "keep" | "none";
  matchedRule: string | null;
}

export interface SanitizeResult {
  text: string;
  removed: string[];
  changed: boolean;
}

export interface PromoteNegativesResult {
  patterns: string;
  excludePatterns: string;
  moved: string[];
}

const MALFORMED_SCHEME_RE = /^\*:\/\/https?:\/\//i;
const REGEX_LITERAL_RE = /^\/(.+)\/([dgimsuvy]*)$/;

function parseRegexLiteral(pattern: string): RegExp | null {
  const match = REGEX_LITERAL_RE.exec(pattern);
  if (!match || match[1] === undefined) return null;
  const source = match[1];
  const flags = (match[2] ?? "").replace(/g/g, "").replace(/y/g, "");
  return new RegExp(source, flags);
}

export function isRegexPattern(pattern: string): boolean {
  return REGEX_LITERAL_RE.test(pattern.trim());
}

/**
 * Normalize a specific URL for exact-match protection.
 * Strips `#hash`, trailing slashes, and YouTube timestamp (`&t=...`) so a saved
 * video or podcast stays protected even as playback time advances.
 */
export function normalizeProtectedUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  try {
    const u = new URL(trimmed);
    u.hash = "";
    const host = u.hostname.replace(/^www\./i, "").toLowerCase();
    u.hostname = host;
    if (host.endsWith("youtube.com") || host === "youtu.be") {
      u.searchParams.delete("t");
      u.searchParams.delete("feature");
      u.searchParams.delete("si");
    }
    return u.toString().replace(/\/$/, "");
  } catch {
    return trimmed.toLowerCase().replace(/\/$/, "");
  }
}

export function isUrlProtected(url: string, protectedUrls: readonly string[] = []): boolean {
  if (!url || protectedUrls.length === 0) return false;
  const target = normalizeProtectedUrl(url);
  if (!target) return false;
  return protectedUrls.some((entry) => normalizeProtectedUrl(entry) === target);
}

/**
 * Compile a single pattern:
 * - `/pattern/flags` -> universal JavaScript RegExp (case-sensitive unless `i` flag given)
 * - Contains `*` -> wildcard full URL match (case-insensitive)
 * - Otherwise -> plain substring match (case-insensitive)
 */
export function toMatcher(pattern: string): (url: string) => boolean {
  const entry = buildRuleEntry(pattern);
  return entry.entry ? entry.entry.test : () => false;
}

function buildRuleEntry(
  pattern: string,
): { entry: RuleEntry; error?: undefined } | { entry: null; error: string } {
  const trimmed = pattern.trim();
  if (REGEX_LITERAL_RE.test(trimmed)) {
    try {
      const re = parseRegexLiteral(trimmed);
      if (!re) return { entry: null, error: "Invalid regex syntax" };
      return {
        entry: {
          pattern: trimmed,
          kind: "regex",
          test: (url) => re.test(url),
        },
      };
    } catch (err) {
      return {
        entry: null,
        error: err instanceof Error ? err.message : "Invalid regex syntax",
      };
    }
  }

  if (trimmed.includes("*")) {
    const escaped = trimmed.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    const re = new RegExp(`^${escaped}$`, "i");
    return {
      entry: {
        pattern: trimmed,
        kind: "wildcard",
        test: (url) => re.test(url),
      },
    };
  }

  const needle = trimmed.toLowerCase();
  return {
    entry: {
      pattern: trimmed,
      kind: "substring",
      test: (url) => url.toLowerCase().includes(needle),
    },
  };
}

/**
 * Remove impossible wildcard rules such as "*://https://www.youtube.com/*".
 */
export function sanitizePatterns(text = ""): SanitizeResult {
  const lines = String(text).split("\n");
  const kept: string[] = [];
  const removed: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (MALFORMED_SCHEME_RE.test(trimmed)) {
      removed.push(trimmed);
      continue;
    }
    kept.push(line);
  }

  return {
    text: kept.join("\n"),
    removed,
    changed: removed.length > 0,
  };
}

/**
 * Move inline negative rules (`!rule`) from Close rules into Never close (deduplicated).
 */
export function promoteNegatives(
  patternsText = "",
  excludePatternsText = "",
): PromoteNegativesResult {
  const patternLines = String(patternsText)
    .split("\n")
    .map((l) => l.replace(/\r$/, ""));
  const excludeLines = String(excludePatternsText)
    .split("\n")
    .map((l) => l.replace(/\r$/, ""));
  const existingExclude = new Set(excludeLines.map((l) => l.trim()).filter(Boolean));

  const keptPatterns: string[] = [];
  const moved: string[] = [];

  for (const raw of patternLines) {
    const trimmed = raw.trim();
    if (trimmed.startsWith("!")) {
      const rule = trimmed.slice(1).trim();
      if (rule) {
        if (!existingExclude.has(rule)) {
          excludeLines.push(rule);
          existingExclude.add(rule);
        }
        moved.push(rule);
      }
      continue;
    }
    keptPatterns.push(raw);
  }

  if (moved.length === 0) {
    return {
      patterns: patternsText,
      excludePatterns: excludePatternsText,
      moved,
    };
  }

  return {
    patterns: keptPatterns
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
    excludePatterns: excludeLines
      .join("\n")
      .replace(/^\n+|\n+$/g, "")
      .replace(/\n{3,}/g, "\n\n"),
    moved,
  };
}

/**
 * Parse multiline close rules and exclude rules.
 * Supports `/regex/flags`, `*` wildcards, plain substrings, `#` comments,
 * and inline `!rule` exclusions. Invalid regexes are captured in `errors`.
 */
export function compileRules(patternsText = "", excludePatternsText = ""): CompiledRules {
  const include: RuleEntry[] = [];
  const exclude: RuleEntry[] = [];
  const errors: RuleValidationError[] = [];

  for (const raw of String(patternsText).split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("!")) {
      const rule = line.slice(1).trim();
      if (!rule) continue;
      const built = buildRuleEntry(rule);
      if (built.entry) exclude.push(built.entry);
      else errors.push({ line, reason: built.error, source: "close" });
    } else {
      const built = buildRuleEntry(line);
      if (built.entry) include.push(built.entry);
      else errors.push({ line, reason: built.error, source: "close" });
    }
  }

  for (const raw of String(excludePatternsText).split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const built = buildRuleEntry(line);
    if (built.entry) exclude.push(built.entry);
    else errors.push({ line, reason: built.error, source: "keep" });
  }

  return { include, exclude, errors };
}

/**
 * Evaluate a URL against compiled rules. Exclude rules always win.
 */
export function matchUrl(url: string, rules: CompiledRules): RuleMatchResult {
  if (!url) return { action: "none", matchedRule: null };

  for (const entry of rules.exclude) {
    if (entry.test(url)) {
      return { action: "keep", matchedRule: entry.pattern };
    }
  }

  for (const entry of rules.include) {
    if (entry.test(url)) {
      return { action: "close", matchedRule: entry.pattern };
    }
  }

  return { action: "none", matchedRule: null };
}

export function extractLines(text: string): string[] {
  return String(text)
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => Boolean(line) && !line.startsWith("#"));
}

export function togglePresetLines(text: string, presetPatterns: readonly string[]): string {
  const lines = String(text)
    .split("\n")
    .map((line) => line.replace(/\r$/, ""));
  const activeSet = new Set(lines.map((line) => line.trim()));
  const allActive = presetPatterns.every((p) => activeSet.has(p));

  if (allActive) {
    const drop = new Set(presetPatterns);
    const next = lines.filter((line) => !drop.has(line.trim()));
    return next
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  const missing = presetPatterns.filter((p) => !activeSet.has(p));
  const base = text.trim();
  return base ? `${base}\n${missing.join("\n")}` : missing.join("\n");
}

export function isPresetActive(text: string, presetPatterns: readonly string[]): boolean {
  const activeSet = new Set(
    String(text)
      .split("\n")
      .map((line) => line.trim()),
  );
  return presetPatterns.length > 0 && presetPatterns.every((p) => activeSet.has(p));
}
