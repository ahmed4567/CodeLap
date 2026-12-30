import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { logger } from "@/lib/logger";

/**
 * Public health probe (P7-04).
 *
 * One request answers the two deployment questions that matter:
 * (1) is the deployment alive, and (2) are the runtime environment
 * variables wired to a reachable database. `db` is the lazy Prisma
 * proxy, so this handler performs the first real `getEnv()` validation
 * and connection attempt only when a request arrives — importing the
 * module at build time requires no environment variables (the PR #13
 * zero-env build invariant).
 *
 * `force-dynamic` keeps Next.js from prerendering/caching an "ok"
 * response at build time, which would mask a broken deployment.
 *
 * Deliberately unauthenticated and unthrottled: the response contains
 * no user data and one `SELECT 1`; monitoring probes (uptime checkers,
 * the production smoke test) need this endpoint cheap and always open.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const timestamp = new Date().toISOString();
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", db: "up", timestamp });
  } catch (error) {
    logger.error("health check failed: database unreachable", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ status: "unhealthy", db: "down", timestamp }, { status: 503 });
  }
}
