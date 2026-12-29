export interface RuleEntry {
  pattern: string;
  test: (url: string) => boolean;
}

export interface CompiledRules {
  include: RuleEntry[];
  exclude: RuleEntry[];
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

const MALFORMED_SCHEME_RE = /^\*:\/\/https?:\/\//i;

/**
 * Compile a single pattern.
 * - If it contains "*", treat "*" as a wildcard matching any sequence (case-insensitive full match).
 * - Otherwise, match as a case-insensitive substring.
 */
export function toMatcher(pattern: string): (url: string) => boolean {
  if (!pattern.includes("*")) {
    const needle = pattern.toLowerCase();
    return (url) => url.toLowerCase().includes(needle);
  }
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  const re = new RegExp(`^${escaped}$`, "i");
  return (url) => re.test(url);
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
 * Parse multiline close rules and exclude rules.
 * Lines starting with "#" are comments. Lines starting with "!" inside
 * `patternsText` act as inline exclude rules.
 */
export function compileRules(patternsText = "", excludePatternsText = ""): CompiledRules {
  const include: RuleEntry[] = [];
  const exclude: RuleEntry[] = [];

  for (const raw of String(patternsText).split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("!")) {
      const rule = line.slice(1).trim();
      if (rule) exclude.push({ pattern: rule, test: toMatcher(rule) });
    } else {
      include.push({ pattern: line, test: toMatcher(line) });
    }
  }

  for (const raw of String(excludePatternsText).split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    exclude.push({ pattern: line, test: toMatcher(line) });
  }

  return { include, exclude };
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
