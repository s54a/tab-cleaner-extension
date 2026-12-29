import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type {
  CleanerSettings,
  CleanSession,
  CustomTheme,
  SavedTab,
  TrashedItem,
} from "@tab-cleaner/core";
import { eq } from "drizzle-orm";

import { createDb } from "../db";
import { syncedSessions, syncedThemes, syncedTrash, userSettings } from "../db/schema";
import type { ApiEnv } from "../env";
import { type AppVariables, requireAuth } from "../middleware/auth";
import {
  CleanerSettingsSchema,
  CleanSessionSchema,
  CustomThemeSchema,
  ErrorSchema,
  PushSyncBodySchema,
  SyncSnapshotSchema,
  TrashedItemSchema,
} from "../schemas";

export const syncRoutes = new OpenAPIHono<{
  Bindings: ApiEnv;
  Variables: AppVariables;
}>();

syncRoutes.use("*", requireAuth);

const meRoute = createRoute({
  method: "get",
  path: "/me",
  tags: ["Account"],
  summary: "Get the signed-in user profile",
  responses: {
    200: {
      description: "Authenticated user profile",
      content: {
        "application/json": {
          schema: z.object({
            user: z.object({
              id: z.string(),
              email: z.string(),
              name: z.string(),
              image: z.string().nullable().optional(),
            }),
          }),
        },
      },
    },
    401: {
      description: "Unauthorized",
      content: { "application/json": { schema: ErrorSchema } },
    },
  },
});

syncRoutes.openapi(meRoute, (c) => {
  return c.json({ user: c.get("user") }, 200);
});

const getSyncRoute = createRoute({
  method: "get",
  path: "/sync",
  tags: ["Sync"],
  summary: "Pull full cloud backup snapshot for the current user",
  responses: {
    200: {
      description: "Full sync snapshot",
      content: { "application/json": { schema: SyncSnapshotSchema } },
    },
    401: {
      description: "Unauthorized",
      content: { "application/json": { schema: ErrorSchema } },
    },
  },
});

syncRoutes.openapi(getSyncRoute, async (c) => {
  const userId = c.get("user").id;
  const db = createDb(c.env.DB);

  const [settingsRow, sessionRows, trashRows, themeRows] = await Promise.all([
    db.select().from(userSettings).where(eq(userSettings.userId, userId)).limit(1),
    db.select().from(syncedSessions).where(eq(syncedSessions.userId, userId)),
    db.select().from(syncedTrash).where(eq(syncedTrash.userId, userId)),
    db.select().from(syncedThemes).where(eq(syncedThemes.userId, userId)),
  ]);

  const settings = settingsRow[0] ? (JSON.parse(settingsRow[0].payload) as CleanerSettings) : null;

  const sessions: CleanSession[] = sessionRows
    .map((row) => ({
      id: row.id,
      closedAt: row.closedAt,
      reason: row.reason as CleanSession["reason"],
      tabs: JSON.parse(row.tabsJson) as SavedTab[],
    }))
    .sort((a, b) => b.closedAt - a.closedAt);

  const trash: TrashedItem[] = trashRows
    .map((row) => ({
      id: row.id,
      deletedAt: row.deletedAt,
      label: row.label,
      sessions: JSON.parse(row.sessionsJson) as CleanSession[],
    }))
    .sort((a, b) => b.deletedAt - a.deletedAt);

  const customThemes: CustomTheme[] = themeRows.map((row) => ({
    id: row.id,
    name: row.name,
    light: JSON.parse(row.lightJson) as CustomTheme["light"],
    dark: JSON.parse(row.darkJson) as CustomTheme["dark"],
  }));

  const updatedAt = Math.max(
    settingsRow[0]?.updatedAt ?? 0,
    ...sessionRows.map((r) => r.updatedAt),
    ...trashRows.map((r) => r.updatedAt),
    ...themeRows.map((r) => r.updatedAt),
    0,
  );

  return c.json({ settings, sessions, trash, customThemes, updatedAt }, 200);
});

