import type { CleanerSettings, CleanSession, CustomTheme, TrashedItem } from "@tab-cleaner/core";

export interface SyncConfig {
  apiUrl: string;
  lastSyncedAt: number | null;
}

export interface SyncUser {
  id: string;
  email: string;
  name: string;
  image?: string | null;
}

export interface SyncSnapshot {
  settings: CleanerSettings | null;
  sessions: CleanSession[];
  trash: TrashedItem[];
  customThemes: CustomTheme[];
  updatedAt: number;
}

const DEFAULT_SYNC_CONFIG: SyncConfig = {
  apiUrl: "",
  lastSyncedAt: null,
};

export function normalizeApiUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

export async function getSyncConfig(): Promise<SyncConfig> {
  const raw = await browser.storage.local.get("syncConfig");
  const cfg = raw.syncConfig as Partial<SyncConfig> | undefined;
  return {
    apiUrl: typeof cfg?.apiUrl === "string" ? normalizeApiUrl(cfg.apiUrl) : "",
    lastSyncedAt: typeof cfg?.lastSyncedAt === "number" ? cfg.lastSyncedAt : null,
  };
}

export async function saveSyncConfig(patch: Partial<SyncConfig>): Promise<SyncConfig> {
  const cur = await getSyncConfig();
  const next: SyncConfig = {
    apiUrl: patch.apiUrl !== undefined ? normalizeApiUrl(patch.apiUrl) : cur.apiUrl,
    lastSyncedAt: patch.lastSyncedAt !== undefined ? patch.lastSyncedAt : cur.lastSyncedAt,
  };
  await browser.storage.local.set({ syncConfig: next });
  return next;
}

export async function fetchCurrentUser(apiUrl: string): Promise<SyncUser | null> {
  const base = normalizeApiUrl(apiUrl);
  if (!base) return null;
  try {
    const res = await fetch(`${base}/api/me`, { credentials: "include" });
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: SyncUser };
    return data.user ?? null;
  } catch {
    return null;
  }
}

export async function startOAuthSignIn(
  apiUrl: string,
  provider: "google" | "github",
): Promise<void> {
  const base = normalizeApiUrl(apiUrl);
  const callbackURL = browser.runtime.getURL("/dashboard.html#/settings");
  const res = await fetch(`${base}/api/auth/sign-in/social`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider, callbackURL }),
  });

  if (!res.ok) {
    throw new Error(`Sign-in failed (${res.status}). Check ALLOWED_ORIGINS and OAuth keys.`);
  }

  const data = (await res.json()) as { url?: string };
  if (data.url) {
    await browser.tabs.create({ url: data.url });
  } else {
    throw new Error("Server did not return an OAuth redirect URL.");
  }
}

export async function signOutCloud(apiUrl: string): Promise<void> {
  const base = normalizeApiUrl(apiUrl);
  if (!base) return;
  await fetch(`${base}/api/auth/sign-out`, {
    method: "POST",
    credentials: "include",
  });
}

export async function pushCloudSync(
  apiUrl: string,
  payload: {
    settings: CleanerSettings;
    sessions: CleanSession[];
    trash: TrashedItem[];
    customThemes: CustomTheme[];
  },
): Promise<{ updatedAt: number }> {
  const base = normalizeApiUrl(apiUrl);
  const res = await fetch(`${base}/api/sync/push`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      res.status === 401
        ? "Session expired — please sign in again."
        : `Push failed (${res.status}).`,
    );
  }
  return (await res.json()) as { updatedAt: number };
}

export async function pullCloudSync(apiUrl: string): Promise<SyncSnapshot> {
  const base = normalizeApiUrl(apiUrl);
  const res = await fetch(`${base}/api/sync`, {
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(
      res.status === 401
        ? "Session expired — please sign in again."
        : `Pull failed (${res.status}).`,
    );
  }
  return (await res.json()) as SyncSnapshot;
}

export { DEFAULT_SYNC_CONFIG };
