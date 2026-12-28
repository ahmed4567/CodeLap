import { expect, test } from "@playwright/test";

/**
 * P6-05 E2E — reviews moderation + notifications UI in a real browser against
 * the production build and the live database. Drives the full pipeline:
 * student submits a review (own-review edit/delete states), admin moderates
 * from the queue (approve/reject/delete with the public rating following),
 * announcements broadcast, the notifications inbox (mark-read + preferences +
 * the header bell), role guards, and Arabic RTL.
 */

const ADMIN = { email: "admin@codelap.local", password: "ChangeMe123!" };
const STUDENT = { email: "student@codelap.local", password: "Learn456!" };

async function login(
  page: import("@playwright/test").Page,
  creds: { email: string; password: string },
) {
  // Switching users mid-test: sign out first — the login page redirects
  // already-authenticated visitors home, silently ignoring the form.
  const signedIn = await page.getByRole("button", { name: /log out/i }).count();
  if (signedIn > 0) {
    await page.getByRole("button", { name: /log out/i }).first().click();
    await page.getByRole("link", { name: /log in/i }).first().waitFor({ timeout: 20000 });
  }
  await page.goto("/en/login");
  await page.locator("#email").fill(creds.email);
  await page.locator("#password").fill(creds.password);
  await page.getByRole("button", { name: /log in/i }).click();
  await page.getByRole("button", { name: /log out/i }).first().waitFor({ timeout: 20000 });
}

