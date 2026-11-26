import { test, expect } from "@playwright/test";

test.describe("Public & Razorpay Compliance Smoke Tests", () => {
  test("unauthenticated visitors can access all public legal and contact pages without login redirection", async ({
    page,
  }) => {
    const publicRoutes = [
      { path: "/", titleSubstring: "ParikshaGrid" },
      { path: "/pricing", titleSubstring: "Pricing" },
      { path: "/privacy-policy", titleSubstring: "Privacy Policy" },
      { path: "/terms", titleSubstring: "Terms" },
      { path: "/refund-policy", titleSubstring: "Refund Policy" },
      { path: "/contact", titleSubstring: "Contact" },
    ];

    for (const route of publicRoutes) {
      await page.goto(route.path);
      await expect(page).not.toHaveURL(/.*\/login.*/);
      await expect(page.locator("body")).toBeVisible();
    }
  });

  test("pricing page displays exact updated tiers and eliminates stale pricing residue", async ({
    page,
  }) => {
    await page.goto("/pricing");

    // Tier 1: Free Starter
    await expect(page.getByText("Free Starter", { exact: false })).toBeVisible();
    await expect(page.getByText("₹0", { exact: false })).toBeVisible();
    await expect(page.getByText(/25\s*(free|টি\s*ফ্রি)?\s*mock/i)).toBeVisible();

    // Tier 2: Monthly Pro
    await expect(page.getByText("Monthly Pro", { exact: false })).toBeVisible();
    await expect(page.getByText("₹50", { exact: false })).toBeVisible();

    // Tier 3: Annual Pass
    await expect(page.getByText("Annual Pass", { exact: false })).toBeVisible();
    await expect(page.getByText("₹400", { exact: false })).toBeVisible();

    // Zero stale residue check
    const pageContent = await page.content();
    expect(pageContent).not.toContain("₹199");
    expect(pageContent).not.toContain("₹499");
    expect(pageContent).not.toMatch(/20\s+free\s+mock/i);
    expect(pageContent).not.toMatch(/২০টি\s+ফ্রি/);
  });

  test("global footer contains ParikshaGrid branding, support email, and legal links", async ({
    page,
  }) => {
    await page.goto("/");

    const footer = page.locator("footer");
    await expect(footer).toBeVisible();

    // Branding (single-language in default EN mode; switchable to বাংলা via toggle)
    await expect(footer).toContainText("ParikshaGrid");
    await expect(footer).toContainText("support@parikshagrid.in");

    // Working legal links in footer
    const termsLink = footer.locator('a[href="/terms"]');
    const privacyLink = footer.locator('a[href="/privacy-policy"]');
    const refundLink = footer.locator('a[href="/refund-policy"]');
    const contactLink = footer.locator('a[href="/contact"]');

    await expect(termsLink).toBeVisible();
    await expect(privacyLink).toBeVisible();
    await expect(refundLink).toBeVisible();
    await expect(contactLink).toBeVisible();
  });
});
