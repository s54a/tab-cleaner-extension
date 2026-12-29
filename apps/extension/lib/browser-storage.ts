import {
  type CleanerSettings,
  type CleanSession,
  type CustomTheme,
  DEFAULT_SETTINGS,
  type LegacySavedEntry,
  migrateLegacySaved,
  normalizeSessions,
  pruneTrash,
  type StorageAdapter,
  type TrashedItem,
  trimSessions,
} from "@tab-cleaner/core";
import { promoteNegatives, sanitizePatterns } from "@tab-cleaner/rules";

const SETTINGS_KEYS = Object.keys(DEFAULT_SETTINGS) as Array<keyof CleanerSettings>;

/**
 * Local browser.storage implementation of StorageAdapter.
 * Future cloud sync (Cloudflare Worker + DB) can wrap or replace this class
 * without changing rules or UI components.
 */
export class BrowserStorageAdapter implements StorageAdapter {
  async getSettings(): Promise<CleanerSettings> {
    const raw = await browser.storage.sync.get(SETTINGS_KEYS as unknown as string[]);
    const merged: CleanerSettings = {
      ...DEFAULT_SETTINGS,
      ...(raw as Partial<CleanerSettings>),
    };

    const cleaned = sanitizePatterns(merged.patterns);
    if (cleaned.changed) {
      merged.patterns = cleaned.text;
      await browser.storage.sync.set({ patterns: cleaned.text });
    }

    return merged;
  }

  async saveSettings(patch: Partial<CleanerSettings>): Promise<CleanerSettings> {
    const current = await this.getSettings();
    const next: CleanerSettings = {
      ...current,
      ...patch,
    };

    const cleaned = sanitizePatterns(next.patterns);
    const promoted = promoteNegatives(cleaned.text, next.excludePatterns);
    next.patterns = promoted.patterns;
    next.excludePatterns = promoted.excludePatterns;

    await browser.storage.sync.set(next as unknown as Record<string, unknown>);
    return next;
  }

  async getSessions(): Promise<CleanSession[]> {
    const raw = await browser.storage.local.get(["saved", "sessions"]);
    const legacy = Array.isArray(raw.saved)
      ? migrateLegacySaved(raw.saved as LegacySavedEntry[])
      : [];
    const existing = normalizeSessions(raw.sessions);

    if (raw.saved !== undefined) {
      const merged = [...existing, ...legacy].sort((a, b) => b.closedAt - a.closedAt);
      await browser.storage.local.set({ sessions: merged });
      await browser.storage.local.remove("saved");
      return merged;
    }

    return existing;
  }

  async saveSessions(sessions: CleanSession[]): Promise<void> {
    const settings = await this.getSettings();
    const trimmed = trimSessions(sessions, {
      maxSavedTabs: settings.maxSavedTabs,
      maxSessions: settings.maxSessions,
      maxAgeDays: settings.maxAgeDays,
    });
    await browser.storage.local.set({ sessions: trimmed });
  }

  async getTrash(): Promise<TrashedItem[]> {
    const raw = await browser.storage.local.get("trash");
    const items = Array.isArray(raw.trash) ? (raw.trash as TrashedItem[]) : [];
    const pruned = pruneTrash(items);
    if (pruned.length !== items.length) {
      await browser.storage.local.set({ trash: pruned });
    }
    return pruned;
  }

  async saveTrash(items: TrashedItem[]): Promise<void> {
    const pruned = pruneTrash(items);
    await browser.storage.local.set({ trash: pruned });
  }

  async getCustomThemes(): Promise<CustomTheme[]> {
    const raw = await browser.storage.local.get("customThemes");
    return Array.isArray(raw.customThemes) ? (raw.customThemes as CustomTheme[]) : [];
  }

  async saveCustomThemes(themes: CustomTheme[]): Promise<void> {
    await browser.storage.local.set({ customThemes: themes });
  }
}

export const storage = new BrowserStorageAdapter();
