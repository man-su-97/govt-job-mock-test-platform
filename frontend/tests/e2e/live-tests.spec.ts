import { test, expect } from "@playwright/test";

test.describe("Live & Scheduled Tests Hub & Navigation", () => {
  test("bottom navigation displays Home, Mocks, Live Tests, and Profile", async ({ page }) => {
    await page.goto("/exams");

    const bottomNav = page.locator("nav.fixed.bottom-0");
    await expect(bottomNav).toBeVisible();

    await expect(bottomNav.getByText(/Home|হোম/i)).toBeVisible();
    await expect(bottomNav.getByText(/Mocks|মক টেস্ট/i)).toBeVisible();
    await expect(bottomNav.getByText(/Live Tests|লাইভ টেস্ট/i)).toBeVisible();
    await expect(bottomNav.getByText(/Profile|প্রোফাইল/i)).toBeVisible();

    // Verify the radio icon and live indicator in BottomNav
    const liveTestsLink = bottomNav.locator('a[href="/live-tests"]');
    await expect(liveTestsLink).toBeVisible();
  });

  test("legacy /practice route redirects cleanly to /exams", async ({ page }) => {
    await page.goto("/practice");
    await expect(page).toHaveURL(/.*\/exams.*/);
  });

  test("/live-tests renders Live Now, Upcoming with countdown, and Past Archive sections", async ({
    page,
  }) => {
    const now = new Date();
    const activeStart = new Date(now.getTime() - 30 * 60 * 1000).toISOString(); // 30 mins ago
    const activeEnd = new Date(now.getTime() + 90 * 60 * 1000).toISOString(); // in 90 mins

    const upcomingStart = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(); // tomorrow
    const upcomingEnd = new Date(now.getTime() + 26 * 60 * 60 * 1000).toISOString();

    const pastStart = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString(); // 2 days ago
    const pastEnd = new Date(now.getTime() - 46 * 60 * 60 * 1000).toISOString();

    const mockLiveExams = [
      {
        id: "aaaaaaaa-1111-2222-3333-444444444444",
        title_en: "Sunday All-Bengal Live Mock #4",
        title_bn: "রবিবাসরীয় অল-বেঙ্গল লাইভ মক ৪",
        slug: "sunday-all-bengal-live-mock-4",
        duration_minutes: 90,
        total_marks: 100,
        question_count: 100,
        is_published: true,
        is_free: false,
        is_scheduled_event: true,
        scheduled_start_at: activeStart,
        scheduled_end_at: activeEnd,
        syllabus_notes: "Full length syllabus: English, GK, Arithmetic.",
      },
      {
        id: "bbbbbbbb-1111-2222-3333-444444444444",
        title_en: "Upcoming WB Police SI Live Marathon",
        title_bn: "আসন্ন ডাব্লিউবি পুলিশ এসআই লাইভ ম্যারাথন",
        slug: "upcoming-wb-police-si-live-marathon",
        duration_minutes: 90,
        total_marks: 100,
        question_count: 100,
        is_published: true,
        is_free: false,
        is_scheduled_event: true,
        scheduled_start_at: upcomingStart,
        scheduled_end_at: upcomingEnd,
        syllabus_notes: "Complete reasoning and arithmetic special drill.",
      },
      {
        id: "cccccccc-1111-2222-3333-444444444444",
        title_en: "Past WBPSC Clerkship Mega Live Test #3",
        title_bn: "অতীত ডাব্লিউবিপিএসসি ক্লার্কশিপ মেগা লাইভ ৩",
        slug: "past-wbpsc-clerkship-mega-live-3",
        duration_minutes: 90,
        total_marks: 100,
        question_count: 100,
        is_published: true,
        is_free: false,
        is_scheduled_event: true,
        scheduled_start_at: pastStart,
        scheduled_end_at: pastEnd,
        syllabus_notes: null,
      },
    ];

    await page.route("**/api/v1/exams*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockLiveExams),
      });
    });

    await page.goto("/live-tests");

    // 1. Live Now section
    await expect(page.getByText(/Live Now/i)).toBeVisible();
    await expect(page.getByText("Sunday All-Bengal Live Mock #4")).toBeVisible();
    await expect(page.getByText(/Free Entry/i)).toBeVisible();

    // 2. Upcoming section
    await expect(page.getByText(/Upcoming Live Tests/i)).toBeVisible();
    await expect(page.getByText("Upcoming WB Police SI Live Marathon")).toBeVisible();
    await expect(page.getByText(/Starts Soon/i)).toBeVisible();
    await expect(page.getByText(/Complete reasoning and arithmetic/i)).toBeVisible();

    // 3. Past Archive section
    await expect(page.getByText(/Past Live Events/i)).toBeVisible();
    await expect(page.getByText("Past WBPSC Clerkship Mega Live Test #3")).toBeVisible();
  });
});
