import "dotenv/config";

import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "admin@codelap.local";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "ChangeMe123!";
const STUDENT_EMAIL = process.env.STUDENT_EMAIL ?? "student@codelap.local";
const STUDENT_PASSWORD = process.env.STUDENT_PASSWORD ?? "Learn456!";

const BCRYPT_ROUNDS = 12;

interface SeedUser {
  email: string;
  name: string;
  role: "ADMIN" | "STUDENT";
  password: string;
}

const users: SeedUser[] = [
  { email: ADMIN_EMAIL, name: "Platform Admin", role: "ADMIN", password: ADMIN_PASSWORD },
  { email: STUDENT_EMAIL, name: "Demo Student", role: "STUDENT", password: STUDENT_PASSWORD },
];

async function upsertUser(user: SeedUser) {
  const passwordHash = await bcrypt.hash(user.password, BCRYPT_ROUNDS);

  return db.user.upsert({
    where: { email: user.email },
    update: { name: user.name, role: user.role, passwordHash, status: "ACTIVE" },
    create: {
      email: user.email,
      name: user.name,
      role: user.role,
      passwordHash,
      status: "ACTIVE",
      profile: { create: {} },
    },
  });
}

async function main() {
  for (const user of users) {
    const saved = await upsertUser(user);
    console.log(`Seeded ${saved.role.toLowerCase()}: ${saved.email}`);
  }

  if (process.env.NODE_ENV === "production" && ADMIN_PASSWORD === "ChangeMe123!") {
    console.warn(
      "WARNING: default admin password used in production — set ADMIN_PASSWORD to a strong secret.",
    );
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
