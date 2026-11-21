import { test, expect } from "@playwright/test";

test.describe("Signup, 25-Credit Provisioning & Guest Gate", () => {
  test("unauthenticated visitors at exam pre-start are shown Signup CTA with 25 free tests and no guest attempt", async ({
    page,
  }) => {
    // Mock exam list and single exam response so test is isolated and fast
    await page.route("**/api/v1/exams*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            id: "11111111-2222-3333-4444-555555555555",
            title_en: "WBPSC Clerkship Starter Mock 1",
            title_bn: "ডাব্লিউবিপিএসসি ক্লার্কশিপ স্টার্টার মক ১",
            slug: "wbpsc-clerkship-starter-mock-1",
            duration_minutes: 90,
            total_marks: 100,
            question_count: 100,
            is_published: true,
            is_free: false,
          },
        ]),
      });
    });

    await page.route("**/api/v1/exams/11111111-2222-3333-4444-555555555555*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "11111111-2222-3333-4444-555555555555",
          title_en: "WBPSC Clerkship Starter Mock 1",
          title_bn: "ডাব্লিউবিপিএসসি ক্লার্কশিপ স্টার্টার মক ১",
          slug: "wbpsc-clerkship-starter-mock-1",
          duration_minutes: 90,
          total_marks: 100,
          question_count: 100,
          is_published: true,
          is_free: false,
        }),
      });
    });

    // Visit exam pre-start without authentication
    await page.goto("/exam/11111111-2222-3333-4444-555555555555");

    // Must show Sign Up Free CTA with 25 Free Tests
    await expect(page.getByText(/Sign Up Free/i)).toBeVisible();
    await expect(page.getByText(/25 Free Mock Tests/i)).toBeVisible();

    // Must NOT show any "Attempt as Guest" button or option
    const pageText = await page.content();
    expect(pageText).not.toContain("Attempt as Guest");
    expect(pageText).not.toContain("গেস্ট হিসেবে শুরু করুন");
  });

  test("student signup provisions 25 mock credits, redirects to dashboard with activation card, and reflects on profile", async ({
    page,
  }) => {
    const mockUser = {
      id: "99999999-8888-7777-6666-555555555555",
      email: `aspirant_${Date.now()}@example.com`,
      phone_number: "9876543210",
      full_name: "Sourav Ganguly",
      role: "STUDENT",
      preferred_language: "bn",
      subscription_tier: "FREE_TIER",
      mock_credits: 25,
      is_active: true,
      created_at: new Date().toISOString(),
    };

    // Mock register and me endpoints
    await page.route("**/api/v1/auth/register", async (route) => {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          access_token: "mock-jwt-token-25-credits",
          token_type: "bearer",
          user: mockUser,
        }),
      });
    });

    await page.route("**/api/v1/auth/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockUser),
      });
    });

    await page.route("**/api/v1/users/me/wallet", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          balance_credits: 25,
          total_granted: 25,
          transactions: [],
        }),
      });
    });

    await page.route("**/api/v1/users/me/attempts*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([]),
      });
    });

    await page.route("**/api/v1/users/me/mistakes*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([]),
      });
    });

    await page.route("**/api/v1/exams*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            id: "11111111-2222-3333-4444-555555555555",
            title_en: "WBPSC Clerkship Official Mock 1",
            title_bn: "ডাব্লিউবিপিএসসি ক্লার্কশিপ অফিসিয়াল মক ১",
            slug: "wbpsc-clerkship-official-mock-1",
            duration_minutes: 90,
            total_marks: 100,
            question_count: 100,
            is_published: true,
            is_free: false,
          },
        ]),
      });
    });

    // 1. Visit signup page
    await page.goto("/signup");
    await expect(page.getByText("ParikshaGrid", { exact: false })).toBeVisible();

    // Fill registration form
    await page.fill('input[placeholder*="Sourav Mukherjee"], input[type="text"]:first-of-type', "Sourav Ganguly");
    await page.fill('input[type="email"]', mockUser.email);
    await page.fill('input[type="tel"], input[placeholder*="98765"]', "9876543210");
    await page.fill('input[type="password"]', "Pariksha@2026");

    // Submit form
    await page.click('button[type="submit"]');

    // 2. Asserts redirect to /dashboard
    await expect(page).toHaveURL(/.*\/dashboard.*/);

    // Verify 25 Free Mock Tests Launch Bonus Activation Banner
    await expect(page.getByText(/25 Free Mock Tests Unlocked/i)).toBeVisible();
    await expect(page.getByText(/Start Recommended Starter Mock/i)).toBeVisible();

    // 3. Visit /profile and verify wallet card shows 25 credits
    await page.goto("/profile");
    await expect(page.getByText(/25/)).toBeVisible();
    await expect(page.getByText(/Mock Credits|মক ক্রেডিট/i)).toBeVisible();
  });
});
