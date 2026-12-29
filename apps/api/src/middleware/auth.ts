import { createMiddleware } from "hono/factory";

import { createAuth } from "../auth";
import type { ApiEnv } from "../env";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  image?: string | null;
}

export interface AppVariables {
  user: AuthUser;
}

export const requireAuth = createMiddleware<{
  Bindings: ApiEnv;
  Variables: AppVariables;
}>(async (c, next) => {
  const auth = createAuth(c.env);
  const result = await auth.api.getSession({
    headers: c.req.raw.headers,
  });

  if (!result?.user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  c.set("user", {
    id: result.user.id,
    email: result.user.email,
    name: result.user.name,
    image: result.user.image,
  });

  await next();
});
