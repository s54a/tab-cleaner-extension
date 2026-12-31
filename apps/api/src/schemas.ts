import { z } from "@hono/zod-openapi";

const HexColorSchema = z
  .string()
  .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "Expected a valid hex color");

export const ThemeColorsSchema = z.object({
  bg: HexColorSchema,
  surface: HexColorSchema,
  line: HexColorSchema,
  ink: HexColorSchema,
  muted: HexColorSchema,
  accent: HexColorSchema,
  keep: HexColorSchema,
});

export const CustomThemeSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(80),
  light: ThemeColorsSchema,
  dark: ThemeColorsSchema,
});

export const SavedTabSchema = z.object({
  id: z.string().min(1).max(120),
  url: z.string().min(1).max(4096),
  title: z.string().max(512),
  favIconUrl: z.string().max(2048).optional(),
});

export const CleanSessionSchema = z.object({
  id: z.string().min(1).max(120),
  closedAt: z.number().finite(),
  reason: z.enum(["manual", "timer", "startup"]),
  tabs: z.array(SavedTabSchema).max(1000),
});

export const TrashedItemSchema = z.object({
  id: z.string().min(1).max(120),
  deletedAt: z.number().finite(),
  label: z.string().max(256),
  sessions: z.array(CleanSessionSchema).max(500),
});

export const CleanerSettingsSchema = z.object({
  patterns: z.string().max(50_000),
  excludePatterns: z.string().max(50_000),
  intervalMinutes: z.number().int().min(0).max(10_080),
  cleanOnStartup: z.boolean(),
  skipPlaying: z.boolean(),
  skipActive: z.boolean(),
  pausedUntil: z.number().nullable(),
  maxSavedTabs: z.number().int().min(50).max(50_000),
  maxSessions: z.number().int().min(10).max(10_000),
  maxAgeDays: z.number().int().min(0).max(3650),
  theme: z.enum(["system", "light", "dark"]),
  palette: z.string().min(1).max(120),
  protectedUrls: z.array(z.string().max(4096)).max(500).default([]),
});

export const SyncSnapshotSchema = z.object({
  settings: CleanerSettingsSchema.nullable(),
  sessions: z.array(CleanSessionSchema).max(500),
  trash: z.array(TrashedItemSchema).max(200),
  customThemes: z.array(CustomThemeSchema).max(100),
  updatedAt: z.number(),
});

export const PushSyncBodySchema = z.object({
  settings: CleanerSettingsSchema.optional(),
  sessions: z.array(CleanSessionSchema).max(500).optional(),
  trash: z.array(TrashedItemSchema).max(200).optional(),
  customThemes: z.array(CustomThemeSchema).max(100).optional(),
});

export const ErrorSchema = z.object({
  error: z.string(),
});
