import type { CleanerSettings, CleanSession, CustomTheme, TrashedItem } from "./types";

/**
 * Storage contract so the extension can start with browser.storage locally
 * and later swap in a remote Cloudflare Worker / database sync adapter.
 */
export interface StorageAdapter {
  getSettings(): Promise<CleanerSettings>;
  saveSettings(patch: Partial<CleanerSettings>): Promise<CleanerSettings>;
  getSessions(): Promise<CleanSession[]>;
  saveSessions(sessions: CleanSession[]): Promise<void>;
  getTrash(): Promise<TrashedItem[]>;
  saveTrash(items: TrashedItem[]): Promise<void>;
  getCustomThemes(): Promise<CustomTheme[]>;
  saveCustomThemes(themes: CustomTheme[]): Promise<void>;
}
