import { migrateLegacySaved, normalizeSessions } from "./migrate";
import { dedupeSessionTabs, trimSessions } from "./sessions";
import {
  type CleanSession,
  EXPORT_SCHEMA_VERSION,
  type LegacySavedEntry,
  SAFE_CLIPBOARD_MAX_BYTES,
  SAFE_CLIPBOARD_MAX_TABS,
} from "./types";

export interface ExportEnvelope {
  app: "tab-cleaner";
  version: number;
  exportedAt: string;
  sessionCount: number;
  tabCount: number;
  truncated?: boolean;
  sessions: Array<{
    id: string;
    closedAt: string;
    reason: CleanSession["reason"];
    tabs: CleanSession["tabs"];
  }>;
}

export interface ExportResult {
  json: string;
  byteLength: number;
  sessionCount: number;
  tabCount: number;
  totalTabsAvailable: number;
  truncated: boolean;
}

export interface ImportParseResult {
  ok: true;
  sessions: CleanSession[];
  tabCount: number;
  sourceFormat: "v2" | "v1-sessions" | "v1-flat";
}

export interface ImportErrorResult {
  ok: false;
  error: string;
}

function serializeSessions(sessions: CleanSession[], truncated = false): ExportResult {
  const mapped = sessions.map((s) => ({
    id: s.id,
    closedAt: new Date(s.closedAt).toISOString(),
    reason: s.reason,
    tabs: s.tabs,
  }));
  const tabCount = mapped.reduce((sum, s) => sum + s.tabs.length, 0);
  const envelope: ExportEnvelope = {
    app: "tab-cleaner",
    version: EXPORT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    sessionCount: mapped.length,
    tabCount,
    ...(truncated ? { truncated: true } : {}),
    sessions: mapped,
  };
  const json = JSON.stringify(envelope, null, 2);
  return {
    json,
    byteLength: new TextEncoder().encode(json).byteLength,
    sessionCount: mapped.length,
    tabCount,
    totalTabsAvailable: tabCount,
    truncated,
  };
}

export function buildFileExport(sessions: CleanSession[]): ExportResult {
  return serializeSessions(sessions, false);
}

/**
 * Build a clipboard-safe export JSON, keeping the newest sessions/tabs
 * under both `maxTabs` and `maxBytes` so large archives don't freeze the clipboard.
 */
export function buildClipboardExport(
  sessions: CleanSession[],
  options: { maxBytes?: number; maxTabs?: number } = {},
): ExportResult {
  const maxBytes = options.maxBytes ?? SAFE_CLIPBOARD_MAX_BYTES;
  const maxTabs = options.maxTabs ?? SAFE_CLIPBOARD_MAX_TABS;
  const totalTabsAvailable = sessions.reduce((sum, s) => sum + s.tabs.length, 0);

  const sorted = [...sessions].sort((a, b) => b.closedAt - a.closedAt);
  const full = serializeSessions(sorted, false);
  if (full.byteLength <= maxBytes && full.tabCount <= maxTabs) {
    return { ...full, totalTabsAvailable };
  }

  const kept: CleanSession[] = [];
  let count = 0;
  for (const session of sorted) {
    const remaining = maxTabs - count;
    if (remaining <= 0) break;

    const candidateTabs =
      session.tabs.length <= remaining ? session.tabs : session.tabs.slice(0, remaining);
    const candidate = [...kept, { ...session, tabs: candidateTabs }];
    const serialized = serializeSessions(candidate, true);
    if (serialized.byteLength <= maxBytes) {
      kept.push({ ...session, tabs: candidateTabs });
      count += candidateTabs.length;
    } else if (kept.length === 0) {
      // Binary-search how many tabs from the newest session fit inside maxBytes.
      let lo = 1;
      let hi = candidateTabs.length;
      let best = 0;
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        const test = serializeSessions([{ ...session, tabs: candidateTabs.slice(0, mid) }], true);
        if (test.byteLength <= maxBytes) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      if (best > 0) {
        kept.push({ ...session, tabs: candidateTabs.slice(0, best) });
        count += best;
      }
      break;
    } else {
      break;
    }
  }

  return {
    ...serializeSessions(kept, true),
    totalTabsAvailable,
  };
}

/**
 * Accepts v2 envelopes, v1.x session arrays, or v1.0 flat closed-tab arrays.
 */
export function parseImportJson(rawText: string): ImportParseResult | ImportErrorResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, error: "Input is empty." };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: "Invalid JSON. Check for syntax errors and try again." };
  }

  let sessions: CleanSession[] = [];
  let sourceFormat: ImportParseResult["sourceFormat"] = "v2";

  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    const envelope = parsed as Record<string, unknown>;
    if (!Array.isArray(envelope.sessions)) {
      return { ok: false, error: "JSON object must contain a `sessions` array." };
    }
    sessions = normalizeSessions(envelope.sessions);
    sourceFormat = "v2";
  } else if (Array.isArray(parsed)) {
    const looksLikeSessions = parsed.some(
      (item) => item && typeof item === "object" && Array.isArray((item as { tabs?: unknown }).tabs),
    );
    if (looksLikeSessions) {
      sessions = normalizeSessions(parsed);
      sourceFormat = "v1-sessions";
    } else {
      sessions = migrateLegacySaved(parsed as LegacySavedEntry[]);
      sourceFormat = "v1-flat";
    }
  } else {
    return { ok: false, error: "Expected a Tab Cleaner export object or array." };
  }

  if (sessions.length === 0) {
    return { ok: false, error: "No valid tabs found in this import." };
  }

  const tabCount = sessions.reduce((sum, s) => sum + s.tabs.length, 0);
  return { ok: true, sessions, tabCount, sourceFormat };
}

export function mergeSessions(
  existing: CleanSession[],
  incoming: CleanSession[],
  mode: "merge" | "replace",
  limits: { maxSavedTabs: number; maxSessions: number; maxAgeDays: number },
): CleanSession[] {
  if (mode === "replace") {
    return trimSessions(incoming, limits);
  }

  const byId = new Map<string, CleanSession>();
  for (const s of existing) {
    byId.set(s.id, { ...s, tabs: dedupeSessionTabs(s.tabs) });
  }
  for (const s of incoming) {
    const match = byId.get(s.id);
    if (match) {
      byId.set(s.id, { ...match, tabs: dedupeSessionTabs([...match.tabs, ...s.tabs]) });
    } else {
      byId.set(s.id, { ...s, tabs: dedupeSessionTabs(s.tabs) });
    }
  }

  return trimSessions([...byId.values()], limits);
}
