import { describe, expect, test } from "bun:test";

import {
  buildClipboardExport,
  buildFileExport,
  type CleanSession,
  groupByWebsite,
  mergeSessions,
  migrateLegacySaved,
  parseImportJson,
  removeTabsByKey,
  tabSelectionKey,
  trimSessions,
} from "../src/index";

const sampleSessions: CleanSession[] = [
  {
    id: "s1",
    closedAt: 2000,
    reason: "timer",
    tabs: [
      { id: "t1", url: "https://www.youtube.com/watch?v=1", title: "Video 1" },
      { id: "t2", url: "https://x.com/home", title: "X Home" },
    ],
  },
  {
    id: "s2",
    closedAt: 1000,
    reason: "manual",
    tabs: [{ id: "t3", url: "https://youtube.com/watch?v=2", title: "Video 2" }],
  },
];

describe("groupByWebsite", () => {
  test("groups across sessions and normalizes www prefix", () => {
    const groups = groupByWebsite(sampleSessions);
    expect(groups[0]?.domain).toBe("youtube.com");
    expect(groups[0]?.tabs.length).toBe(2);
    expect(groups[1]?.domain).toBe("x.com");
    expect(groups[1]?.tabs.length).toBe(1);
  });
});

describe("removeTabsByKey", () => {
  test("removes selected tabs and drops empty sessions", () => {
    const keys = new Set([tabSelectionKey("s1", "t1"), tabSelectionKey("s2", "t3")]);
    const res = removeTabsByKey(sampleSessions, keys);
    expect(res.removedCount).toBe(2);
    expect(res.sessions.length).toBe(1);
    expect(res.sessions[0]?.tabs.map((t) => t.id)).toEqual(["t2"]);
  });
});

describe("migrateLegacySaved", () => {
  test("groups flat v1 entries by closedAt and reason", () => {
    const migrated = migrateLegacySaved([
      { url: "https://x.com/1", title: "One", closedAt: 500, reason: "timer" },
      { url: "https://x.com/2", title: "Two", closedAt: 500, reason: "timer" },
      { url: "https://instagram.com/a", closedAt: 900, reason: "startup" },
    ]);
    expect(migrated.length).toBe(2);
    expect(migrated[0]?.reason).toBe("startup");
    expect(migrated[1]?.tabs.length).toBe(2);
    expect(migrated[1]?.tabs[0]?.id).toBeTruthy();
  });
});

describe("import & export", () => {
  test("round-trips v2 export JSON", () => {
    const exported = buildFileExport(sampleSessions);
    expect(exported.truncated).toBe(false);
    const parsed = parseImportJson(exported.json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.sourceFormat).toBe("v2");
      expect(parsed.tabCount).toBe(3);
    }
  });

  test("imports v1 session array and v1 flat array", () => {
    const v1Sessions = parseImportJson(
      JSON.stringify([
        {
          id: "old",
          closedAt: "2026-12-29T10:00:00.000Z",
          reason: "timer",
          tabs: [{ url: "https://x.com", title: "X" }],
        },
      ]),
    );
    expect(v1Sessions.ok && v1Sessions.sourceFormat).toBe("v1-sessions");

    const v1Flat = parseImportJson(
      JSON.stringify([
        { url: "https://linkedin.com", title: "LI", closedAt: 1000, reason: "manual" },
      ]),
    );
    expect(v1Flat.ok && v1Flat.sourceFormat).toBe("v1-flat");
  });

  test("rejects malformed import JSON cleanly", () => {
    expect(parseImportJson("").ok).toBe(false);
    expect(parseImportJson("{nope").ok).toBe(false);
    expect(parseImportJson(JSON.stringify({ hello: "world" })).ok).toBe(false);
  });

  test("buildClipboardExport enforces safe byte and tab limits", () => {
    const bigSession: CleanSession = {
      id: "big",
      closedAt: Date.now(),
      reason: "timer",
      tabs: Array.from({ length: 40 }, (_, i) => ({
        id: `b${i}`,
        url: `https://example.com/item/${i}?pad=${"x".repeat(120)}`,
        title: `Very long title number ${i}`,
      })),
    };
    const res = buildClipboardExport([bigSession], { maxBytes: 2500, maxTabs: 100 });
    expect(res.truncated).toBe(true);
    expect(res.byteLength).toBeLessThanOrEqual(2500);
    expect(res.tabCount).toBeGreaterThan(0);
    expect(res.tabCount).toBeLessThan(40);
  });

  test("mergeSessions deduplicates URLs within matching session IDs", () => {
    const merged = mergeSessions(
      sampleSessions,
      [
        {
          id: "s1",
          closedAt: 2000,
          reason: "timer",
          tabs: [
            { id: "dup", url: "https://x.com/home", title: "X Home" },
            { id: "new", url: "https://instagram.com/", title: "IG" },
          ],
        },
      ],
      "merge",
      { maxSavedTabs: 100, maxSessions: 20, maxAgeDays: 0 },
    );
    const s1 = merged.find((s) => s.id === "s1");
    expect(s1?.tabs.length).toBe(3);
  });
});

describe("trimSessions", () => {
  test("prunes sessions older than maxAgeDays", () => {
    const now = 10 * 24 * 60 * 60 * 1000;
    const trimmed = trimSessions(
      [
        {
          id: "old",
          closedAt: 1000,
          reason: "manual",
          tabs: [{ id: "1", url: "https://a.com", title: "A" }],
        },
        {
          id: "fresh",
          closedAt: now - 1000,
          reason: "manual",
          tabs: [{ id: "2", url: "https://b.com", title: "B" }],
        },
      ],
      { maxSavedTabs: 100, maxSessions: 10, maxAgeDays: 3 },
      now,
    );
    expect(trimmed.map((s) => s.id)).toEqual(["fresh"]);
  });
});
