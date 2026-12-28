import { expect, test } from "@playwright/test";

/**
 * P6-03 E2E — admin course + category management in a real browser against
 * the production build and the live database. Drives every write path:
 * category CRUD, course create/edit, duplicate rejection, publish/unpublish
 * (proving publication status controls catalog visibility), archive,
 * deletion guards, role guards, and Arabic RTL.
 */

const ADMIN = { email: "admin@codelap.local", password: "ChangeMe123!" };
const STUDENT = { email: "student@codelap.local", password: "Learn456!" };

async function login(page: import("@playwright/test").Page, creds: { email: string; password: string }) {
  await page.goto("/en/login");
  await page.locator("#email").fill(creds.email);
  await page.locator("#password").fill(creds.password);
  await page.getByRole("button", { name: /log in/i }).click();
  // The login form lands on the home page; the header's log-out control is
  // the reliable "session established" signal.
  await page.getByRole("button", { name: /log out/i }).first().waitFor({ timeout: 20000 });
}

test.describe("P6-03 admin catalog management", () => {
  test("role guards: guests and students never see the admin catalog area", async ({ page }) => {
    await page.goto("/en/admin/courses");
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/en/admin/categories");
    await expect(page).toHaveURL(/\/login/);

    await login(page, STUDENT);
    await page.goto("/en/admin/courses");
    await expect(page).not.toHaveURL(/\/admin\//);
  });

  test("courses list: search, filters, and row details render", async ({ page }) => {
    await login(page, ADMIN);

    await page.goto("/en/admin/courses");
    await expect(page.getByTestId("admin-courses-title")).toBeVisible();
    await expect(page.getByTestId("admin-courses-table")).toBeVisible();
    await expect(page.getByTestId("admin-course-row").first()).toBeVisible();

    // Search narrows the table (matches the web development bootcamp).
    await page.getByLabel("Search courses").fill("web");
    await page.getByRole("button", { name: "Apply" }).click();
    await page.waitForURL(/q=web/);
    expect(await page.getByTestId("admin-course-row").count()).toBeGreaterThanOrEqual(1);

    // Status filter keeps only published courses.
    await page.goto("/en/admin/courses?status=PUBLISHED");
    const rows = page.getByTestId("admin-course-row");
    const count = await rows.count();
    for (let i = 0; i < count; i += 1) {
      await expect(rows.nth(i).getByTestId("admin-course-status")).toHaveText(/Published/i);
    }
  });

  test("category lifecycle: create, duplicate rejection, edit, delete", async ({ page }) => {
    await login(page, ADMIN);

    // Create.
    await page.goto("/en/admin/categories/new");
    await page.getByTestId("admin-category-name-input").fill("E2E Quality Assurance");
    await page.getByTestId("admin-category-slug-input").fill("e2e-qa");
    await page.getByTestId("admin-category-description-input").fill("Temporary E2E category");
    await page.getByTestId("admin-category-order-input").fill("42");
    await page.getByTestId("admin-category-create-submit").click();
    await page.waitForURL(/\/admin\/categories\/[^/]+$/);
    await expect(page.getByTestId("admin-category-name")).toHaveText("E2E Quality Assurance");
    await expect(page.getByTestId("admin-category-stat-courses")).toContainText("0");
    await expect(page.getByTestId("admin-category-courses-empty")).toBeVisible();

    // Duplicate slug is rejected server-side.
    await page.goto("/en/admin/categories/new");
    await page.getByTestId("admin-category-name-input").fill("E2E Duplicate");
    await page.getByTestId("admin-category-slug-input").fill("e2e-qa");
    await page.getByTestId("admin-category-create-submit").click();
    await expect(page.getByTestId("admin-category-form-error")).toHaveText(/already exists/i);

    // Edit: rename + mark featured.
    await page.goto("/en/admin/categories");
    await page.getByTestId("admin-category-link-e2e-qa").click();
    await page.getByTestId("admin-category-name-input").fill("E2E QA (renamed)");
    await page.getByTestId("admin-category-featured-input").check();
    await page.getByTestId("admin-category-save").click();
    await expect(page.getByTestId("admin-category-save-ok")).toBeVisible();
    await expect(page.getByTestId("admin-category-name")).toHaveText("E2E QA (renamed)");

    // Delete (two-step confirm) — no courses assigned, so it succeeds.
    await page.getByTestId("admin-category-delete").click();
    await page.getByTestId("admin-category-delete-confirm").click();
    await page.waitForURL(/\/admin\/categories$/);
    await expect(page.getByTestId("admin-category-link-e2e-qa")).toHaveCount(0);
  });

  test("course lifecycle: create draft, edit price, publish, unpublish, archive, delete", async ({ page }) => {
    await login(page, ADMIN);

    // Create a premium draft course.
    await page.goto("/en/admin/courses/new");
    await page.getByTestId("admin-course-title-input").fill("E2E Playwright Masterclass");
    await page.getByTestId("admin-course-slug-input").fill("e2e-playwright-masterclass");
    await page.getByTestId("admin-course-short-input").fill("Drive browsers like a conductor");
    await page
      .getByTestId("admin-course-description-input")
      .fill("A full tour of reliable end-to-end testing with Playwright against real applications.");
    await page.getByTestId("admin-course-objectives-input").fill("Write stable selectors\nDebug flakes");
    await page.getByTestId("admin-course-prerequisites-input").fill("JavaScript basics");
    await page.getByTestId("admin-course-category-select").selectOption({ index: 1 });
    await page.getByTestId("admin-course-instructor-input").fill("E2E Runner");
    await page.getByTestId("admin-course-pricing-select").selectOption("PREMIUM");
    await page.getByTestId("admin-course-price-input").fill("39.99");
    await page.getByTestId("admin-course-create-submit").click();
    await page.waitForURL(/\/admin\/courses\/[^/]+$/);
    await expect(page.getByTestId("admin-course-name")).toHaveText("E2E Playwright Masterclass");
    await expect(page.getByTestId("admin-course-detail-status")).toHaveText(/Draft/i);
    await expect(page.getByTestId("admin-course-detail-pricing")).toHaveText(/USD 39\.99/);
    await expect(page.getByTestId("admin-course-curriculum-empty")).toBeVisible();

    // Edit the price (money validation round-trip through the action).
    await page.getByTestId("admin-course-price-input").fill("29.99");
    await page.getByTestId("admin-course-save").click();
    await expect(page.getByTestId("admin-course-save-ok")).toBeVisible();
    await expect(page.getByTestId("admin-course-detail-pricing")).toHaveText(/USD 29\.99/);

    // Publish → the course appears in the public catalog …
    await page.getByTestId("admin-course-status-publish").click();
    await expect(page.getByTestId("admin-course-detail-status")).toHaveText(/Published/i);
    await expect(page.getByTestId("admin-course-view-catalog")).toBeVisible();
    await page.goto("/en/courses/e2e-playwright-masterclass");
    await expect(page.getByRole("heading", { name: "E2E Playwright Masterclass" })).toBeVisible();

    // … unpublish → it disappears (the acceptance criterion: a 404).
    await page.goto("/en/admin/courses");
    await page.getByTestId("admin-course-link-e2e-playwright-masterclass").click();
    await page.getByTestId("admin-course-status-unpublish").click();
    await expect(page.getByTestId("admin-course-detail-status")).toHaveText(/Draft/i);
    const unpublished = await page.goto("/en/courses/e2e-playwright-masterclass");
    expect(unpublished?.status()).toBe(404);

    // Archive → also out of the catalog, status ARCHIVED.
    await page.goto("/en/admin/courses");
    await page.getByTestId("admin-course-link-e2e-playwright-masterclass").click();
    await page.getByTestId("admin-course-status-archive").click();
    await expect(page.getByTestId("admin-course-detail-status")).toHaveText(/Archived/i);

    // Duplicate slug is rejected server-side.
    await page.goto("/en/admin/courses/new");
    await page.getByTestId("admin-course-title-input").fill("E2E Duplicate");
    await page.getByTestId("admin-course-slug-input").fill("e2e-playwright-masterclass");
    await page.getByTestId("admin-course-short-input").fill("Short description here");
    await page
      .getByTestId("admin-course-description-input")
      .fill("A duplicate slug attempt to prove server-side rejection works.");
    await page.getByTestId("admin-course-category-select").selectOption({ index: 1 });
    await page.getByTestId("admin-course-instructor-input").fill("E2E Runner");
    await page.getByTestId("admin-course-create-submit").click();
    await expect(page.getByTestId("admin-course-form-error")).toHaveText(/already exists/i);

    // Delete (two-step) — no enrollments, so it succeeds and lands on the list.
    await page.goto("/en/admin/courses");
    await page.getByTestId("admin-course-link-e2e-playwright-masterclass").click();
    await page.getByTestId("admin-course-delete").click();
    await page.getByTestId("admin-course-delete-confirm").click();
    await page.waitForURL(/\/admin\/courses$/);
    await expect(page.getByTestId("admin-course-link-e2e-playwright-masterclass")).toHaveCount(0);
  });

  test("seeded course detail: stats, curriculum, and the deletion guard", async ({ page }) => {
    await login(page, ADMIN);

    await page.goto("/en/admin/courses");
    await page.getByTestId("admin-course-link-ui-ux-design").click();
    await expect(page.getByTestId("admin-course-stat-enrollments")).toBeVisible();
    await expect(page.getByTestId("admin-course-curriculum-list")).toBeVisible();
    // The demo purchase gives this course an enrollment: deletion is blocked.
    await expect(page.getByTestId("admin-course-delete-blocked")).toBeVisible();
    await expect(page.getByTestId("admin-course-delete-confirm")).toHaveCount(0);
  });

  test("category with courses: deletion is blocked with an inline note", async ({ page }) => {
    await login(page, ADMIN);

    // The design category carries the seeded UI/UX course.
    await page.goto("/en/admin/categories");
    await page.getByTestId("admin-category-link-design").click();
    await expect(page.getByTestId("admin-category-courses-list")).toBeVisible();
    await expect(page.getByTestId("admin-category-delete-blocked")).toBeVisible();
    await expect(page.getByTestId("admin-category-delete-confirm")).toHaveCount(0);
  });

  test("Arabic RTL: courses and categories render mirrored", async ({ page }) => {
    await login(page, ADMIN);

    await page.goto("/ar/admin/courses");
    await expect(page.getByTestId("admin-courses-title")).toHaveText("الدورات");
    await expect(page.getByTestId("admin-courses-table")).toBeVisible();

    await page.goto("/ar/admin/categories");
    await expect(page.getByTestId("admin-categories-title")).toHaveText("التصنيفات");
    await expect(page.getByTestId("admin-categories-table")).toBeVisible();
  });
});
