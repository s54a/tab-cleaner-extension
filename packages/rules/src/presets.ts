export interface RulePreset {
  id: string;
  label: string;
  kind: "close" | "keep";
  description: string;
  patterns: readonly string[];
}

export const CLOSE_PRESETS: readonly RulePreset[] = [
  {
    id: "youtube",
    label: "YouTube",
    kind: "close",
    description: "Video & Shorts pages (pair with Never close for YouTube Music)",
    patterns: ["*://*.youtube.com/watch*", "*://*.youtube.com/shorts/*"],
  },
  {
    id: "x",
    label: "X / Twitter",
    kind: "close",
    description: "All x.com and twitter.com tabs",
    patterns: ["*://x.com/*", "*://*.x.com/*", "*://twitter.com/*", "*://*.twitter.com/*"],
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    kind: "close",
    description: "All LinkedIn tabs",
    patterns: ["*://linkedin.com/*", "*://*.linkedin.com/*"],
  },
  {
    id: "instagram",
    label: "Instagram",
    kind: "close",
    description: "All Instagram tabs",
    patterns: ["*://instagram.com/*", "*://*.instagram.com/*"],
  },
  {
    id: "google-search",
    label: "Google Search",
    kind: "close",
    description: "Search results only (leaves Gmail, Docs, Drive, Maps alone)",
    patterns: ["*://*.google.*/search*", "*://google.*/search*"],
  },
];

export const KEEP_PRESETS: readonly RulePreset[] = [
  {
    id: "youtube-music",
    label: "YouTube Music",
    kind: "keep",
    description: "Protects music.youtube.com from *.youtube.com rules",
    patterns: ["*://music.youtube.com/*"],
  },
  {
    id: "spotify",
    label: "Spotify",
    kind: "keep",
    description: "Keep Spotify web player open",
    patterns: ["*://open.spotify.com/*", "*://*.spotify.com/*"],
  },
  {
    id: "podcasts",
    label: "Podcasts",
    kind: "keep",
    description: "Apple Podcasts, Pocket Casts, Overcast, Castro",
    patterns: [
      "*://podcasts.apple.com/*",
      "*://*.pocketcasts.com/*",
      "*://overcast.fm/*",
      "*://castro.fm/*",
    ],
  },
  {
    id: "audio",
    label: "Music & Audio",
    kind: "keep",
    description: "SoundCloud, Bandcamp, Audible, Tidal, Deezer",
    patterns: [
      "*://soundcloud.com/*",
      "*://*.soundcloud.com/*",
      "*://*.bandcamp.com/*",
      "*://*.audible.com/*",
      "*://*.audible.in/*",
      "*://listen.tidal.com/*",
      "*://*.deezer.com/*",
    ],
  },
];

export const DEFAULT_CLOSE_PATTERNS = [
  "# YouTube (videos & shorts)",
  "*://*.youtube.com/watch*",
  "*://*.youtube.com/shorts/*",
  "",
  "# Social feeds",
  "*://x.com/*",
  "*://*.x.com/*",
  "*://twitter.com/*",
  "*://*.twitter.com/*",
  "*://linkedin.com/*",
  "*://*.linkedin.com/*",
  "*://instagram.com/*",
  "*://*.instagram.com/*",
  "",
  "# Google Search (results only)",
  "*://*.google.*/search*",
  "*://google.*/search*",
].join("\n");

export const DEFAULT_EXCLUDE_PATTERNS = [
  "# Music",
  "*://music.youtube.com/*",
  "*://open.spotify.com/*",
  "*://*.spotify.com/*",
  "*://soundcloud.com/*",
  "*://*.soundcloud.com/*",
  "*://*.bandcamp.com/*",
  "*://listen.tidal.com/*",
  "*://*.deezer.com/*",
  "",
  "# Podcasts & audiobooks",
  "*://podcasts.apple.com/*",
  "*://*.pocketcasts.com/*",
  "*://overcast.fm/*",
  "*://castro.fm/*",
  "*://*.audible.com/*",
  "*://*.audible.in/*",
].join("\n");
