import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";

import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validations/auth";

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

        // Throttle brute-force attempts per email address.
        const limit = await checkRateLimit("login", `email:${email}`);
        if (!limit.success) {
          logger.warn("Login rate limit exceeded", { email });
          return null;
        }

        const user = await db.user.findUnique({
          where: { email: email.toLowerCase() },
        });
        if (!user?.passwordHash) return null;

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
        return token;
      }
      // P6-02: re-validate role/status on every request (the JWT callback
      // runs each time the session cookie is decoded, not just at sign-in),
      // so admin suspensions, restores, and role changes take effect for
      // existing sessions immediately instead of living in the token until
      // expiry. A deleted user keeps a session shape that every guard
      // rejects — equivalent to being signed out.
      if (typeof token.id === "string" && token.id.length > 0) {
        const current = await db.user.findUnique({
          where: { id: token.id },
          select: { name: true, role: true, status: true },
        });
        if (!current) {
          token.status = "SUSPENDED";
        } else {
          token.name = current.name;
          token.role = current.role;
          token.status = current.status;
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
