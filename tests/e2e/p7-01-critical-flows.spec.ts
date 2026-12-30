import { expect, test, type Page } from "@playwright/test";

/**
 * P7-01 E2E — critical flows for launch, driven in a real browser against
 * the production build and the live database:
 *
 *   register → login → enroll → learn (progress/notes/bookmarks) → quiz →
 *   course completion + certificate (public verification + PDF), plus the
 *   offline-payment loop (decision D-01): an admin records a collected
 *   payment that grants the premium course to the learner.
 *
 * Every test is self-contained: it registers its own fresh learner
 * (`e2e-<timestamp>@codelap.local`) and drives the flow as that learner —
 * no state is shared between tests, and reruns against a persistent
 * database never collide with earlier runs' users.
 */

const ADMIN = { email: "admin@codelap.local", password: "ChangeMe123!" };
const E2E_PASSWORD = "E2ePass456!";

/**
 * Deterministic demo lesson ids (src/lib/demo-catalog.ts) for the free
 * web-development course: sections 1–4 with three lessons each, in order —
 * the quiz lesson (section 5) is completed by passing the quiz itself.
 */
const WEB_DEV_LESSONS = [
  "demo-web-development-s1-l1",
  "demo-web-development-s1-l2",
  "demo-web-development-s1-l3",
  "demo-web-development-s2-l1",
  "demo-web-development-s2-l2",
  "demo-web-development-s2-l3",
  "demo-web-development-s3-l1",
  "demo-web-development-s3-l2",
  "demo-web-development-s3-l3",
  "demo-web-development-s4-l1",
  "demo-web-development-s4-l2",
  "demo-web-development-s4-l3",
];
const QUIZ_LESSON = "demo-web-development-s5-l1";

/**
 * Registers a fresh learner through the real form; the app signs the new
 * account in immediately. Returns the identity for later logins in the
 * same test.
 */
async function registerFreshLearner(page: Page) {
  const email = `e2e-${Date.now()}-${Math.floor(Math.random() * 1_000)}@codelap.local`;
  await page.goto("/en/register");
  await page.locator("#name").fill("E2E Learner");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(E2E_PASSWORD);
  await page.locator("#confirmPassword").fill(E2E_PASSWORD);
  await page.locator("#terms").check();
  await page.getByRole("button", { name: /create account/i }).click();

  // The account is created and the user is signed in directly.
  await page.getByRole("button", { name: /log out/i }).first().waitFor({ timeout: 20000 });
  await expect(page).toHaveURL(/\/en(\/)?$/);
  return { name: "E2E Learner", email, password: E2E_PASSWORD };
}

async function login(page: Page, creds: { email: string; password: string }) {
  // Always end any active session first: a credentials sign-in cannot
  // replace an already-active one (it silently no-ops), so switching users
  // mid-test requires an explicit sign-out. The public header says
  // "Log out" while the admin area says "Sign out" — both are covered.
  const signOut = page.getByRole("button", { name: /^(log out|sign out)$/i });
  if (await signOut.count()) {
    await signOut.first().click();
    await page.getByRole("link", { name: /log in/i }).first().waitFor({ timeout: 20000 });
  }
  await page.goto("/en/login");
  await page.locator("#email").fill(creds.email);
  await page.locator("#password").fill(creds.password);
  await page.getByRole("button", { name: /log in/i }).click();
  await page.getByRole("button", { name: /log out/i }).first().waitFor({ timeout: 20000 });
}