const putSettingsRoute = createRoute({
  method: "put",
  path: "/sync/settings",
  tags: ["Sync"],
  summary: "Upsert user settings & rules",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: CleanerSettingsSchema } },
    },
  },
  responses: {
    200: {
      description: "Saved",
      content: {
        "application/json": { schema: z.object({ ok: z.boolean(), updatedAt: z.number() }) },
      },
    },
    401: {
      description: "Unauthorized",
      content: { "application/json": { schema: ErrorSchema } },
    },
  },
});

syncRoutes.openapi(putSettingsRoute, async (c) => {
  const userId = c.get("user").id;
  const payload = c.req.valid("json");
  const now = Date.now();
  const db = createDb(c.env.DB);

  await db
    .insert(userSettings)
    .values({ userId, payload: JSON.stringify(payload), updatedAt: now })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: { payload: JSON.stringify(payload), updatedAt: now },
    });

  return c.json({ ok: true, updatedAt: now }, 200);
});

async function replaceSessions(
  d1: D1Database,
  userId: string,
  sessions: CleanSession[],
  now: number,
) {
  const db = createDb(d1);
  await db.delete(syncedSessions).where(eq(syncedSessions.userId, userId));
  for (const s of sessions) {
    await db.insert(syncedSessions).values({
      userId,
      id: s.id,
      closedAt: s.closedAt,
      reason: s.reason,
      tabsJson: JSON.stringify(s.tabs),
      updatedAt: now,
    });
  }
}

async function replaceTrash(d1: D1Database, userId: string, trash: TrashedItem[], now: number) {
  const db = createDb(d1);
  await db.delete(syncedTrash).where(eq(syncedTrash.userId, userId));
  for (const item of trash) {
    await db.insert(syncedTrash).values({
      userId,
      id: item.id,
      deletedAt: item.deletedAt,
      label: item.label,
      sessionsJson: JSON.stringify(item.sessions),
      updatedAt: now,
    });
  }
}

async function replaceThemes(d1: D1Database, userId: string, themes: CustomTheme[], now: number) {
  const db = createDb(d1);
  await db.delete(syncedThemes).where(eq(syncedThemes.userId, userId));
  for (const t of themes) {
    await db.insert(syncedThemes).values({
      userId,
      id: t.id,
      name: t.name,
      lightJson: JSON.stringify(t.light),
      darkJson: JSON.stringify(t.dark),
      updatedAt: now,
    });
  }
}

const putSessionsRoute = createRoute({
  method: "put",
  path: "/sync/sessions",
  tags: ["Sync"],
  summary: "Replace synced sessions for the current user",
  request: {
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({ sessions: z.array(CleanSessionSchema).max(500) }),
        },
      },
    },
  },
  responses: {
    200: {
      description: "Saved",
      content: {
        "application/json": { schema: z.object({ ok: z.boolean(), updatedAt: z.number() }) },
      },
    },
    401: {
      description: "Unauthorized",
      content: { "application/json": { schema: ErrorSchema } },
    },
  },
});

syncRoutes.openapi(putSessionsRoute, async (c) => {
  const userId = c.get("user").id;
  const { sessions } = c.req.valid("json");
  const now = Date.now();
  await replaceSessions(c.env.DB, userId, sessions, now);
  return c.json({ ok: true, updatedAt: now }, 200);
});

const putTrashRoute = createRoute({
  method: "put",
  path: "/sync/trash",
  tags: ["Sync"],
  summary: "Replace synced recycle bin items for the current user",
  request: {
    body: {
      required: true,
      content: {
        "application/json": { schema: z.object({ trash: z.array(TrashedItemSchema).max(200) }) },
      },
    },
  },
  responses: {
    200: {
      description: "Saved",
      content: {
        "application/json": { schema: z.object({ ok: z.boolean(), updatedAt: z.number() }) },
      },
    },
    401: {
      description: "Unauthorized",
      content: { "application/json": { schema: ErrorSchema } },
    },
  },
});

