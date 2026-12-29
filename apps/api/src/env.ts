export interface ApiEnv {
  DB: D1Database;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  /** Comma-separated allowlist. Empty string disables new sign-ins safely. */
  ALLOWED_EMAILS?: string;
  /** Comma-separated trusted CORS / auth origins. */
  ALLOWED_ORIGINS?: string;
  /** Set to "true" to expose /openapi.json and Scalar UI at /docs. */
  ENABLE_DOCS?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
}

export function parseCsv(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function parseAllowedEmails(raw?: string): Set<string> {
  return new Set(parseCsv(raw).map((email) => email.toLowerCase()));
}

/**
 * Fail-closed email allowlist check: if ALLOWED_EMAILS is unset or empty,
 * nobody can sign up or start a new session until configured explicitly.
 */
export function isEmailAllowed(email: string, rawAllowlist?: string): boolean {
  const allowed = parseAllowedEmails(rawAllowlist);
  if (allowed.size === 0) return false;
  return allowed.has(email.trim().toLowerCase());
}

export function parseAllowedOrigins(raw?: string): string[] {
  return parseCsv(raw);
}

export function isOriginAllowed(origin: string | undefined, rawOrigins?: string): boolean {
  if (!origin) return false;
  const allowed = parseAllowedOrigins(rawOrigins);
  return allowed.includes(origin);
}

export function isDocsEnabled(raw?: string): boolean {
  return raw?.trim().toLowerCase() === "true";
}
