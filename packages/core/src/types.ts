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

export interface TrashedItem {
  id: string;
  deletedAt: number;
  label: string;
  sessions: CleanSession[];
}

export type ThemeMode = "system" | "light" | "dark";
export type BuiltinPaletteId = "monochrome" | "cobalt" | "emerald" | "slate" | "teal";
export type PaletteId = BuiltinPaletteId | (string & {});

export interface ThemeColors {
  bg: string;
  surface: string;
  line: string;
  ink: string;
  muted: string;
  accent: string;
  keep: string;
}

export interface CustomTheme {
  id: string;
  name: string;
  light: ThemeColors;
  dark: ThemeColors;
}

export interface CleanerSettings {
  patterns: string;
  excludePatterns: string;
  intervalMinutes: number;
  cleanOnStartup: boolean;
  skipPlaying: boolean;
  skipActive: boolean;
  /** `null` = active, `-1` = paused indefinitely, epoch ms = paused until timestamp */
  pausedUntil: number | null;
  maxSavedTabs: number;
  maxSessions: number;
  maxAgeDays: number;
  theme: ThemeMode;
  palette: PaletteId;
  /** Exact URLs (e.g. a specific YouTube video or podcast) that must never be closed. */
  protectedUrls: string[];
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
  theme: "system",
  palette: "monochrome",
  protectedUrls: [],
};

export const SAFE_CLIPBOARD_MAX_BYTES = 180_000;
export const SAFE_CLIPBOARD_MAX_TABS = 250;
export const EXPORT_SCHEMA_VERSION = 2;
export const TRASH_RETENTION_DAYS = 30;
export const PAUSED_INDEFINITELY = -1;
