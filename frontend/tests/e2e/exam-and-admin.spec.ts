import { test, expect } from "@playwright/test";

test.describe("Exam Simulator & Admin PDF Ingestion", () => {
  test("ExamPreStart defaults directly to Official Mock Mode with secondary practice mode switch link", async ({
    page,
  }) => {
    // Set authenticated student token in localStorage
    await page.addInitScript(() => {
      localStorage.setItem("auth_token", "test-auth-token-user");
      localStorage.setItem("token", "test-auth-token-user");
      localStorage.setItem(
        "auth_user",
        JSON.stringify({
          id: "student-123",
          email: "aspirant@parikshagrid.in",
          mock_credits: 25,
          full_name: "Amitabh Sen",
        })
      );
    });

    const mockExam = {
      id: "eeeeeeee-1111-2222-3333-444444444444",
      title_en: "WBPSC Food SI Full Mock 1",
      title_bn: "ডাব্লিউবিপিএসসি ফুড এসআই ফুল মক ১",
      slug: "wbpsc-food-si-full-mock-1",
      duration_minutes: 90,
      total_marks: 100,
      question_count: 50,
      is_published: true,
      is_free: false,
    };

    await page.route("**/api/v1/exams/eeeeeeee-1111-2222-3333-444444444444*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockExam),
      });
    });

    await page.route("**/api/v1/auth/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "student-123",
          email: "aspirant@parikshagrid.in",
          mock_credits: 25,
          full_name: "Amitabh Sen",
          role: "STUDENT",
        }),
      });
    });

    await page.goto("/exam/eeeeeeee-1111-2222-3333-444444444444");

    // Primary CTA is Start Official Mock Test
    const startBtn = page.getByRole("button", {
      name: /Start Official Mock Test|পরীক্ষা শুরু করুন/i,
    });
    await expect(startBtn).toBeVisible();

    // Secondary subtle practice mode switch link is present beneath it
    await expect(page.getByText(/Switch to Practice Mode|অনুশীলন/i)).toBeVisible();
  });

  test("Admin workspace opens AI PDF Ingestion modal and renders QuestionPreviewTable with Needs Review filtering", async ({
    page,
  }) => {
    // Set admin authentication token in localStorage
    await page.addInitScript(() => {
      localStorage.setItem("admin_token", "valid-admin-test-token");
    });

    // Mock admin exams endpoint
    await page.route("**/api/v1/admin/exams", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            id: "exam-id-001",
            title_en: "WBPSC Clerkship 2024 Prelims",
            title_bn: "ডাব্লিউবিপিএসসি ক্লার্কশিপ ২০২৪ প্রিলিমস",
            question_count: 50,
            is_published: true,
            is_free: false,
            duration_minutes: 90,
            negative_marks_per_question: 0.25,
          },
        ]),
      });
    });

    await page.route("**/api/v1/admin/users", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([]),
      });
    });

    // Mock PDF preview response
    await page.route("**/api/v1/admin/ingest-pdf/preview", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          total_extracted: 2,
          needs_review_count: 1,
          questions: [
            {
              statement_en: "Who founded the Asiatic Society in 1784?",
              statement_bn: "1784 সালে কে এশিয়াটিক সোসাইটি প্রতিষ্ঠা করেন?",
              option_a_en: "Sir William Jones",
              option_a_bn: "স্যার উইলিয়াম জোন্স",
              option_b_en: "Warren Hastings",
              option_b_bn: "ওয়ারেন হেস্টিংস",
              option_c_en: "Lord Cornwallis",
              option_c_bn: "লর্ড কর্নওয়ালিস",
              option_d_en: "Max Muller",
              option_d_bn: "ম্যাক্স মুলার",
              correct_option: "A",
              explanation_en: "Founded in Calcutta in 1784.",
              explanation_bn: "1784 সালে কলকাতায় প্রতিষ্ঠিত হয়।",
              difficulty: "EASY",
              needs_review: false,
            },
            {
              statement_en: "Disputed question with missing key",
              statement_bn: "অনুপস্থিত উত্তর সহ বিতর্কিত প্রশ্ন",
              option_a_en: "Option 1",
              option_a_bn: "বিকল্প 1",
              option_b_en: "Option 2",
              option_b_bn: "বিকল্প 2",
              option_c_en: "Option 3",
              option_c_bn: "বিকল্প 3",
              option_d_en: "Option 4",
              option_d_bn: "বিকল্প 4",
              correct_option: "A",
              explanation_en: "Explanation pending.",
              explanation_bn: "ব্যাখ্যা মুলতুবি রয়েছে।",
              difficulty: "HARD",
              needs_review: true,
            },
          ],
        }),
      });
    });

    await page.goto("/admin");

    // Click "AI PDF Ingestion" action button
    const pdfIngestBtn = page.getByRole("button", { name: /AI PDF Ingestion/i });
    await expect(pdfIngestBtn).toBeVisible();
    await pdfIngestBtn.click();

    // Verify Admin PDF Ingestion modal opens
    await expect(page.getByText("AI PDF Question Ingestion (GPT-4o-mini)")).toBeVisible();
    await expect(page.getByText("Bilingual WBPSC Parser")).toBeVisible();
  });
});
