import { makeId, normalizeReason } from "./sessions";
import type { CleanSession, LegacySavedEntry, SavedTab } from "./types";

function ensureTab(raw: unknown, fallbackPrefix: string, index: number): SavedTab | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const url = typeof obj.url === "string" ? obj.url.trim() : "";
  if (!url) return null;

  const title = typeof obj.title === "string" && obj.title.trim() ? obj.title : url;
  const favIconUrl = typeof obj.favIconUrl === "string" ? obj.favIconUrl : "";
  const id =
    typeof obj.id === "string" && obj.id.trim()
      ? obj.id
      : makeId(`${fallbackPrefix}-t${index}`);

  return { id, url, title, ...(favIconUrl ? { favIconUrl } : {}) };
}

/**
 * Normalize v1.x session objects (which lacked per-tab IDs) into v2 CleanSessions.
 */
export function normalizeSessions(raw: unknown): CleanSession[] {
  if (!Array.isArray(raw)) return [];

  const result: CleanSession[] = [];
  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    if (!Array.isArray(obj.tabs)) continue;

    const closedAtRaw = obj.closedAt;
    const closedAt =
      typeof closedAtRaw === "number"
        ? closedAtRaw
        : typeof closedAtRaw === "string"
          ? Date.parse(closedAtRaw) || Date.now()
          : Date.now();

    const id = typeof obj.id === "string" && obj.id.trim() ? obj.id : makeId(`s${i}`, closedAt);
    const tabs: SavedTab[] = [];
    for (let j = 0; j < obj.tabs.length; j++) {
      const tab = ensureTab(obj.tabs[j], id, j);
      if (tab) tabs.push(tab);
    }

    if (tabs.length > 0) {
      result.push({
        id,
        closedAt,
        reason: normalizeReason(obj.reason),
        tabs,
      });
    }
  }

  return result.sort((a, b) => b.closedAt - a.closedAt);
}

/**
 * Convert legacy flat `saved` array (v1.0) into grouped v2 CleanSessions.
 */
export function migrateLegacySaved(saved: LegacySavedEntry[] | undefined): CleanSession[] {
  if (!Array.isArray(saved) || saved.length === 0) return [];

  const groups = new Map<string, CleanSession>();
  for (let i = 0; i < saved.length; i++) {
    const item = saved[i];
    if (!item || typeof item.url !== "string" || !item.url.trim()) continue;
    const closedAt = Number(item.closedAt) || Date.now();
    const reason = normalizeReason(item.reason);
    const key = `${closedAt}|${reason}`;

    let group = groups.get(key);
    if (!group) {
      group = {
        id: makeId("legacy", closedAt),
        closedAt,
        reason,
        tabs: [],
      };
      groups.set(key, group);
    }

    group.tabs.push({
      id: makeId(`lt${i}`, closedAt),
      url: item.url.trim(),
      title: item.title?.trim() || item.url.trim(),
      ...(item.favIconUrl ? { favIconUrl: item.favIconUrl } : {}),
    });
  }

  return [...groups.values()].sort((a, b) => b.closedAt - a.closedAt);
}