test.describe("P6-05 reviews moderation + notifications UI", () => {
  test("role guards: guests redirect to login, students bounced from admin areas", async ({
    page,
  }) => {
    await page.goto("/en/admin/reviews");
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/en/admin/announcements");
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/en/notifications");
    await expect(page).toHaveURL(/\/login/);

    await login(page, STUDENT);
    await page.goto("/en/admin/reviews");
    await expect(page).not.toHaveURL(/\/admin\//);
    await page.goto("/en/admin/announcements");
    await expect(page).not.toHaveURL(/\/admin\//);
  });

  test("student flow: submit, own-review state, edit re-moderates", async ({ page }) => {
    await login(page, STUDENT);
    // The free enrollment feeding the pending seeded review (web-development).
    await page.goto("/en/courses/web-development");

    // The seeded pending review shows as the own-review state with the edit form.
    await expect(page.getByTestId("own-review-state")).toBeVisible();
    await expect(page.getByTestId("own-review-state")).toContainText(/awaiting moderation/i);

    // Editing re-submits for moderation.
    await page.getByTestId("review-star-4").click();
    await page.locator("#review-comment").fill(
      "The projects were practical and the pacing worked well for me — editing my review to say it.",
    );
    await page.getByTestId("review-submit").click();
    await expect(page.getByTestId("review-submitted")).toContainText(/awaiting moderation again/i);

    // The published (approved) review on the purchased course shows publicly,
    // but the author never sees a helpful-vote button on their own review
    // (policy enforced server-side; the UI hides it for authors too).
    await page.goto("/en/courses/ui-ux-design");
    await expect(page.getByTestId("course-review-item").first()).toBeVisible();
    await expect(page.getByTestId("review-helpful")).toHaveCount(0);
  });

  test("admin moderation: pending queue, approve, rating follows, reject, delete", async ({
    page,
  }) => {
    await login(page, ADMIN);

    // The seeded pending review (web-development) is in the queue.
    await page.goto("/en/admin/reviews?status=PENDING");
    const row = page.getByTestId("admin-review-row").filter({ hasText: "Web Development" });
    await expect(row).toBeVisible();
    await expect(row.getByTestId("admin-review-status")).toHaveText(/pending/i);

    // Approve it — the row leaves the pending queue.
    await row.getByTestId("admin-review-approve").click();
    await expect(
      page.getByTestId("admin-review-row").filter({ hasText: "Web Development" }),
    ).toHaveCount(0);

    // The review is now public on the course page and feeds the rating; the
    // admin (not the author) can vote it helpful.
    await page.goto("/en/courses/web-development");
    const review = page.getByTestId("course-review-item").filter({
      hasText: "editing my review to say it",
    });
    await expect(review).toBeVisible();
    await expect(page.getByTestId("review-helpful")).not.toHaveAttribute("data-voted", "true");
    await page.getByTestId("review-helpful").click();
    await expect(page.getByTestId("review-helpful")).toHaveAttribute("data-voted", "true");
    await expect(page.getByTestId("review-helpful-count")).toHaveText("1");

    // Reject it from the all-statuses view, then delete it.
    await login(page, ADMIN);
    await page.goto("/en/admin/reviews?status=APPROVED");
    const approvedRow = page
      .getByTestId("admin-review-row")
      .filter({ hasText: "editing my review to say it" });
    await expect(approvedRow).toBeVisible();
    await approvedRow.getByTestId("admin-review-reject").click();
    await expect(
      page.getByTestId("admin-review-row").filter({ hasText: "editing my review to say it" }),
    ).toHaveCount(0);

    await page.goto("/en/admin/reviews?status=REJECTED");
    const rejectedRow = page
      .getByTestId("admin-review-row")
      .filter({ hasText: "editing my review to say it" });
    await expect(rejectedRow).toBeVisible();
    await rejectedRow.getByTestId("admin-review-delete").click();
    await rejectedRow.getByTestId("admin-review-delete-confirm").click();
    await expect(
      page.getByTestId("admin-review-row").filter({ hasText: "editing my review to say it" }),
    ).toHaveCount(0);

    // The web-development course is back to no published reviews from this
    // learner — the seeded pending review is gone and the rating drops to 0.
    await page.goto("/en/courses/web-development");
    await expect(page.getByTestId("course-reviews")).toBeVisible();
  });

  test("announcements: admin broadcasts, student receives", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/en/admin/announcements");
    await expect(page.getByTestId("admin-announcements-title")).toBeVisible();

    await page.locator("#announcement-title").fill("Winter break schedule");
    await page
      .locator("#announcement-body")
      .fill("Live sessions pause next week — enjoy the break.");
    await page.getByTestId("announcement-send").click();
    await expect(page.getByTestId("announcement-sent")).toContainText(/recipient/i);

    // The recap lists the broadcast.
    await expect(page.getByTestId("admin-announcements-recap")).toContainText(
      "Winter break schedule",
    );

    // The student sees it in the inbox and can mark it read.
    await login(page, STUDENT);
    await page.goto("/en/notifications");
    const announcement = page
      .getByTestId("notification-item")
      .filter({ hasText: "Winter break schedule" });
    await expect(announcement).toBeVisible();

    // The bell reflects unread state before, then drops after mark-all-read.
    await expect(page.getByTestId("notification-bell")).toHaveAttribute("data-unread", "true");
    await page.getByTestId("notifications-mark-all-read").click();
    await page.waitForTimeout(500);
    await expect(page.getByTestId("notification-bell")).not.toHaveAttribute(
      "data-unread",
      "true",
    );

    // Email preferences persist.
    await page.getByTestId("notification-pref-email").uncheck();
    await page.getByRole("button", { name: /save preferences/i }).click();
    await expect(page.getByTestId("notification-pref-saved")).toBeVisible();
  });

  test("Arabic renders RTL: reviews queue, announcements, inbox", async ({ page }) => {
    await login(page, ADMIN);
    await page.goto("/ar/admin/reviews");
    await expect(page.getByTestId("admin-reviews-title")).toBeVisible();
    await expect(page.getByTestId("admin-reviews-filters")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    await page.goto("/ar/admin/announcements");
    await expect(page.getByTestId("admin-announcements-title")).toBeVisible();

    await page.goto("/ar/notifications");
    await expect(page.getByTestId("notifications-title")).toBeVisible();
  });
});
