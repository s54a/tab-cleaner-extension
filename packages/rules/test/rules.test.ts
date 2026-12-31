import { describe, expect, test } from "bun:test";

import {
  CLOSE_PRESETS,
  compileRules,
  DEFAULT_CLOSE_PATTERNS,
  DEFAULT_EXCLUDE_PATTERNS,
  isPresetActive,
  isRegexPattern,
  isUrlProtected,
  KEEP_PRESETS,
  matchUrl,
  normalizeProtectedUrl,
  promoteNegatives,
  sanitizePatterns,
  togglePresetLines,
} from "../src/index";

describe("compileRules & matchUrl", () => {
  const defaults = compileRules(DEFAULT_CLOSE_PATTERNS, DEFAULT_EXCLUDE_PATTERNS);

  test("closes YouTube watch & shorts but protects YouTube Music", () => {
    expect(matchUrl("https://www.youtube.com/watch?v=abc", defaults).action).toBe("close");
    expect(matchUrl("https://www.youtube.com/shorts/xyz", defaults).action).toBe("close");
    expect(matchUrl("https://music.youtube.com/watch?v=song1", defaults).action).toBe("keep");
  });

  test("closes X/Twitter, LinkedIn, Instagram", () => {
    expect(matchUrl("https://x.com/home", defaults).action).toBe("close");
    expect(matchUrl("https://mobile.x.com/user/status/123", defaults).action).toBe("close");
    expect(matchUrl("https://twitter.com/explore", defaults).action).toBe("close");
    expect(matchUrl("https://www.linkedin.com/feed/", defaults).action).toBe("close");
    expect(matchUrl("https://www.instagram.com/reels/", defaults).action).toBe("close");
  });

  test("closes Google Search only and spares Gmail/Docs/Drive", () => {
    expect(matchUrl("https://www.google.com/search?q=bun", defaults).action).toBe("close");
    expect(matchUrl("https://www.google.co.in/search?q=rust", defaults).action).toBe("close");
    expect(matchUrl("https://mail.google.com/mail/u/0/#inbox", defaults).action).toBe("none");
    expect(matchUrl("https://docs.google.com/document/d/123", defaults).action).toBe("none");
    expect(matchUrl("https://drive.google.com/drive/my-drive", defaults).action).toBe("none");
  });

  test("protects Spotify, podcasts, and audio sites", () => {
    expect(matchUrl("https://open.spotify.com/track/123", defaults).action).toBe("keep");
    expect(matchUrl("https://podcasts.apple.com/us/podcast/foo", defaults).action).toBe("keep");
    expect(matchUrl("https://play.pocketcasts.com/podcasts", defaults).action).toBe("keep");
    expect(matchUrl("https://soundcloud.com/artist/track", defaults).action).toBe("keep");
    expect(matchUrl("https://overcast.fm/+abc", defaults).action).toBe("keep");
  });

  test("supports inline ! negation and comments", () => {
    const rules = compileRules("# comment\n*://*.youtube.com/watch*\n!music.youtube.com");
    expect(matchUrl("https://www.youtube.com/watch?v=1", rules).action).toBe("close");
    expect(matchUrl("https://music.youtube.com/watch?v=1", rules).action).toBe("keep");
  });

  test("matches substring rules case-insensitively when no wildcard is present", () => {
    const rules = compileRules("reddit.com/r/memes");
    expect(matchUrl("https://www.REDDIT.com/r/memes/hot", rules).action).toBe("close");
    expect(matchUrl("https://www.reddit.com/r/rust", rules).action).toBe("none");
  });
  test("supports universal /regex/flags syntax and reports invalid regexes", () => {
    expect(isRegexPattern("/youtube\\.com\\/(watch|shorts)/i")).toBe(true);
    expect(isRegexPattern("*://youtube.com/*")).toBe(false);

    const rules = compileRules(
      "/^https:\\/\\/(www\\.)?youtube\\.com\\/(watch|shorts)/i\n/[unclosed/",
      "/music\\.youtube\\.com/i",
    );
    expect(rules.errors.length).toBe(1);
    expect(rules.errors[0]?.line).toBe("/[unclosed/");
    expect(matchUrl("https://www.youtube.com/watch?v=123", rules).action).toBe("close");
    expect(matchUrl("https://youtube.com/shorts/abc", rules).action).toBe("close");
    expect(matchUrl("https://music.youtube.com/watch?v=123", rules).action).toBe("keep");
  });

  test("promoteNegatives moves inline !rules into excludePatterns without duplicates", () => {
    const moved = promoteNegatives(
      "*://*.youtube.com/watch*\n!music.youtube.com\n!/podcast/i",
      "music.youtube.com",
    );
    expect(moved.moved).toEqual(["music.youtube.com", "/podcast/i"]);
    expect(moved.patterns).toBe("*://*.youtube.com/watch*");
    expect(moved.excludePatterns).toBe("music.youtube.com\n/podcast/i");
  });
});

describe("sanitizePatterns", () => {
  test("removes malformed *://https:// rules", () => {
    const input =
      "*://*.youtube.com/watch*\n*://https://www.youtube.com/*\n*://http://example.com/*";
    const result = sanitizePatterns(input);
    expect(result.changed).toBe(true);
    expect(result.removed).toEqual(["*://https://www.youtube.com/*", "*://http://example.com/*"]);
    expect(result.text).toBe("*://*.youtube.com/watch*");
  });
});

describe("presets", () => {
  test("default rules activate all built-in close & keep presets", () => {
    for (const preset of CLOSE_PRESETS) {
      expect(isPresetActive(DEFAULT_CLOSE_PATTERNS, preset.patterns)).toBe(true);
    }
    for (const preset of KEEP_PRESETS) {
      expect(isPresetActive(DEFAULT_EXCLUDE_PATTERNS, preset.patterns)).toBe(true);
    }
  });

  test("togglePresetLines adds and removes preset patterns cleanly", () => {
    const xPreset = CLOSE_PRESETS.find((p) => p.id === "x")!;
    const added = togglePresetLines("", xPreset.patterns);
    expect(isPresetActive(added, xPreset.patterns)).toBe(true);
    const removed = togglePresetLines(added, xPreset.patterns);
    expect(isPresetActive(removed, xPreset.patterns)).toBe(false);
    expect(removed).toBe("");
  });
});

describe("protectedUrls", () => {
  test("matches exact URLs ignoring hash, www, trailing slash, and YouTube timestamps", () => {
    const saved = [
      "https://www.youtube.com/watch?v=1_G_7t5_14I",
      "https://podcasts.apple.com/us/podcast/naval/id1454097755",
    ];
    expect(isUrlProtected("https://youtube.com/watch?v=1_G_7t5_14I&t=642s#top", saved)).toBe(true);
    expect(isUrlProtected("https://www.youtube.com/watch?v=1_G_7t5_14I&si=abc123", saved)).toBe(
      true,
    );
    expect(isUrlProtected("https://www.youtube.com/watch?v=otherVideo", saved)).toBe(false);
    expect(isUrlProtected("https://podcasts.apple.com/us/podcast/naval/id1454097755/", saved)).toBe(
      true,
    );
    expect(normalizeProtectedUrl("https://www.youtube.com/watch?v=abc&t=12s")).toBe(
      "https://youtube.com/watch?v=abc",
    );
  });
});
