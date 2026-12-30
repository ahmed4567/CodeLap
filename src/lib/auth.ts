import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import { headers } from "next/headers";

import { db } from "@/lib/db";
import { passwordStamp } from "@/lib/session-stamp";
import { logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validations/auth";

/**
 * P7-02: a bcrypt hash of a fixed, non-secret string used only to spend the
 * same CPU time as a real password comparison when the email does not
 * exist, removing the user-enumeration timing oracle. It unlocks nothing —
 * comparing against it can only ever return false.
 */
const DUMMY_BCRYPT_HASH = "$2b$12$TJe4EcyfG6xpO/M9Wld9M.LBCeERBdLtoTD4uf3/v3pikqT6xk3rK";

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  adapter: PrismaAdapter(db),
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const { email, password } = parsed.data;

        // P7-02: throttle per client IP as well as per email address — a
        // per-email limit alone allows password spraying across many
        // accounts from one source.
        const headerList = await headers();
        const forwarded = headerList.get("x-forwarded-for");
        const clientIp = forwarded?.split(",")[0]?.trim() ?? "local";
        const ipLimit = await checkRateLimit("login", `ip:${clientIp}`);
        if (!ipLimit.success) {
          logger.warn("Login rate limit exceeded (per IP)");
          return null;
        }

        // Throttle brute-force attempts per email address.
        const limit = await checkRateLimit("login", `email:${email}`);
        if (!limit.success) {
          logger.warn("Login rate limit exceeded", { email });
          return null;
        }

        const user = await db.user.findUnique({
          where: { email: email.toLowerCase() },
        });
        if (!user?.passwordHash) {
          // P7-02: equalize timing for unknown emails so a missing account
          // cannot be distinguished from a wrong password by response time.
          await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
          return null;
        }

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;

        if (user.status !== "ACTIVE") {
          logger.warn("Blocked sign-in attempt for suspended user", { email });
          return null;
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
          pwStamp: passwordStamp(user.passwordHash),
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.status = user.status;
        // P7-02: the password stamp rides the JWT from the moment it is
        // issued — sign-in is the only reliable re-encode point (page-level
        // decodes are read-only), so the claim must be set here.
        token.pw = user.pwStamp;
        return token;
      }
      // P6-02: re-validate role/status on every request (the JWT callback
      // runs each time the session cookie is decoded, not just at sign-in),
      // so admin suspensions, restores, and role changes take effect for
      // existing sessions immediately instead of living in the token until
      // expiry. A deleted user keeps a session shape that every guard
      // rejects — equivalent to being signed out.
      //
      // P7-02: the same re-validation now also carries a password stamp.
      // The stamp was fixed into the token at sign-in; on every later request
      // it is compared with the hash currently in the database, and a
      // mismatch means the password was reset after this session was
      // issued — the session is invalidated (SUSPENDED) and the user signs
      // in again with the new password. A password reset can no longer be
      // survived by a stolen pre-reset cookie.
      if (typeof token.id === "string" && token.id.length > 0) {
        const current = await db.user.findUnique({
          where: { id: token.id },
          select: { name: true, role: true, status: true, passwordHash: true },
        });
        if (!current) {
          token.status = "SUSPENDED";
        } else {
          token.name = current.name;
          token.role = current.role;
          token.status = current.status;
          const stamp =
            current.passwordHash === null ? undefined : passwordStamp(current.passwordHash);
          if (token.pw !== undefined && stamp !== token.pw) {
            // Password changed since this session was issued → force re-auth.
            token.status = "SUSPENDED";
          } else {
            token.pw = stamp;
          }
        }
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id ?? "";
        session.user.role = token.role ?? "STUDENT";
        session.user.status = token.status ?? "ACTIVE";
      }
      return session;
    },
  },
});