syncRoutes.openapi(putTrashRoute, async (c) => {
  const userId = c.get("user").id;
  const { trash } = c.req.valid("json");
  const now = Date.now();
  await replaceTrash(c.env.DB, userId, trash, now);
  return c.json({ ok: true, updatedAt: now }, 200);
});

const putThemesRoute = createRoute({
  method: "put",
  path: "/sync/themes",
  tags: ["Sync"],
  summary: "Replace synced custom themes for the current user",
  request: {
    body: {
      required: true,
      content: {
        "application/json": {
          schema: z.object({ customThemes: z.array(CustomThemeSchema).max(100) }),
        },
      },
    },
  },
  responses: {
    200: {
      description: "Saved",
      content: {
        "application/json": { schema: z.object({ ok: z.boolean(), updatedAt: z.number() }) },
      },
    },
    401: {
      description: "Unauthorized",
      content: { "application/json": { schema: ErrorSchema } },
    },
  },
});

syncRoutes.openapi(putThemesRoute, async (c) => {
  const userId = c.get("user").id;
  const { customThemes } = c.req.valid("json");
  const now = Date.now();
  await replaceThemes(c.env.DB, userId, customThemes, now);
  return c.json({ ok: true, updatedAt: now }, 200);
});

const pushSyncRoute = createRoute({
  method: "post",
  path: "/sync/push",
  tags: ["Sync"],
  summary: "Push any subset of settings, sessions, recycle bin, and custom themes in one request",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: PushSyncBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Synced",
      content: {
        "application/json": { schema: z.object({ ok: z.boolean(), updatedAt: z.number() }) },
      },
    },
    401: {
      description: "Unauthorized",
      content: { "application/json": { schema: ErrorSchema } },
    },
  },
});

syncRoutes.openapi(pushSyncRoute, async (c) => {
  const userId = c.get("user").id;
  const body = c.req.valid("json");
  const now = Date.now();
  const db = createDb(c.env.DB);

  if (body.settings) {
    await db
      .insert(userSettings)
      .values({ userId, payload: JSON.stringify(body.settings), updatedAt: now })
      .onConflictDoUpdate({
        target: userSettings.userId,
        set: { payload: JSON.stringify(body.settings), updatedAt: now },
      });
  }
  if (body.sessions) {
    await replaceSessions(c.env.DB, userId, body.sessions, now);
  }
  if (body.trash) {
    await replaceTrash(c.env.DB, userId, body.trash, now);
  }
  if (body.customThemes) {
    await replaceThemes(c.env.DB, userId, body.customThemes, now);
  }

  return c.json({ ok: true, updatedAt: now }, 200);
});

const deleteDataRoute = createRoute({
  method: "delete",
  path: "/sync/data",
  tags: ["Sync"],
  summary: "Delete all synced Tab Cleaner data for the current user (keeps auth account)",
  responses: {
    200: {
      description: "Deleted",
      content: { "application/json": { schema: z.object({ ok: z.boolean() }) } },
    },
    401: {
      description: "Unauthorized",
      content: { "application/json": { schema: ErrorSchema } },
    },
  },
});

syncRoutes.openapi(deleteDataRoute, async (c) => {
  const userId = c.get("user").id;
  const db = createDb(c.env.DB);

  await Promise.all([
    db.delete(userSettings).where(eq(userSettings.userId, userId)),
    db.delete(syncedSessions).where(eq(syncedSessions.userId, userId)),
    db.delete(syncedTrash).where(eq(syncedTrash.userId, userId)),
    db.delete(syncedThemes).where(eq(syncedThemes.userId, userId)),
  ]);

  return c.json({ ok: true }, 200);
});
