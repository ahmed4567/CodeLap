import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getEnv } from "@/lib/env";
import { pgConnectionOptions } from "@/lib/pg-connection";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * Lazy PrismaClient singleton.
 *
 * The client — and with it `getEnv()` validation and the DATABASE_URL
 * lookup — is constructed on first property access, never at import time.
 * `next build` imports this module while collecting page data for every
 * route that touches the database, and that evaluation must not require
 * runtime environment variables (see PR #13: every Vercel deployment since
 * the first one failed on exactly this). Call sites keep the ordinary
 * `db.model.query()` shape; the proxy constructs the real client on first
 * use and forwards every property access to it.
 *
 * The adapter options are normalized through `pgConnectionOptions` — see
 * that module for the production TLS story (Supabase demands TLS; node-pg
 * turns a string-level `sslmode` into verification, so the parameter is
 * stripped and TLS is applied explicitly, libpq `require` semantics).
 */
export const db = new Proxy({} as PrismaClient, {
  get(_target, property) {
    globalForPrisma.prisma ??= new PrismaClient({
      adapter: new PrismaPg(pgConnectionOptions(getEnv().DATABASE_URL)),
    });
    return Reflect.get(globalForPrisma.prisma, property);
  },
});
