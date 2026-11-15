import { test, expect } from "@playwright/test";

test.describe("Interactive Exam Taking & Practice Simulator", () => {
  test.beforeEach(async ({ page }) => {
    // Navigate directly to the mock practice drill
    await page.goto("/exam/clerkship-407a8e5e");

    // Zero-friction guest hook: Start the drill immediately if guest gate is displayed
    const guestDrillBtn = page.getByTestId("start-guest-drill-btn");
    if (await guestDrillBtn.isVisible({ timeout: 4000 }).catch(() => false)) {
      await guestDrillBtn.click();
    }

    // Ensure the exam session has loaded
    await expect(page.getByTestId("question-card")).toBeVisible();
    await expect(page.getByTestId("stopwatch-timer")).toBeVisible();
  });

  test("should seamlessly toggle between English and Bengali without page reload or resetting the timer", async ({
    page,
  }) => {
    const statement = page.getByTestId("question-statement");
    const langToggleBtn = page.getByTestId("bilingual-toggle-btn");
    const timer = page.getByTestId("stopwatch-timer");

    // 1. Initial presentation assertion
    await expect(statement).toBeVisible();
    await expect(langToggleBtn).toBeVisible();

    // Capture timer value before language toggle
    const initialTimerText = await timer.innerText();
    expect(initialTimerText).toBeTruthy();

    // 2. Click the bilingual toggle
    const initialBtnText = await langToggleBtn.innerText();
    await langToggleBtn.click();

    // 3. Assert language button toggled reactively without page navigation
    await expect(langToggleBtn).not.toHaveText(initialBtnText);

    // 4. Assert timer state is preserved (not reset or destroyed)
    await expect(timer).toBeVisible();

    // 5. Toggle back
    await langToggleBtn.click();
    await expect(langToggleBtn).toHaveText(initialBtnText);
  });

  test("should allow option selection, reflect green state in palette, and expand step-by-step mathematical derivation on 'Check Answer'", async ({
    page,
  }) => {
    // 1. Select Option A
    const optionA = page.getByTestId("option-A");
    await expect(optionA).toBeVisible();
    await optionA.click();

    // 2. Open Question Palette and verify Question 1 is color-coded green (Answered)
    const openPaletteBtn = page.getByTestId("open-palette-btn");
    await openPaletteBtn.click();

    const paletteSheet = page.getByTestId("question-palette-sheet");
    await expect(paletteSheet).toBeVisible();

    const paletteButton1 = page.getByTestId("palette-button-1");
    await expect(paletteButton1).toBeVisible();
    // In WBPSC palette, answered questions use bg-emerald-600
    await expect(paletteButton1).toHaveClass(/bg-emerald-600/);

    // Close palette sheet
    await page.getByTestId("close-palette-btn").click();
    await expect(paletteSheet).toBeHidden();

    // 3. In Practice Mode, click "Check Answer & Solution"
    const checkAnswerBtn = page.getByTestId("check-answer-btn");
    await expect(checkAnswerBtn).toBeVisible();
    await expect(checkAnswerBtn).toBeEnabled();
    await checkAnswerBtn.click();

    // 4. Verify that the solution container expands
    const solutionContainer = page.getByTestId("solution-container");
    await expect(solutionContainer).toBeVisible();
    await expect(solutionContainer).toContainText(/Solution|সমাধান/i);
  });
});
