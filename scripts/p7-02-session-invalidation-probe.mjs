// p7-02-session-invalidation-probe.mjs — live proof that a password reset
// now invalidates pre-reset sessions (P7-02 fix #2).
//
// Steps: sign in as the seeded student via the real credentials flow,
// confirm the dashboard is reachable with the session cookie, flip the
// password hash in the database (exactly what resetPasswordAction's update
// does), then re-request the dashboard with the SAME cookie — the JWT
// callback's password stamp no longer matches, so the guard must bounce the
// stale session to the login page.
import pg from "pg";
import bcrypt from "bcryptjs";

const base = "http://127.0.0.1:3000";
const email = "student@codelap.local";
const password = "Learn456!"; // seeded demo password (prisma/seed.ts default)

let cookies = {};
function cookieHeader() {
  return Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}
function absorb(res) {
  for (const raw of res.headers.getSetCookie?.() ?? []) {
    const [pair] = raw.split(";");
    const eq = pair.indexOf("=");
    cookies[pair.slice(0, eq)] = pair.slice(eq + 1);
  }
}

// 1. CSRF token
const csrfRes = await fetch(`${base}/api/auth/csrf`);
absorb(csrfRes);
const { csrfToken } = await csrfRes.json();

// 2. Credentials sign-in
const body = new URLSearchParams({
  email,
  password,
  csrfToken,
  json: "true",
});
const signInRes = await fetch(`${base}/api/auth/callback/credentials`, {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookieHeader() },
  body,
  redirect: "manual",
});
absorb(signInRes);
if (signInRes.status >= 400) {
  throw new Error(`sign-in failed: ${signInRes.status}`);
}

const sessionRes = await fetch(`${base}/api/auth/session`, {
  headers: { cookie: cookieHeader() },
});
const session = await sessionRes.json();
console.log("1. signed in as:", session?.user?.email ?? "(none)");

// 3. Dashboard reachable with the live session
const beforeRes = await fetch(`${base}/en/dashboard`, {
  headers: { cookie: cookieHeader() },
  redirect: "manual",
});
console.log(
  "2. dashboard before reset:",
  beforeRes.status,
  beforeRes.headers.get("location") ?? "(ok)",
);

// 4. Flip the password hash in the DB (what resetPasswordAction does)
const client = new pg.Client({
  connectionString: "postgresql://postgres:postgres@127.0.0.1:5433/postgres",
});
await client.connect();
const newHash = await bcrypt.hash("ProbeNewPass789!", 12);
await client.query('UPDATE users SET "passwordHash" = $1 WHERE email = $2', [newHash, email]);
await client.end();
// NOTE: the probe mutates the seeded password — restore afterwards with:
//   UPDATE users SET "passwordHash" = <hash of Learn456!> WHERE email = 'student@codelap.local'

// 5. SAME cookie after the reset → the guard must reject the stale session
const afterRes = await fetch(`${base}/en/dashboard`, {
  headers: { cookie: cookieHeader() },
  redirect: "manual",
});
const location = afterRes.headers.get("location") ?? "";
console.log("3. dashboard after reset:", afterRes.status, location || "(ok)");

const bounced = afterRes.status === 307 || afterRes.status === 302 || /login/.test(location);
if (beforeRes.status === 200 && bounced) {
  console.log("PASS — the pre-reset session was invalidated by the password reset");
} else {
  console.log("FAIL — the stale session survived the password reset");
  process.exitCode = 1;
}
