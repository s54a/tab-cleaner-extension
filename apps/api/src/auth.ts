import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq } from "drizzle-orm";

import { createDb } from "./db";
import * as schema from "./db/schema";
import { type ApiEnv, isEmailAllowed, parseAllowedOrigins } from "./env";

export function createAuth(env: ApiEnv) {
  const db = createDb(env.DB);
  const socialProviders: Record<string, { clientId: string; clientSecret: string }> = {};

  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    socialProviders.google = {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    };
  }

  if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) {
    socialProviders.github = {
      clientId: env.GITHUB_CLIENT_ID,
      clientSecret: env.GITHUB_CLIENT_SECRET,
    };
  }

  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: parseAllowedOrigins(env.ALLOWED_ORIGINS),
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),
    // OAuth-only sign-in: Google & GitHub. No passwords stored.
    emailAndPassword: {
      enabled: false,
    },
    socialProviders,
    databaseHooks: {
      user: {
        create: {
          before: async (newUser) => {
            if (!isEmailAllowed(newUser.email, env.ALLOWED_EMAILS)) {
              return false;
            }
            return { data: newUser };
          },
        },
      },
      session: {
        create: {
          before: async (newSession) => {
            const rows = await db
              .select({ email: schema.user.email })
              .from(schema.user)
              .where(eq(schema.user.id, newSession.userId))
              .limit(1);
            const email = rows[0]?.email;
            if (!email || !isEmailAllowed(email, env.ALLOWED_EMAILS)) {
              return false;
            }
            return { data: newSession };
          },
        },
      },
    },
  });
}

export type AuthInstance = ReturnType<typeof createAuth>;
