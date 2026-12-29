# Contributing

Thanks for checking out Tab Cleaner! Contributions, bug reports, and preset suggestions are welcome.

## Local Setup

1. Install [Bun](https://bun.sh/) (v1.5+ recommended).
2. Install dependencies:
   ```bash
   bun install
   ```
3. Run the extension in dev mode:
   ```bash
   bun run dev
   ```

## Before Opening a PR

Run the full check suite and verify both browser builds:

```bash
bun run check
bun run build
bun run build:firefox
```

## Repo Structure

- `packages/rules`: pure TypeScript pattern compiler, presets, and unit tests.
- `packages/core`: pure TypeScript domain types, grouping, transfer/import/export, migration, `StorageAdapter`, and unit tests.
- `apps/extension`: WXT + React 19 + Tailwind CSS v4 browser extension.

Please keep pure business logic inside `packages/*` with unit tests rather than duplicating it inside UI components.
