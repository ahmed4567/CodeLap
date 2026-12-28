import { defineConfig } from "@playwright/test";

// End-to-end test configuration. The suites under tests/e2e drive the real
// production build (next start) in a real browser against the local embedded
// PostgreSQL. Vitest never picks these specs up because its include pattern
// only covers src test files.
//
// Run with the embedded database up:
//   bash /home/z/my-project/scripts/with-pg.sh npx playwright test
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60000,
  expect: { timeout: 10000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3000",
    locale: "en-US",
    timezoneId: "UTC",
  },
  webServer: {
    command: "npx next start -p 3000",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: true,
    timeout: 120000,
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
