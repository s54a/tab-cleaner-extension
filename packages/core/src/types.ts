import { DEFAULT_CLOSE_PATTERNS, DEFAULT_EXCLUDE_PATTERNS } from "@tab-cleaner/rules";

export type CleanReason = "manual" | "timer" | "startup";

export interface SavedTab {
  id: string;
  url: string;
  title: string;
  favIconUrl?: string;
}

export interface CleanSession {
  id: string;
  closedAt: number;
  reason: CleanReason;
  tabs: SavedTab[];
}

export interface CleanerSettings {
  patterns: string;
  excludePatterns: string;
  intervalMinutes: number;
  cleanOnStartup: boolean;
  skipPlaying: boolean;
  skipActive: boolean;
  pausedUntil: number | null;
  maxSavedTabs: number;
  maxSessions: number;
  maxAgeDays: number;
}

export interface LegacySavedEntry {
  url?: string;
  title?: string;
  closedAt?: number;
  reason?: string;
  favIconUrl?: string;
}

export interface WebsiteGroup {
  domain: string;
  tabs: Array<{
    sessionId: string;
    sessionClosedAt: number;
    sessionReason: CleanReason;
    tab: SavedTab;
  }>;
  latestClosedAt: number;
}

export const DEFAULT_SETTINGS: CleanerSettings = {
  patterns: DEFAULT_CLOSE_PATTERNS,
  excludePatterns: DEFAULT_EXCLUDE_PATTERNS,
  intervalMinutes: 30,
  cleanOnStartup: true,
  skipPlaying: true,
  skipActive: true,
  pausedUntil: null,
  maxSavedTabs: 1000,
  maxSessions: 200,
  maxAgeDays: 0,
};

export const SAFE_CLIPBOARD_MAX_BYTES = 180_000;
export const SAFE_CLIPBOARD_MAX_TABS = 250;
export const EXPORT_SCHEMA_VERSION = 2;
