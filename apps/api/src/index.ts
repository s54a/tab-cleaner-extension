import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { apiReference } from "@scalar/hono-api-reference";
import { cors } from "hono/cors";

import { createAuth } from "./auth";
import { type ApiEnv, isDocsEnabled, isOriginAllowed } from "./env";
import type { AppVariables } from "./middleware/auth";
import { syncRoutes } from "./routes/sync";

const app = new OpenAPIHono<{
  Bindings: ApiEnv;
  Variables: AppVariables;
}>();

app.use("*", async (c, next) => {
  const corsMiddleware = cors({
    origin: (origin) => (isOriginAllowed(origin, c.env.ALLOWED_ORIGINS) ? origin : ""),
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    credentials: true,
  });
  return corsMiddleware(c, next);
});

const healthRoute = createRoute({
  method: "get",
  path: "/api/health",
  tags: ["System"],
  summary: "Health check",
  responses: {
    200: {
      description: "Worker is healthy",
      content: {
        "application/json": {
          schema: z.object({
            ok: z.boolean(),
            service: z.string(),
            timestamp: z.string(),
          }),
        },
      },
    },
  },
});

app.openapi(healthRoute, (c) => {
  return c.json(
    {
      ok: true,
      service: "tab-cleaner-api",
      timestamp: new Date().toISOString(),
    },
    200,
  );
});

// Better Auth OAuth endpoints (Google & GitHub only)
app.on(["GET", "POST"], "/api/auth/*", (c) => {
  const auth = createAuth(c.env);
  return auth.handler(c.req.raw);
});

// Protected sync API
app.route("/api", syncRoutes);

// OpenAPI 3.1 JSON & Scalar UI — gated behind ENABLE_DOCS="true"
app.use("/openapi.json", async (c, next) => {
  if (!isDocsEnabled(c.env.ENABLE_DOCS)) {
    return c.json({ error: "API docs are disabled in this environment." }, 404);
  }
  await next();
});

app.use("/docs", async (c, next) => {
  if (!isDocsEnabled(c.env.ENABLE_DOCS)) {
    return c.text("Not Found", 404);
  }
  await next();
});

app.doc31("/openapi.json", {
  openapi: "3.1.0",
  info: {
    title: "Tab Cleaner Sync API",
    version: "2.2.0",
    description:
      "Self-hostable Cloudflare Workers + D1 sync API for Tab Cleaner (Hono, Zod, Better Auth Google/GitHub OAuth, Drizzle ORM).",
  },
});

app.get(
  "/docs",
  apiReference({
    url: "/openapi.json",
    theme: "kepler",
    pageTitle: "Tab Cleaner API Reference",
  }),
);

app.get("/", (c) => {
  return c.json({
    service: "tab-cleaner-api",
    health: "/api/health",
    docs: isDocsEnabled(c.env.ENABLE_DOCS) ? "/docs" : "disabled",
  });
});

export default app;
