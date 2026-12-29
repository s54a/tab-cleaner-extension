# Changelog

All notable changes to Tab Cleaner are documented in this file.

## [2.1.0] - 2026-12-30

### Added

- **Multi-page layout**: split dashboard into full-width **Archive**, **Rules**, and **Settings** tabs with hash routing and thin scrollbars.
- **Persistent theme mode**: **System / Light / Dark** switcher in the top bar and Settings.
- **5 built-in color palettes**: Pure Monochrome, Zinc & Cobalt, Obsidian & Emerald, Steel & Ice, Warm Stone & Teal.
- **Custom themes modal**: create, edit, delete, and save unlimited custom themes with Dark & Light hex codes, native color pickers, automatic contrast/derived tokens, and live preview (fills the 6th palette slot cleanly).
- **Improved readability**: bumped typography across all pages and controls.
- **GitHub links**: added repo, releases, and issue links in the top bar, Settings → About, manifest `homepage_url`, and README badges.

## [2.0.0] - 2026-12-30

### Added

- **Bun workspaces monorepo** split into `packages/rules`, `packages/core`, and `apps/extension`.
- **WXT + React 19 (React Compiler) + Tailwind CSS v4** build supporting Chromium MV3 (Chrome, Brave, Edge, Arc, Opera) and Firefox from a single codebase.
- **Built-in rule presets**:
  - Close: YouTube (watch & Shorts), X / Twitter, LinkedIn, Instagram, Google Search.
  - Never close: YouTube Music, Spotify, Podcasts, Music & Audio.
- **Restore by Website** view alongside **Sessions** view.
- **Restore as Tab Group** support (Chromium `tabGroups` API with graceful fallback).
- **`Ctrl/Cmd+Click` & `Shift+Click` multi-select** (+ `Ctrl/Cmd+A` for visible tabs) with floating action bar (`Restore`, `Group`, `Delete`).
- **Undo toast** after deleting tabs, sessions, or clearing the archive.
- **Import & Export modal**: full JSON download, clipboard copy with safe limit (`180 KB / 250 tabs`) and truncation notice, and v1/v2 import (`merge` with deduplication or `replace`).
- **Snooze / pause timer** (`1h` / `24h` / resume) with live toolbar badge count and paused indicator.
- **Configurable retention limits** (max saved tabs, max sessions, max age in days).
- **Live open-tab match preview** showing which rule matched each open tab.
- **Keyboard shortcuts** (`Alt+Shift+C` clean now, `Alt+Shift+O` open archive, `/` filter, `Ctrl/Cmd+S` save).
- **GitHub Actions CI & tag-based Release workflows**, MIT `LICENSE`, `CONTRIBUTING.md`, and comprehensive `README.md`.
- **`StorageAdapter` interface** in `@tab-cleaner/core` to prepare for optional cloud sync later.

## [1.2.1] - 2026-12-30

- Switched saved tab favicons to domain-based fetching (`favIconUrl` → Google S2 → DuckDuckGo → monogram).
- Removed unnecessary `favicon` permission and added auto-sanitization for malformed `*://https://...` rules.

## [1.2.0] - 2026-12-30

- Added `Never close` exclude rules defaulting to `*://music.youtube.com/*` and inline `!` negation.
- Added custom extension icon set and redesigned archival split-pane dashboard.

## [1.1.0] - 2026-12-30

- Grouped closed tabs into sessions with per-session restore and legacy migration.
- Opened dashboard in a full browser tab on toolbar icon click.
