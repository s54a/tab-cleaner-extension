# Tab Cleaner Sync API (`@tab-cleaner/api`)

Self-hostable **Cloudflare Workers + D1 (SQLite)** sync backend built with:

- **Hono** + **TypeScript** + **Zod** (`@hono/zod-openapi`)
- **Better Auth** (OAuth only: **Google** & **GitHub**)
- **Drizzle ORM** on Cloudflare D1
- **OpenAPI 3.1 + Scalar UI** at `/docs` (gated behind `ENABLE_DOCS="true"` — off by default in production)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/s54a/tab-cleaner-extension/tree/main/apps/api)

## Environment Variables

Copy `.dev.vars.example` → `.dev.vars` for local dev, or set secrets in Cloudflare Workers:

| Variable                                    | Required | Description                                                                    |
| ------------------------------------------- | -------- | ------------------------------------------------------------------------------ |
| `BETTER_AUTH_SECRET`                        | Yes      | Random secret (`openssl rand -base64 32`)                                      |
| `BETTER_AUTH_URL`                           | Yes      | Public URL of your Worker (e.g. `https://tab-cleaner-api.<you>.workers.dev`)   |
| `ALLOWED_EMAILS`                            | Yes      | Comma-separated email allowlist (fails closed if empty)                        |
| `ALLOWED_ORIGINS`                           | Yes      | Comma-separated CORS/auth origins (defaults to pinned Chromium ID)             |
| `ENABLE_DOCS`                               | No       | `"true"` to serve `/openapi.json` and Scalar UI at `/docs` (default `"false"`) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional | Google OAuth credentials                                                       |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | Optional | GitHub OAuth credentials                                                       |

## OAuth Callback URLs

- **Google:** `<BETTER_AUTH_URL>/api/auth/callback/google`
- **GitHub:** `<BETTER_AUTH_URL>/api/auth/callback/github`

## Local Setup

```bash
# 1. Create D1 database and put database_id into wrangler.jsonc
bunx wrangler d1 create tab-cleaner-db

# 2. Generate & apply Drizzle migrations locally
bun --filter @tab-cleaner/api db:generate
bun --filter @tab-cleaner/api db:migrate:local

# 3. Copy .dev.vars.example -> .dev.vars and start dev server
bun --filter @tab-cleaner/api dev
# Docs available locally at http://localhost:8787/docs
```

## Deploy

```bash
bun --filter @tab-cleaner/api db:migrate:remote
bunx wrangler secret put BETTER_AUTH_SECRET
bunx wrangler secret put BETTER_AUTH_URL
bunx wrangler secret put ALLOWED_EMAILS
bunx wrangler secret put GOOGLE_CLIENT_ID
bunx wrangler secret put GOOGLE_CLIENT_SECRET
bunx wrangler secret put GITHUB_CLIENT_ID
bunx wrangler secret put GITHUB_CLIENT_SECRET
bun --filter @tab-cleaner/api deploy
```
