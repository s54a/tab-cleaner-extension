import { describe, expect, test } from "bun:test";

import { isDocsEnabled, isEmailAllowed, isOriginAllowed, parseAllowedEmails } from "../src/env";
import { CleanerSettingsSchema, CustomThemeSchema, PushSyncBodySchema } from "../src/schemas";

describe("env guards", () => {
  test("isEmailAllowed fails closed when ALLOWED_EMAILS is empty", () => {
    expect(isEmailAllowed("me@example.com", "")).toBe(false);
    expect(isEmailAllowed("me@example.com", undefined)).toBe(false);
  });

  test("isEmailAllowed matches case-insensitively across CSV list", () => {
    const raw = " Alice@Example.com , bob@test.dev ";
    expect(parseAllowedEmails(raw).size).toBe(2);
    expect(isEmailAllowed("alice@example.com", raw)).toBe(true);
    expect(isEmailAllowed("BOB@TEST.DEV", raw)).toBe(true);
    expect(isEmailAllowed("stranger@evil.com", raw)).toBe(false);
  });

  test("isOriginAllowed checks exact origin allowlist", () => {
    const raw = "chrome-extension://kldfoeangmcleiigffomblapkeocglba, http://localhost:3000";
    expect(isOriginAllowed("chrome-extension://kldfoeangmcleiigffomblapkeocglba", raw)).toBe(true);
    expect(isOriginAllowed("http://localhost:3000", raw)).toBe(true);
    expect(isOriginAllowed("https://evil.example", raw)).toBe(false);
    expect(isOriginAllowed(undefined, raw)).toBe(false);
  });

  test("isDocsEnabled only enables when explicitly true", () => {
    expect(isDocsEnabled("true")).toBe(true);
    expect(isDocsEnabled("TRUE")).toBe(true);
    expect(isDocsEnabled("false")).toBe(false);
    expect(isDocsEnabled(undefined)).toBe(false);
  });
});

describe("zod schemas", () => {
  test("validates CleanerSettings payload", () => {
    const ok = CleanerSettingsSchema.safeParse({
      patterns: "*://x.com/*",
      excludePatterns: "*://music.youtube.com/*",
      intervalMinutes: 30,
      cleanOnStartup: true,
      skipPlaying: true,
      skipActive: true,
      pausedUntil: null,
      maxSavedTabs: 1000,
      maxSessions: 200,
      maxAgeDays: 0,
      theme: "dark",
      palette: "monochrome",
    });
    expect(ok.success).toBe(true);
  });

  test("rejects invalid hex code in CustomThemeSchema", () => {
    const bad = CustomThemeSchema.safeParse({
      id: "custom-1",
      name: "Bad",
      light: {
        bg: "not-a-hex",
        surface: "#fff",
        line: "#eee",
        ink: "#000",
        muted: "#666",
        accent: "#f00",
        keep: "#0f0",
      },
      dark: {
        bg: "#000",
        surface: "#111",
        line: "#222",
        ink: "#fff",
        muted: "#888",
        accent: "#f00",
        keep: "#0f0",
      },
    });
    expect(bad.success).toBe(false);
  });

  test("allows partial PushSyncBodySchema", () => {
    expect(PushSyncBodySchema.safeParse({ customThemes: [] }).success).toBe(true);
    expect(PushSyncBodySchema.safeParse({}).success).toBe(true);
  });
});
