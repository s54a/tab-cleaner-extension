# Privacy Policy — Tab Cleaner

_Last updated: December 30, 2026_

Tab Cleaner is designed to be **local-first**.

## Current Release (Local-Only)

- **No tracking or telemetry:** Tab Cleaner does not collect, send, sell, or share analytics, browsing history, or personal data with the developer or any third party.
- **Local browser storage only:** Your URL rules, exclusion lists, schedule settings, custom themes, closed-tab archive, and Recycle Bin are stored locally in your browser via the standard `storage` API (`storage.sync` for settings/rules within your own browser profile/sync, and `storage.local` for archived tabs, Recycle Bin, and custom themes).
- **Favicons:** When rendering archived tabs, the extension requests site icons directly from standard favicon services (`google.com/s2/favicons` with `icons.duckduckgo.com` fallback) using only the tab's hostname (no full URL path or query parameters).

## Permissions Used

| Permission               | Purpose                                                                                                    |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `tabs`                   | Read open tab URLs/titles to match your rules, close matching tabs, and reopen tabs when you restore them. |
| `storage`                | Persist rules, settings, custom themes, closed-tab sessions, and Recycle Bin locally.                      |
| `alarms`                 | Schedule periodic auto-clean runs and temporary pause timers.                                              |
| `tabGroups` _(Chromium)_ | Optionally restore archived tabs into a named browser tab group.                                           |

## Optional Self-Hosted Cloud Sync

If you choose to configure a self-hosted sync server (`apps/api`) in **Settings → Cloud sync**, your data is sent **only to the server URL you explicitly enter**, using Google or GitHub OAuth under your own deployment's email allowlist. When no server URL is set, zero sync requests are ever made.

## Changes

If anonymous analytics or hosted sync features are added in a future release, this policy and the browser store data-collection disclosures will be updated before rollout.

## Contact

Questions or issues: https://github.com/s54a/tab-cleaner-extension/issues
