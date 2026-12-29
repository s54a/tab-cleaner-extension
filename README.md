# Tab Cleaner

[![CI](https://github.com/s54a/tab-cleaner-extension/actions/workflows/ci.yml/badge.svg)](https://github.com/s54a/tab-cleaner-extension/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/s54a/tab-cleaner-extension)](https://github.com/s54a/tab-cleaner-extension/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

A lightweight, cross-browser extension that automatically closes distracting tabs on a schedule or at browser startup and archives them so you can restore by **session**, by **website**, or via **multi-select**.

> 100% local — no telemetry, no accounts required, zero background tracking.

## Screenshots

| Archive (Pure Monochrome · Dark)                        | Archive (Zinc & Cobalt · Light)                           |
| ------------------------------------------------------- | --------------------------------------------------------- |
| ![Archive dark mode](docs/screenshots/archive-dark.png) | ![Archive light mode](docs/screenshots/archive-light.png) |

| Rules & Live Match Preview (Obsidian & Emerald)                  | Settings & Custom Themes                                          |
| ---------------------------------------------------------------- | ----------------------------------------------------------------- |
| ![Rules and live match preview](docs/screenshots/rules-dark.png) | ![Settings and custom themes](docs/screenshots/settings-dark.png) |

## Features

- **Flexible rule engine (`@tab-cleaner/rules`)**:
  - One pattern per line with `*` wildcards, case-insensitive substring matching, `#` comments, and inline `!rule` exclusions.
  - Dedicated **Never close** allowlist so protected sites (like YouTube Music, Spotify, and podcasts) are never closed even if broader patterns match.
  - Built-in one-click presets:
    - **Close**: YouTube (watch & Shorts), X / Twitter, LinkedIn, Instagram, Google Search (leaves Gmail/Docs/Drive alone).
    - **Never close**: YouTube Music, Spotify, Podcasts (Apple Podcasts, Pocket Casts, Overcast, Castro), Music & Audio (SoundCloud, Bandcamp, Audible, Tidal, Deezer).
  - Auto-sanitizes malformed `*://https://...` rules on load.
- **Full-tab archival dashboard (`apps/extension`)**:
  - Clicking the toolbar icon opens (or focuses) the full dashboard tab.
  - Switch between **Sessions** view (grouped by cleanup run & trigger: `manual` / `timer` / `startup`) and **Websites** view (grouped by domain).
  - **Restore** individually, per session, per website, or directly into a **Tab Group** (Chromium).
  - **`Ctrl/Cmd+Click` & `Shift+Click` multi-select** (+ `Ctrl/Cmd+A` for visible tabs) with a floating action bar to restore, group, or delete selected tabs.
  - **Undo toast** after deleting tabs, sessions, or clearing the archive.
  - **Live open-tab match preview** showing exactly which rule matched each open tab.
  - **Pause / snooze timer** (`1h` / `24h` / resume) with a live toolbar badge showing matching tab count or paused state.
  - **Configurable retention**: max saved tabs, max sessions, and max age in days.
  - **Import & Export**: download full JSON backup, copy clipboard-safe JSON (capped at 180 KB / 250 newest tabs with a clear truncation notice), and import v2 backups or legacy v1 arrays (`merge` with deduplication or `replace`).
  - **Domain-based favicons**: resolves icons automatically for any site (saved icon → Google S2 → DuckDuckGo → deterministic monogram).
  - **Keyboard shortcuts**: `Alt+Shift+C` clean now, `Alt+Shift+O` open archive, `/` filter, `Ctrl/Cmd+S` save rules, `Esc` clear selection/filter.
- **Seamless migration**: automatically upgrades v1.x `saved` arrays and session objects without losing closed tabs.

## Monorepo Layout

```text
tab-cleaner-extension/
├── apps/
│   ├── api/                # Optional self-hosted Cloudflare Workers + D1 sync API
│   │   ├── src/            # Hono + Zod OpenAPI + Scalar + Better Auth (Google/GitHub)
│   │   ├── drizzle/        # D1 SQLite migrations
│   │   └── wrangler.jsonc  # Ready for one-click Deploy to Cloudflare
│   └── extension/          # WXT (Vite) + React 19 (Compiler) + Tailwind CSS v4
│       ├── entrypoints/    # background.ts service worker & full-tab dashboard
│       ├── components/     # RulesSidebar, ArchiveView, ImportExportModal, SiteFavicon
│       ├── lib/            # BrowserStorageAdapter (swappable for future cloud sync)
│       └── public/icons/   # Extension icons & tab favicon
├── packages/
│   ├── rules/              # Pure TS wildcard/exclude matcher, presets, sanitizer + tests
│   └── core/               # Pure TS types, grouping, transfer, retention, migration + tests
└── .github/workflows/      # CI checks & tag-driven GitHub Releases
```

## Install

### From GitHub Releases (recommended)

1. Download the latest zip from the **Releases** page:
   - `tab-cleaner-*-chrome.zip` for Chrome, Brave, Edge, Arc, Vivaldi, or Opera
   - `tab-cleaner-*-firefox.zip` for Firefox
2. Unzip it.
3. Open `chrome://extensions` → enable **Developer mode** → click **Load unpacked** → select the unzipped folder (or load temporarily via `about:debugging` in Firefox).

### From Source

```bash
bun install
bun run build          # Chromium MV3 -> apps/extension/.output/chrome-mv3
bun run build:firefox  # Firefox      -> apps/extension/.output/firefox-mv2
```

## Development

```bash
bun run dev            # Live dev mode (Chromium)
bun run dev:firefox    # Live dev mode (Firefox)
bun run typecheck      # Strict TypeScript across all workspaces
bun run lint           # Native Bun linter
bun run fmt            # Native Bun formatter
bun run fmt:check      # Check formatting
bun run test           # Unit tests (packages/rules & packages/core)
bun run check          # typecheck + lint + fmt:check + test
bun run zip            # Build distributable Chromium release zip
bun run zip:firefox    # Build distributable Firefox release zip
```

## Releasing

Tag a commit and push to trigger `.github/workflows/release.yml`:

```bash
git tag v2.0.0
git push origin main --tags
```

GitHub Actions automatically runs all checks, packages both Chromium and Firefox `.zip` builds, and publishes a release with generated notes.

## Rule Syntax

| Pattern                            | Meaning                                                      |
| ---------------------------------- | ------------------------------------------------------------ |
| `/youtube\.com\/(watch\|shorts)/i` | Universal JavaScript RegExp (`/pattern/flags`)               |
| `*://*.youtube.com/watch*`         | Wildcard full URL match (case-insensitive)                   |
| `reddit.com/r/memes`               | Substring match anywhere in URL (when no `*` is used)        |
| `!music.youtube.com`               | Inline negative rule (auto-moved to **Never close** on save) |
| `# comment`                        | Ignored comment line                                         |

Exclude rules (**Never close** or `!` inline) always take priority over close rules.

## Optional Cloud Sync (Self-Hosted)

Tab Cleaner works 100% locally by default. If you want multi-device sync for rules, custom themes, sessions, and Recycle Bin, deploy your own private `apps/api` instance on Cloudflare's free tier (**Hono + TypeScript + Zod + Drizzle D1 + Better Auth with Google/GitHub OAuth only + gated Scalar OpenAPI docs**):

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/s54a/tab-cleaner-extension/tree/main/apps/api)

Set your own `ALLOWED_EMAILS` env var so only your accounts can sign in. See [apps/api/README.md](./apps/api/README.md) for OAuth callbacks and D1 migration steps.

## Roadmap

- Chrome Web Store & Firefox Add-ons store listings.
- Per-site snooze & custom theme JSON sharing.

## License

[MIT](./LICENSE)