test.describe("P7-01 critical flows", () => {
  test("register: account created and auto signed-in; login round-trip rejects bad password; Arabic RTL", async ({
    page,
  }) => {
    const learner = await registerFreshLearner(page);

    // Sign out, then a wrong password is rejected with a clear error.
    await page.getByRole("button", { name: /log out/i }).first().click();
    await page.getByRole("link", { name: /log in/i }).first().waitFor({ timeout: 20000 });

    await page.goto("/en/login");
    await page.locator("#email").fill(learner.email);
    await page.locator("#password").fill("WrongPass123!");
    await page.getByRole("button", { name: /log in/i }).click();
    await expect(page.getByText("Invalid email or password.")).toBeVisible();

    // The correct password signs the new learner back in.
    await page.locator("#password").fill(learner.password);
    await page.getByRole("button", { name: /log in/i }).click();
    await page.getByRole("button", { name: /log out/i }).first().waitFor({ timeout: 20000 });

    // The Arabic register page renders right-to-left with the same form.
    await page.goto("/ar/register");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("#name")).toBeVisible();
  });

  test("enroll: guest is sent to login, learner enrolls in the free course; Arabic pages RTL", async ({
    page,
  }) => {
    // Guests see the sign-in call to action, not an enroll button.
    await page.goto("/en/courses/web-development");
    await expect(page.getByTestId("enroll-login-required")).toBeVisible();

    // A fresh learner registers (auto signed-in) and enrolls.
    await registerFreshLearner(page);
    await page.goto("/en/courses/web-development");
    await page.getByTestId("enroll-button").click();
    await expect(page.getByTestId("enrolled-state")).toBeVisible();

    // The enrolled learner's course and player pages render in Arabic RTL —
    // the data-testid hooks are locale-neutral.
    await page.goto("/ar/courses/web-development");
    await expect(page.getByTestId("enrolled-state")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.goto("/ar/learn/web-development/demo-web-development-s1-l1");
    await expect(page.getByTestId("lesson-player")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });

  test("learner journey: learn every lesson, pass the quiz, earn the verifiable certificate", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const learner = await registerFreshLearner(page);

    // Enroll in the free course to unlock the curriculum.
    await page.goto("/en/courses/web-development");
    await page.getByTestId("enroll-button").click();
    await expect(page.getByTestId("enrolled-state")).toBeVisible();

    // A personal note on the first lesson (P3-04) …
    await page.goto(`/en/learn/web-development/${WEB_DEV_LESSONS[0]}`);
    await expect(page.getByTestId("lesson-player")).toBeVisible();
    await page.getByTestId("note-input").fill("Structure first, then style.");
    await page.getByTestId("add-note-button").click();
    await expect(page.getByTestId("notes-list")).toContainText("Structure first, then style.");

    // … and a bookmark that toggles (aria-pressed round-trips).
    await page.getByTestId("bookmark-button").click();
    await expect(page.getByTestId("bookmark-button")).toHaveAttribute("aria-pressed", "true");

    // Walk the whole curriculum: mark each lesson complete — the badge is
    // server-rendered after the action, so it is the source of truth.
    for (const lessonId of WEB_DEV_LESSONS) {
      await page.goto(`/en/learn/web-development/${lessonId}`);
      await page.getByTestId("mark-complete-button").click();
      await expect(page.getByTestId("lesson-completed-badge")).toBeVisible({ timeout: 20000 });
    }

    // The final quiz: the question order is randomized, so each question is
    // located by its prompt; answers follow the demo catalog's keys.
    await page.goto(`/en/learn/web-development/${QUIZ_LESSON}`);
    await expect(page.getByTestId("quiz-runner")).toBeVisible();
    await page.getByTestId("quiz-start-button").click();
    await page.getByTestId("quiz-submit-button").waitFor({ timeout: 20000 });

    const question = (text: string) => page.locator("li").filter({ hasText: text }).first();

    await question("Which HTML element represents the highest-level heading")
      .locator("label")
      .filter({ hasText: "<h1>" })
      .locator("input[type=radio]")
      .check();

    await question("Semantic HTML improves accessibility")
      .getByRole("button", { name: "True" })
      .click();

    const layout = question("Which layout tools belong to modern CSS");
    await layout.locator("label").filter({ hasText: "Flexbox" }).locator("input[type=checkbox]").check();
    await layout.locator("label").filter({ hasText: "CSS Grid" }).locator("input[type=checkbox]").check();

    await question("Which CSS property sets the space inside an element")
      .locator("input[type=text]")
      .fill("padding");

    await question("What does CSS stand for")
      .locator("label")
      .filter({ hasText: "Cascading Style Sheets" })
      .locator("input[type=radio]")
      .check();

    await page.getByTestId("quiz-submit-button").click();
    await page.getByTestId("quiz-results").waitFor({ timeout: 30000 });

    // All five answers are correct: score 100, passed, course completed.
    await expect(page.getByTestId("quiz-score")).toContainText("100");
    await expect(page.getByTestId("quiz-course-completed")).toBeVisible();

    // The public verification page confirms the certificate for this learner.
    await page
      .getByTestId("quiz-course-completed")
      .getByRole("link", { name: /view certificate/i })
      .click();
    await expect(page).toHaveURL(/\/en\/verify\//);
    await expect(page.getByTestId("certificate-verification")).toContainText(learner.name);
    await expect(page.getByTestId("certificate-valid")).toBeVisible();

    // The PDF downloads with the right content type.
    const pdfHref = await page.getByRole("link", { name: /download pdf/i }).getAttribute("href");
    const pdf = await page.request.get(pdfHref ?? "");
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toContain("application/pdf");
    expect((await pdf.body()).length).toBeGreaterThan(1_000);
  });

  test("offline payment: admin records the collected payment granting the premium course", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const learner = await registerFreshLearner(page);

    await login(page, ADMIN);
    await page.goto("/en/admin/enrollments/new");
    await expect(page.getByTestId("admin-enrollment-create-form")).toBeVisible();

    await page
      .getByTestId("admin-enrollment-user-select")
      .selectOption({ label: `${learner.name} — ${learner.email}` });
    await page
      .getByTestId("admin-enrollment-course-select")
      .selectOption({ value: "demo-course-ui-ux-design" });

    // A premium course pre-checks "record payment" with the price pre-filled.
    await expect(page.getByTestId("admin-enrollment-record-payment")).toBeChecked();
    await expect(page.getByTestId("admin-payment-amount-input")).toHaveValue("49.00");
    await page.getByTestId("admin-payment-reference-input").fill(
      `e2e-receipt-${learner.email.split("@")[0]}`,
    );

    await page.getByTestId("admin-enrollment-create-submit").click();

    // The enrollment detail page shows the active enrollment + the payment.
    await expect(page).toHaveURL(/\/en\/admin\/enrollments\/[^/]+$/, { timeout: 30000 });
    await expect(page.getByTestId("admin-enrollment-course-title")).toContainText(/UI\/UX/i);
    await expect(page.getByTestId("admin-payment-summary")).toContainText("USD 49.00");
    await expect(page.getByTestId("admin-payment-summary")).toContainText(/bank transfer/i);

    // The learner's premium course is unlocked by the recorded purchase.
    await login(page, learner);
    await page.goto("/en/courses/ui-ux-design");
    await expect(page.getByTestId("enrolled-state")).toBeVisible();
    await page.goto("/en/learn/ui-ux-design/demo-ui-ux-design-s1-l1");
    await expect(page.getByTestId("lesson-player")).toBeVisible();
  });
});
