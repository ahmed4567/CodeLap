import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  DIRECT_URL: z.string().min(1),
  AUTH_SECRET: z.string().min(16),
  NEXT_PUBLIC_APP_URL: z.string().min(1),

  // Optional integrations: empty/absent means the feature degrades gracefully.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.string().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  EMAIL_FROM: z.string().optional(),

  UPSTASH_REDIS_REST_URL: z.string().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),

  ADMIN_EMAIL: z.string().optional(),
  ADMIN_PASSWORD: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

/**
 * Parse and validate environment variables on first call and cache the
 * result.
 *
 * Validation deliberately does not run at module-evaluation time: `next
 * build` imports route and page modules while collecting page data, so a
 * throwing module would fail every build in an environment without runtime
 * secrets (CI, Vercel build containers). Missing or invalid variables
 * instead fail fast at the first place they are actually needed — the first
 * database query, certificate PDF request, etc. — with the same error as
 * before.
 */
export function getEnv(): Env {
  if (cached) return cached;

  const parsed = schema.safeParse(process.env);

  if (!parsed.success) {
    const fields = Object.keys(parsed.error.flatten().fieldErrors).join(", ");
    throw new Error(`Invalid or missing environment variables: ${fields}`);
  }

  cached = parsed.data;
  return cached;
}
