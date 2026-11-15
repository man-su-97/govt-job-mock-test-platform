import { test, expect } from "@playwright/test";

test.describe("WBPSC Subject-Chapter Taxonomy & Dashboard Filters", () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to candidate dashboard
    await page.goto("/dashboard");

    // Wait for the main dashboard content to load
    await expect(page.getByRole("heading", { name: /West Bengal Mock Test/i })).toBeVisible();
    await expect(page.getByTestId("subject-filters-group")).toBeVisible();
  });

  test("should dynamically display nested chapter pills upon subject selection and filter exam cards", async ({
    page,
  }) => {
    // 1. Initial State: Secondary chapter container should not be visible when "All" is active
    await expect(page.getByTestId("chapter-filter-container")).toBeHidden();

    // 2. Select "Math" from primary subject tabs
    const mathSubjectBtn = page.getByTestId("subject-filter-math");
    await expect(mathSubjectBtn).toBeVisible();
    await mathSubjectBtn.click();

    // 3. Assert that secondary chapter filter container dynamically expands
    const chapterFilterContainer = page.getByTestId("chapter-filter-container");
    await expect(chapterFilterContainer).toBeVisible();

    // Assert that the specific WBPSC chapter pill "Compound Interest" is rendered
    const compoundInterestPill = page.getByRole("button", { name: "Compound Interest" });
    await expect(compoundInterestPill).toBeVisible();

    // 4. Click the "Compound Interest" chapter pill
    await compoundInterestPill.click();

    // 5. Assert the filtered Exam Card renders with exact taxonomy header & target suitability
    const examsContainer = page.getByTestId("exams-list-container");
    await expect(examsContainer).toBeVisible();

    const mathCard = examsContainer.getByTestId(/^exam-card-/).first();
    await expect(mathCard).toBeVisible();

    // Check Header: "Math: Compound Interest"
    const cardHeader = mathCard.getByTestId("exam-card-header");
    await expect(cardHeader).toBeVisible();
    await expect(cardHeader).toHaveText("Math: Compound Interest");

    // Check Target Suitability Badge: contains "Target: WBPSC"
    const suitabilityBadges = mathCard.getByTestId("exam-suitability-badge");
    await expect(suitabilityBadges.first()).toBeVisible();
    await expect(suitabilityBadges.first()).toContainText(/Target:\s*WBPSC/i);

    // 6. Test Reset: Click "Reset to All" and verify return to full catalog
    const resetBtn = page.getByTestId("reset-filter-btn");
    await expect(resetBtn).toBeVisible();
    await resetBtn.click();

    // Chapter filter should collapse
    await expect(chapterFilterContainer).toBeHidden();
  });
});
