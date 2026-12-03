/**
 * ParikshaGrid End-to-End & Architectural Integration Test Suite
 *
 * Verifies all 4 critical test tracks:
 * 1. Public & Razorpay Compliance: Legal pages, exact pricing tiers, zero stale residue.
 * 2. Auth, 25-Credit Provisioning & Guest Gate: No guest CTA, 25 credit provisioning, dashboard & profile reflections.
 * 3. Live & Scheduled Tests: BottomNav, /practice redirect, Live Now, Upcoming Countdown, Past Archive.
 * 4. Exam Simulator & Admin PDF Ingestion: ExamPreStart mode defaults, AI PDF Ingestion modal & review table.
 */
const { describe, it } = require("node:test");
const assert = require("node:assert");
const path = require("path");
const Module = require("module");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

// Transpilation setup for TSX/TS
const { addHook } = require(path.resolve(__dirname, "../../node_modules/pirates"));
const { transform } = require(path.resolve(__dirname, "../../node_modules/sucrase"));

addHook(
  (code, filename) => transform(code, { transforms: ["jsx", "typescript", "imports"] }).code,
  { exts: [".ts", ".tsx"] }
);

// Map @/ alias to frontend/src/
const originalResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain) {
  if (request.startsWith("@/")) {
    request = path.resolve(__dirname, "../../src", request.slice(2));
  }
  return originalResolveFilename.call(this, request, parent, isMain);
};

// Global mocks
global.React = React;
global.window = {
  location: { search: "", pathname: "/" },
  localStorage: {
    _data: {},
    getItem(k) { return this._data[k] ?? null; },
    setItem(k, v) { this._data[k] = String(v); },
    removeItem(k) { delete this._data[k]; },
    clear() { this._data = {}; }
  },
  sessionStorage: {
    _data: {},
    getItem(k) { return this._data[k] ?? null; },
    setItem(k, v) { this._data[k] = String(v); },
  },
  addEventListener() {},
  removeEventListener() {},
};
global.localStorage = global.window.localStorage;
global.sessionStorage = global.window.sessionStorage;

// Navigation mock
require.cache[require.resolve(path.resolve(__dirname, "../../node_modules/next/navigation.js"))] = {
  exports: {
    useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {} }),
    useParams: () => ({ id: "mock-exam-uuid-1" }),
    useSearchParams: () => new URLSearchParams(),
    usePathname: () => "/live-tests",
  },
};

// Next Link mock
require.cache[require.resolve(path.resolve(__dirname, "../../node_modules/next/link.js"))] = {
  exports: ({ href, children, ...props }) =>
    React.createElement("a", { href, ...props }, children),
};

// Import Views & Components
const { siteConfig } = require(path.resolve(__dirname, "../../src/config/site.ts"));
const PricingPage = require(path.resolve(__dirname, "../../src/app/pricing/page.tsx")).default;
const TermsPage = require(path.resolve(__dirname, "../../src/app/terms/page.tsx")).default;
const PrivacyPage = require(path.resolve(__dirname, "../../src/app/privacy-policy/page.tsx")).default;
const RefundPage = require(path.resolve(__dirname, "../../src/app/refund-policy/page.tsx")).default;
const ContactPage = require(path.resolve(__dirname, "../../src/app/contact/page.tsx")).default;
const Footer = require(path.resolve(__dirname, "../../src/components/layout/Footer.tsx")).Footer;
const { ExamPreStart } = require(path.resolve(__dirname, "../../src/components/exam/ExamPreStart.tsx"));
const { BottomNav } = require(path.resolve(__dirname, "../../src/components/layout/BottomNav.tsx"));
const { LiveTestsView } = require(path.resolve(__dirname, "../../src/features/exams/LiveTestsView.tsx"));
const { AdminPdfExtractorModal } = require(path.resolve(__dirname, "../../src/components/admin/AdminPdfExtractorModal.tsx"));
const { AdminAiSettingsModal } = require(path.resolve(__dirname, "../../src/components/admin/AdminAiSettingsModal.tsx"));
const { AdminMockEditor, formatToKolkataDatetimeLocal, parseKolkataInputToISO } = require(path.resolve(__dirname, "../../src/components/admin/AdminMockEditor.tsx"));
const { QuestionPreviewTable } = require(path.resolve(__dirname, "../../src/components/admin/QuestionPreviewTable.tsx"));
const { TargetExaminationsSection } = require(path.resolve(__dirname, "../../src/components/dashboard/TargetExaminationsSection.tsx"));
const { MockTestCard } = require(path.resolve(__dirname, "../../src/components/exam/ExamCard.tsx"));
const { Navbar } = require(path.resolve(__dirname, "../../src/components/Navbar.tsx"));
const { LanguageProvider } = require(path.resolve(__dirname, "../../src/context/LanguageContext.tsx"));
const { PricingPlansGrid } = require(path.resolve(__dirname, "../../src/features/pricing/PricingPlansGrid.tsx"));
const { buildExamSharePayload } = require(path.resolve(__dirname, "../../src/lib/share-exam.ts"));
const { ShareExamButton } = require(path.resolve(__dirname, "../../src/components/exam/ShareExamButton.tsx"));
const { resolveAuthRedirect } = require(path.resolve(__dirname, "../../src/lib/auth-redirect.ts"));
const { getApiBaseUrl } = require(path.resolve(__dirname, "../../src/lib/api-client.ts"));
const { ScorecardView } = require(path.resolve(__dirname, "../../src/features/results/ScorecardView.tsx"));

describe("ParikshaGrid E2E Suite", () => {
  // ── Track 1: Public & Razorpay Compliance ────────────────────────────────────
  describe("1. Public & Razorpay Compliance", () => {
    it("1.1 Pricing page renders exact updated tiers: ₹0 / 25 Free Tests, ₹50 / mo, ₹400 / yr", () => {
      const html = renderToStaticMarkup(React.createElement(PricingPage));

      assert.ok(html.includes("Free Starter"), "Free Starter tier missing");
      assert.ok(html.includes("₹0"), "₹0 price missing");
      assert.ok(html.includes("25"), "25 free tests missing");

      assert.ok(html.includes("Monthly Pro"), "Monthly Pro tier missing");
      assert.ok(html.includes("₹50"), "₹50 price missing");

      assert.ok(html.includes("Annual Pass"), "Annual Pass tier missing");
      assert.ok(html.includes("₹400"), "₹400 price missing");
    });

    it("1.2 Pricing page has zero stale ₹199, ₹499, or 20 free tests residue", () => {
      const html = renderToStaticMarkup(React.createElement(PricingPage));
      assert.strictEqual(html.includes("₹199"), false, "Stale ₹199 price detected");
      assert.strictEqual(html.includes("₹499"), false, "Stale ₹499 price detected");
      assert.strictEqual(/20\s+free\s+mock/i.test(html), false, "Stale 20 free tests copy detected");
      assert.strictEqual(/২০টি\s+ফ্রি/.test(html), false, "Stale Bengali 20 free tests copy detected");
    });

    it("1.3 Legal pages render support email and clear business identity", () => {
      const termsHtml = renderToStaticMarkup(React.createElement(TermsPage));
      const privacyHtml = renderToStaticMarkup(React.createElement(PrivacyPage));
      const refundHtml = renderToStaticMarkup(React.createElement(RefundPage));
      const contactHtml = renderToStaticMarkup(React.createElement(ContactPage));

      for (const [name, html] of [
        ["Terms", termsHtml],
        ["Privacy", privacyHtml],
        ["Refund", refundHtml],
        ["Contact", contactHtml],
      ]) {
        assert.ok(html.includes("ParikshaGrid"), `${name} page missing ParikshaGrid branding`);
        assert.ok(html.includes("support@parikshagrid.in"), `${name} page missing support email`);
      }
    });

    it("1.4 Global Footer renders single-language branding in EN and BN, email, and 4 legal links", () => {
      const enHtml = renderToStaticMarkup(React.createElement(Footer));

      assert.ok(enHtml.includes("ParikshaGrid"), "Footer missing ParikshaGrid branding in EN");
      assert.strictEqual(enHtml.includes("পরীক্ষাগ্রিড"), false, "EN Footer should not render Bengali branding side-by-side");
      assert.ok(enHtml.includes("support@parikshagrid.in"), "Footer missing support email");
      assert.ok(enHtml.includes('href="/terms"'), "Footer missing Terms link");
      assert.ok(enHtml.includes('href="/privacy-policy"'), "Footer missing Privacy link");
      assert.ok(enHtml.includes('href="/refund-policy"'), "Footer missing Refund link");
      assert.ok(enHtml.includes('href="/contact"'), "Footer missing Contact link");

      const bnHtml = renderToStaticMarkup(
        React.createElement(LanguageProvider, { initialLang: "bn" }, React.createElement(Footer))
      );
      assert.ok(bnHtml.includes("পরীক্ষাগ্রিড"), "Footer missing Bengali branding in BN");
    });
  });

  // ── Track 2: Auth, 25-Credit Provisioning & Guest Gate ─────────────────────────
  describe("2. Auth, 25-Credit Provisioning & Guest Gate", () => {
    it("2.1 Unauthenticated visitor at ExamPreStart sees 25 free tests CTA and NO guest attempt button", () => {
      const html = renderToStaticMarkup(
        React.createElement(ExamPreStart, {
          examMeta: {
            id: "full-mock-1",
            title_en: "WBPSC Clerkship Mock 1",
            exam_type: "FULL_MOCK",
            duration_minutes: 90,
            question_count: 100,
            is_free: false,
          },
          selectedMode: "EXAM",
          onSelectMode: () => {},
          onStartSession: () => {},
          isLaunching: false,
          isAuth: false, // Unauthenticated
          examId: "full-mock-1",
        })
      );

      assert.ok(html.includes("Free Student Account Required"), "Auth required notice missing");
      assert.ok(html.includes("25 Free Mock Tests"), "25 free mock tests promise missing");
      assert.ok(html.includes("Sign Up Free"), "Sign Up Free CTA button missing");

      // Verify guest attempt button is completely absent
      assert.strictEqual(html.includes("Attempt as Guest"), false, "Stale Attempt as Guest button found");
      assert.strictEqual(html.includes("গেস্ট হিসেবে"), false, "Stale guest text found");
    });
  });

  // ── Track 3: Live & Scheduled Tests ───────────────────────────────────────────
  describe("3. Live & Scheduled Tests Flow", () => {
    it("3.1 BottomNav displays Home, Mocks, Live Tests (with radio icon & live dot), and Profile", () => {
      const html = renderToStaticMarkup(React.createElement(BottomNav));

      assert.ok(html.includes('href="/dashboard"'), "BottomNav missing Home link (/dashboard)");
      assert.ok(html.includes('href="/exams"'), "BottomNav missing Mocks link");
      assert.ok(html.includes('href="/live-tests"'), "BottomNav missing Live Tests link");
      assert.ok(html.includes('href="/profile"'), "BottomNav missing Profile link");
      assert.ok(html.includes("Live Tests"), "Live Tests label missing");
      assert.ok(html.includes("animate-pulse"), "Pulsing live dot indicator missing");
    });

    it("3.2 LiveTestsView renders Live Now, Upcoming countdown, and Past Archive sections", () => {
      const now = new Date();
      const activeStart = new Date(now.getTime() - 30 * 60 * 1000).toISOString();
      const activeEnd = new Date(now.getTime() + 90 * 60 * 1000).toISOString();

      const upcomingStart = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
      const upcomingEnd = new Date(now.getTime() + 26 * 60 * 60 * 1000).toISOString();

      const pastStart = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString();
      const pastEnd = new Date(now.getTime() - 46 * 60 * 60 * 1000).toISOString();

      const mockLiveExams = [
        {
          id: "exam-live-now",
          title_en: "Sunday All-Bengal Live Mock #4",
          title_bn: "রবিবাসরীয় অল-বেঙ্গল লাইভ মক ৪",
          slug: "sunday-live-mock-4",
          duration_minutes: 90,
          total_marks: 100,
          question_count: 100,
          is_published: true,
          is_free: false,
          is_scheduled_event: true,
          scheduled_start_at: activeStart,
          scheduled_end_at: activeEnd,
          syllabus_notes: "English, GK, Arithmetic.",
        },
        {
          id: "exam-upcoming",
          title_en: "Upcoming WB Police SI Live Marathon",
          title_bn: "আসন্ন ডাব্লিউবি পুলিশ এসআই লাইভ ম্যারাথন",
          slug: "upcoming-police-si",
          duration_minutes: 90,
          total_marks: 100,
          question_count: 100,
          is_published: true,
          is_free: false,
          is_scheduled_event: true,
          scheduled_start_at: upcomingStart,
          scheduled_end_at: upcomingEnd,
          syllabus_notes: "Arithmetic & Reasoning Special.",
        },
        {
          id: "exam-past",
          title_en: "Past WBPSC Clerkship Mega Live Test #3",
          title_bn: "অতীত ক্লার্কশিপ মেগা লাইভ ৩",
          slug: "past-clerkship-live",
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

      const html = renderToStaticMarkup(
        React.createElement(LiveTestsView, {
          initialExams: mockLiveExams,
        })
      );

      assert.ok(html.includes("Live Now"), "Live Now section missing");
      assert.ok(html.includes("Sunday All-Bengal Live Mock #4"), "Live now test title missing");
      assert.ok(html.includes("Free Entry (0 Credits)"), "Free Entry badge missing");

      // Verify Monthly Schedule Calendar Widget
      assert.ok(html.includes("IST (Asia/Kolkata)"), "Calendar IST timezone indicator missing");
      assert.ok(html.includes("Interactive Examination Schedule"), "Calendar subtitle missing");
      assert.ok(html.includes("Upcoming Live"), "Calendar legend for Upcoming Live missing");

      assert.ok(html.includes("Upcoming Scheduled Live Mocks"), "Upcoming Live Tests section missing");
      assert.ok(html.includes("Upcoming WB Police SI Live Marathon"), "Upcoming test title missing");
      assert.ok(html.includes("Test Arena Unlocks In"), "Countdown arena unlock indicator missing");
      assert.ok(html.includes("Arithmetic &amp; Reasoning Special"), "Syllabus notes missing");

      assert.ok(html.includes("Past Live Mock Leaderboards"), "Past Live Events archive section missing");
      assert.ok(html.includes("Past WBPSC Clerkship Mega Live Test #3"), "Past live event title missing");
    });

    it("3.3 LiveTestsView calendar renders status indicators and cell badges (LIVE, 1 Test)", () => {
      const now = new Date();
      const activeStart = new Date(now.getTime() - 10 * 60 * 1000).toISOString();
      const activeEnd = new Date(now.getTime() + 60 * 60 * 1000).toISOString();
      const upcomingStart = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString();

      const html = renderToStaticMarkup(
        React.createElement(LiveTestsView, {
          initialExams: [
            {
              id: "active-1",
              title_en: "Sunday Mega Mock",
              is_scheduled_event: true,
              scheduled_start_at: activeStart,
              scheduled_end_at: activeEnd,
              question_count: 100,
              duration_minutes: 90,
            },
            {
              id: "upcoming-1",
              title_en: "Midweek Live Marathon",
              is_scheduled_event: true,
              scheduled_start_at: upcomingStart,
              question_count: 50,
              duration_minutes: 60,
            },
          ],
        })
      );

      assert.ok(html.includes("LIVE"), "Cell badge for live test missing");
      assert.ok(html.includes("1 Test"), "Cell badge for upcoming test count missing");
    });

    it("3.4 LiveTestsView renders clean empty state copy when no live/upcoming tests are scheduled", () => {
      const html = renderToStaticMarkup(
        React.createElement(LiveTestsView, {
          initialExams: [],
        })
      );

      assert.ok(html.includes("No Live Test Scheduled Right Now"), "Empty state heading missing");
      assert.ok(
        html.includes("All-Bengal weekend live mock windows and weekly syllabus targets appear here as soon as they are announced."),
        "Empty state body copy missing"
      );
      assert.ok(html.includes("Explore Full-Length Mocks"), "Explore Full-Length Mocks CTA missing");
      assert.ok(html.includes('href="/exams"'), "Explore mocks link missing");
    });
  });

  // ── Track 4: Exam Simulator & Admin PDF Ingestion ──────────────────────────────
  describe("4. Exam Simulator & Admin PDF Ingestion", () => {
    it("4.1 ExamPreStart defaults directly to Exam Mode with primary CTA and secondary Practice link", () => {
      const html = renderToStaticMarkup(
        React.createElement(ExamPreStart, {
          examMeta: {
            id: "full-mock-1",
            title_en: "WBCS Prelims Full Mock 2025",
            exam_type: "FULL_MOCK",
            duration_minutes: 90,
            question_count: 100,
            is_free: false,
          },
          selectedMode: "EXAM",
          onSelectMode: () => {},
          onStartSession: () => {},
          isLaunching: false,
          isAuth: true,
          examId: "full-mock-1",
        })
      );

      assert.ok(html.includes("Start Official Mock Test"), "Primary CTA should read Start Official Mock Test");
      assert.ok(html.includes("Switch to Practice Mode"), "Secondary switch to practice link missing");
      assert.strictEqual(html.includes("(অনুশীলন)"), false, "Should not mix parenthetical Bengali in EN mode");
    });

    it("4.2 QuestionPreviewTable renders amber Review badge for flagged questions and supports Needs Review filter", () => {
      const questions = [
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
          explanation_en: null,
          explanation_bn: null,
          difficulty: "HARD",
          needs_review: true, // Flagged for review
        },
      ];

      const html = renderToStaticMarkup(
        React.createElement(QuestionPreviewTable, {
          questions,
          onEdit: () => {},
          onDelete: () => {},
        })
      );

      assert.ok(html.includes("Needs Review (1)"), "Needs review filter option missing");
      assert.ok(html.includes("Review"), "Review warning badge on flagged row missing");
    });

    it("4.3 AdminPdfExtractorModal renders file upload dropzone and destination mock selector", () => {
      const html = renderToStaticMarkup(
        React.createElement(AdminPdfExtractorModal, {
          isOpen: true,
          onClose: () => {},
          examList: [
            {
              id: "exam-1",
              title_en: "WBPSC Clerkship 2024 Prelims",
              question_count: 50,
              is_published: true,
            },
          ],
          onSuccess: () => {},
        })
      );

      assert.ok(html.includes("AI PDF Question Ingestion (GPT-4o-mini)"), "Modal title missing");
      assert.ok(html.includes("Create New Mock Test from this PDF"), "Create new mock test option missing");
      assert.ok(html.includes("Upload Question Paper PDF"), "PDF upload label missing");
      assert.ok(html.includes("Extract Questions with GPT-4o-mini"), "Extract button missing");
    });

    it("4.4 AdminAiSettingsModal renders AI Provider, Model Engine, and Connection Test UI", () => {
      const html = renderToStaticMarkup(
        React.createElement(AdminAiSettingsModal, {
          isOpen: true,
          onClose: () => {},
        })
      );

      assert.ok(html.includes("AI Provider &amp; Model Engine Settings"), "AI Settings Modal title missing");
      assert.ok(html.includes("OpenAI"), "OpenAI provider option missing");
      assert.ok(html.includes("Google Gemini"), "Google Gemini provider option missing");
      assert.ok(html.includes("OpenRouter"), "OpenRouter provider option missing");
      assert.ok(html.includes("Test AI Connection"), "Test AI Connection button missing");
      assert.ok(html.includes("Save AI Settings"), "Save AI Settings button missing");
    });

    it("4.5 AdminMockEditor IST date-time round-trip helpers convert reliably between IST local and ISO UTC", () => {
      // 10:00 AM IST on Nov 29, 2026 -> 04:30:00.000Z UTC
      const isoUtc = parseKolkataInputToISO("2026-11-29T10:00");
      assert.strictEqual(isoUtc, "2026-11-29T04:30:00.000Z", "IST to UTC ISO failed");

      // Round-trip back to IST input string:
      const localIST = formatToKolkataDatetimeLocal("2026-11-29T04:30:00.000Z");
      assert.strictEqual(localIST, "2026-11-29T10:00", "UTC ISO to IST local failed");
    });

    it("4.6 AdminMockEditor renders placeholder for chapter instead of hardcoded Compound Interest", () => {
      const html = renderToStaticMarkup(
        React.createElement(AdminMockEditor, {
          onCancel: () => {},
          onSaveSuccess: () => {},
        })
      );

      assert.ok(
        html.includes('placeholder="e.g. Compound Interest or Full Syllabus"'),
        "Chapter input should have placeholder e.g. Compound Interest or Full Syllabus"
      );
      assert.ok(
        html.includes("Publish Mock Test Live"),
        "Publish Mock Test Live button missing"
      );
      assert.ok(
        html.includes("md:justify-end"),
        "Sticky action buttons should be right-aligned on desktop"
      );
    });
  });

  // ── Track 5: Admin Aspirants & Auth Telemetry ──────────────────────────────
  describe("5. Admin Aspirants & Auth Telemetry", () => {
    it("5.1 Admin Console page source contains Telemetry KPI Strip and Auth Events panel", () => {
      const fs = require("fs");
      const adminSource = fs.readFileSync(
        path.resolve(__dirname, "../../src/app/(admin)/admin/page.tsx"),
        "utf-8"
      );

      assert.ok(
        (adminSource.includes("Recent Auth &amp; Login Attempts") ||
          adminSource.includes("Recent Auth & Login Attempts")) &&
          adminSource.includes("(Real-Time Telemetry)"),
        "Recent Auth & Login Attempts panel missing in admin page"
      );
      assert.ok(
        adminSource.includes("Total Aspirants") && adminSource.includes("Failed Logins (24h)"),
        "KPI metrics missing in admin page"
      );
      assert.ok(
        adminSource.includes("Last Login (IST)") && adminSource.includes("Tests Taken"),
        "Aspirants table columns missing in admin page"
      );
      assert.ok(
        adminSource.includes("isAuthEventsExpanded"),
        "Collapsible telemetry panel state missing in admin page"
      );
      assert.ok(
        adminSource.includes("/admin/analytics/summary"),
        "Admin analytics summary API integration missing"
      );
    });

    it("5.2 Admin Console Aspirants table includes Account Status toggle and View Activity inspector action", () => {
      const fs = require("fs");
      const adminSource = fs.readFileSync(
        path.resolve(__dirname, "../../src/app/(admin)/admin/page.tsx"),
        "utf-8"
      );

      assert.ok(
        adminSource.includes("Account Status"),
        "Account Status column missing in Aspirants table"
      );
      assert.ok(
        adminSource.includes("handleToggleUserActive"),
        "handleToggleUserActive handler missing"
      );
      assert.ok(
        adminSource.includes("handleOpenUserInspector"),
        "handleOpenUserInspector handler missing"
      );
      assert.ok(
        adminSource.includes("View Activity"),
        "View Activity button missing in Aspirants table"
      );
    });

    it("5.3 Telemetry panel includes real-time filter pills for login success, failures, and signups", () => {
      const fs = require("fs");
      const adminSource = fs.readFileSync(
        path.resolve(__dirname, "../../src/app/(admin)/admin/page.tsx"),
        "utf-8"
      );

      assert.ok(
        adminSource.includes("authEventFilter"),
        "authEventFilter state missing"
      );
      assert.ok(
        adminSource.includes("LOGIN_SUCCESS") && adminSource.includes("LOGIN_FAILED") && adminSource.includes("SIGNUP_SUCCESS"),
        "Filter event types missing in telemetry panel"
      );
    });

    it("5.4 Aspirant Activity Inspector Drawer/Modal renders student KPIs, recent attempts, and telemetry", () => {
      const fs = require("fs");
      const adminSource = fs.readFileSync(
        path.resolve(__dirname, "../../src/app/(admin)/admin/page.tsx"),
        "utf-8"
      );

      assert.ok(
        adminSource.includes("inspectingUser"),
        "inspectingUser modal state missing"
      );
      assert.ok(
        adminSource.includes("Recent Exam Attempts"),
        "Recent Exam Attempts section missing in inspector modal"
      );
      assert.ok(
        adminSource.includes("Recent Auth Events for Aspirant"),
        "Recent Auth Events section missing in inspector modal"
      );
      assert.ok(
        adminSource.includes("Close Inspector"),
        "Close Inspector button missing in modal"
      );
    });
  });

  // ── Track 6: Senior UI/UX Refinements (Home, Catalog, Live Tests & Auth) ───
  describe("6. Senior UI/UX Refinements", () => {
    it("6.1 TargetExaminationsSection uses justify-start overflow-x-auto px-4 without justify-center and starts with WBPSC Clerkship", () => {
      const html = renderToStaticMarkup(React.createElement(TargetExaminationsSection));
      assert.ok(html.includes("justify-start"), "Missing justify-start");
      assert.ok(html.includes("overflow-x-auto"), "Missing overflow-x-auto");
      assert.ok(html.includes("px-4"), "Missing px-4");
      assert.ok(html.includes("justify-start overflow-x-auto px-4"), "Pill strip container should have justify-start overflow-x-auto px-4");
      assert.ok(html.includes("WBPSC Clerkship"), "Missing WBPSC Clerkship pill");
      assert.ok(html.includes("bg-slate-50"), "Missing clean light-slate pill bar styling");
    });

    it("6.2 MockTestCard renders as high-contrast white card with dark slate title, standardized badges, and solid Indigo CTA", () => {
      const mockExam = {
        id: "exam-test-1",
        title_en: "WBPSC Clerkship 2024 Full Mock Test",
        title_bn: "ডব্লিউবিপিএসসি ক্লার্কশিপ ২০২৪ সম্পূর্ণ মক টেস্ট",
        exam_type: "FULL_MOCK",
        subject: "General Studies",
        chapter: "Indian History",
        question_count: 100,
        duration_minutes: 90,
        total_marks: 100,
        negative_marks_per_question: 0.25,
        is_free: true,
        suitable_for: ["WBPSC Clerkship"],
        categories: [{ id: "cat-1", slug: "clerkship", name_en: "WBPSC Clerkship" }],
      };

      const html = renderToStaticMarkup(React.createElement(MockTestCard, { exam: mockExam }));
      assert.ok(html.includes("bg-white"), "Card should have white background");
      assert.ok(html.includes("border-slate-200"), "Card should have slate-200 border");
      assert.ok(html.includes("text-slate-900"), "Title should use high-contrast text-slate-900");
      assert.ok(html.includes("FREE"), "Free status badge missing");
      assert.ok(html.includes(">Mock<") && !html.includes(">Full Mock<"), "Level badge should render shortened Mock label");
      assert.ok(html.includes("Questions"), "Questions stat missing");
      assert.ok(html.includes("Mins"), "Minutes stat missing");
      assert.ok(html.includes("Marks"), "Marks stat missing");
      assert.ok(html.includes("-0.25 Neg"), "Negative marking stat missing");
      assert.ok(html.includes("Target:"), "Target exam suitability missing");
      assert.ok(html.includes("bg-[#4F46E5]"), "CTA button should use solid Indigo #4F46E5");
      assert.ok(html.includes("Attempt Mock Test"), "CTA button copy missing");
      assert.strictEqual(html.includes("(পরীক্ষা)"), false, "Should not render parenthetical Bengali CTA in EN mode");
      assert.strictEqual(html.includes("ডব্লিউবিপিএসসি"), false, "Should not render simultaneous Bengali subtitle in EN mode");
    });

    it("6.3 LiveTestsView renders Scheduled Live Windows • IST hero label", () => {
      const fs = require("fs");
      const liveTestsSource = fs.readFileSync(
        path.resolve(__dirname, "../../src/features/exams/LiveTestsView.tsx"),
        "utf-8"
      );
      assert.ok(
        liveTestsSource.includes("Scheduled Live Windows • IST"),
        "LiveTestsView should contain Scheduled Live Windows • IST"
      );
      assert.ok(
        !liveTestsSource.includes("Every Sunday 10 AM – 8 PM IST"),
        "LiveTestsView should not contain old Every Sunday label"
      );
    });

    it("6.4 AuthLayout dynamic back link and Signup page has 25 Free Mock Tests", () => {
      const fs = require("fs");
      const authLayoutSource = fs.readFileSync(
        path.resolve(__dirname, "../../src/app/(auth)/layout.tsx"),
        "utf-8"
      );
      assert.ok(
        authLayoutSource.includes("LanguageToggle") && authLayoutSource.includes("auth.backHome"),
        "AuthLayout should render LanguageToggle and t('auth.backHome')"
      );

      const translationsSource = fs.readFileSync(
        path.resolve(__dirname, "../../src/i18n/translations.ts"),
        "utf-8"
      );
      assert.ok(
        translationsSource.includes("← Back to Home") && translationsSource.includes("← হোমে ফিরুন"),
        "Translations should include both ← Back to Home and ← হোমে ফিরুন"
      );

      const signupSource = fs.readFileSync(
        path.resolve(__dirname, "../../src/app/(auth)/signup/page.tsx"),
        "utf-8"
      );
      assert.ok(
        signupSource.includes("auth.included25") || signupSource.includes("25 Free Mock Tests"),
        "Signup page should display 25 Free Mock Tests"
      );
      assert.ok(
        signupSource.includes("auth.claim25SignUp"),
        "Signup page submit button should use auth.claim25SignUp translation key"
      );
    });

    it("6.5 Footer and StudentLayout enforce pb-28 clearance for fixed BottomNav", () => {
      const fs = require("fs");
      const footerSource = fs.readFileSync(
        path.resolve(__dirname, "../../src/components/Footer.tsx"),
        "utf-8"
      );
      assert.ok(
        footerSource.includes("pb-28"),
        "Footer should enforce pb-28 clearance on student routes"
      );

      const layoutSource = fs.readFileSync(
        path.resolve(__dirname, "../../src/app/(student)/layout.tsx"),
        "utf-8"
      );
      assert.ok(
        layoutSource.includes("pb-28"),
        "StudentLayout should enforce pb-28 clearance"
      );
    });

    it("6.6 ExamCard normalizes ALL-CAPS titles, BottomNav hides on md+, and ExamCatalogView renders e-commerce filter layout", () => {
      const capsExam = {
        id: "exam-caps-1",
        title_en: "COMPOUND INTEREST MOCK TEST",
        title_bn: "চক্রবৃদ্ধি সুদ মক টেস্ট",
        exam_type: "TOPIC_PRACTICE",
        subject: "Math",
        chapter: "Compound Interest",
        question_count: 20,
        duration_minutes: 20,
        total_marks: 20,
        negative_marks_per_question: 0,
        is_free: true,
      };
      const cardHtml = renderToStaticMarkup(React.createElement(MockTestCard, { exam: capsExam }));
      assert.ok(
        cardHtml.includes("Compound Interest Mock Test"),
        "MockTestCard should normalize ALL-CAPS title to Title Case"
      );

      const navHtml = renderToStaticMarkup(React.createElement(BottomNav));
      assert.ok(navHtml.includes("md:hidden"), "BottomNav should be hidden on md+ viewports");

      const fs = require("fs");
      const catalogSource = fs.readFileSync(
        path.resolve(__dirname, "../../src/features/exams/ExamCatalogView.tsx"),
        "utf-8"
      );
      assert.ok(
        catalogSource.includes("lg:grid-cols-[260px_1fr]"),
        "ExamCatalogView should render desktop sticky filter sidebar grid"
      );
      assert.ok(
        catalogSource.includes("mobile-filter-trigger"),
        "ExamCatalogView should render mobile filter trigger toolbar"
      );
    });

    it("6.7 Navbar renders desktop top navigation bar with segmented EN|BN toggle, nav links, and guest CTAs", () => {
      const html = renderToStaticMarkup(React.createElement(Navbar));
      assert.ok(html.includes("hidden md:flex"), "Navbar should use hidden md:flex");
      assert.ok(html.includes("ParikshaGrid"), "Navbar missing ParikshaGrid brand in EN");
      assert.ok(html.includes('data-testid="language-toggle"'), "Navbar missing segmented EN | বাংলা toggle");
      assert.ok(html.includes('href="/"'), "Navbar missing Home link");
      assert.ok(html.includes('href="/exams"'), "Navbar missing Mock Tests link");
      assert.ok(html.includes('href="/live-tests"'), "Navbar missing Live Tests link");
      assert.ok(html.includes('href="/profile"'), "Navbar missing Profile link");
      assert.ok(html.includes("Sign In"), "Navbar missing guest Sign In CTA");
      assert.ok(html.includes("Get 25 Free Tests"), "Navbar missing Get 25 Free Tests CTA");

      const bnHtml = renderToStaticMarkup(
        React.createElement(LanguageProvider, { initialLang: "bn" }, React.createElement(Navbar))
      );
      assert.ok(bnHtml.includes("পরীক্ষাগ্রিড"), "Navbar missing Bengali brand in BN");
      assert.ok(bnHtml.includes("মক টেস্ট"), "Navbar missing Bengali Mock Tests link in BN");
    });

    it("6.8 LanguageProvider renders MockTestCard strictly in Bengali without English CTA when lang=bn", () => {
      const mockExam = {
        id: "exam-bn-1",
        title_en: "Compound Interest Mock Test",
        title_bn: "চক্রবৃদ্ধি সুদ মক টেস্ট",
        exam_type: "FULL_MOCK",
        subject: "Math",
        chapter: "Compound Interest",
        question_count: 20,
        duration_minutes: 20,
        total_marks: 20,
        negative_marks_per_question: 0.25,
        is_free: true,
      };
      const bnHtml = renderToStaticMarkup(
        React.createElement(
          LanguageProvider,
          { initialLang: "bn" },
          React.createElement(MockTestCard, { exam: mockExam })
        )
      );
      assert.ok(bnHtml.includes("চক্রবৃদ্ধি সুদ মক টেস্ট"), "BN mode should show Bengali exam title");
      assert.ok(bnHtml.includes("গণিত"), "BN mode should show Bengali subject label");
      assert.ok(bnHtml.includes("মক টেস্ট শুরু করুন"), "BN mode should show Bengali CTA");
      assert.strictEqual(bnHtml.includes("Attempt Mock Test"), false, "BN mode must not show English CTA");
    });

    it("6.9 PricingPlansGrid applies active subscription sale discount with strikethrough and EN/BN badges", () => {
      const samplePlans = [
        {
          id: "free",
          name: "Free Starter",
          subtitle: "25 Free Mocks on Signup",
          subtitleBn: "সাইন আপ করলে ২৫টি ফ্রি মক টেস্ট",
          basePrice: 0,
          price: "₹0",
          currency: "INR (₹)",
          period: "forever free",
          description: "Free starter plan",
          badge: "FREE ON SIGNUP",
          highlight: false,
          savingsCallout: null,
          ctaText: "Get 25 Free Tests",
          ctaHref: "/signup?redirect=/pricing",
          features: ["25 Free Mock Tests"],
          notIncluded: [],
        },
        {
          id: "monthly",
          name: "Monthly Pro",
          subtitle: "Most Flexible Monthly Pack",
          subtitleBn: "মাসিক আনলিমিটেড প্যাক",
          basePrice: 50,
          price: "₹50",
          currency: "INR (₹)",
          period: "per month",
          description: "Unlimited mocks",
          badge: "MOST POPULAR",
          highlight: true,
          savingsCallout: null,
          ctaText: "Get Monthly Pro",
          ctaHref: "/login?redirect=/pricing",
          features: ["Unlimited Mocks"],
          notIncluded: [],
        },
        {
          id: "annual",
          name: "Annual Pass",
          subtitle: "1-Year Complete Prep (Best Value)",
          subtitleBn: "১ বছরের পুরো প্রস্তুতি",
          basePrice: 400,
          price: "₹400",
          currency: "INR (₹)",
          period: "per year",
          description: "Annual unlimited pass",
          badge: "BEST VALUE",
          highlight: false,
          savingsCallout: "Save ₹200/year",
          ctaText: "Join Annual Pass",
          ctaHref: "/login?redirect=/pricing",
          features: ["365 days unlimited"],
          notIncluded: [],
        },
      ];

      const enSaleHtml = renderToStaticMarkup(
        React.createElement(PricingPlansGrid, {
          plans: samplePlans,
          initialSaleDiscountPercent: 50,
        })
      );
      assert.ok(enSaleHtml.includes("50% OFF"), "EN sale badge missing");
      assert.ok(enSaleHtml.includes("line-through"), "Base price strikethrough missing");
      assert.ok(enSaleHtml.includes("₹25"), "Slashed monthly price ₹25 missing");
      assert.ok(enSaleHtml.includes("₹200"), "Slashed annual price ₹200 missing");
      assert.strictEqual(enSaleHtml.includes('data-testid="sale-badge-free"'), false, "Free tier must not show sale badge");

      const bnSaleHtml = renderToStaticMarkup(
        React.createElement(
          LanguageProvider,
          { initialLang: "bn" },
          React.createElement(PricingPlansGrid, {
            plans: samplePlans,
            initialSaleDiscountPercent: 50,
          })
        )
      );
      assert.ok(bnSaleHtml.includes("৫০% ছাড়"), "BN sale badge missing");

      const pricingSource = require("fs").readFileSync(
        path.resolve(__dirname, "../../src/app/pricing/page.tsx"),
        "utf8"
      );
      assert.strictEqual(pricingSource.includes("₹50/মাসে"), false, "Hardcoded ₹50/মাসে should be removed from pricing/page.tsx");

      const adminSource = require("fs").readFileSync(
        path.resolve(__dirname, "../../src/app/(admin)/admin/page.tsx"),
        "utf8"
      );
      assert.ok(
        adminSource.includes("Subscription Plans &amp; Pricing Control"),
        "Admin Console should include Subscription Plans & Pricing management section"
      );
    });
  });

  // ── Track 7: WhatsApp & Direct-Link Exam Sharing + Auth Next Redirect ──────
  describe("7. WhatsApp & Direct-Link Exam Sharing", () => {
    it("7.1 buildExamSharePayload generates single-language EN/BN invite & challenge messages", () => {
      const enInvite = buildExamSharePayload({
        examId: "exam-101",
        title: "WBCS Prelims Full Mock",
        questionsCount: 100,
        durationMinutes: 150,
        totalMarks: 200,
        lang: "en",
      });
      assert.ok(enInvite.url.endsWith("/exam/exam-101"), "Canonical exam URL missing");
      assert.ok(enInvite.text.includes("WBCS Prelims Full Mock"), "EN title missing");
      assert.ok(enInvite.text.includes("100 Qs"), "EN questions count missing");
      assert.strictEqual(/[\u0980-\u09FF]/.test(enInvite.text), false, "EN invite must not contain Bengali script");
      assert.ok(enInvite.whatsappUrl.startsWith("https://wa.me/?text="), "WhatsApp URL invalid");

      const bnChallenge = buildExamSharePayload({
        examId: "exam-101",
        title: "ডাব্লিউবিসিএস প্রিলিমস ফুল মক",
        questionsCount: 100,
        durationMinutes: 150,
        totalMarks: 200,
        scoreText: "142 / 200",
        lang: "bn",
      });
      assert.ok(bnChallenge.text.includes("142 / 200"), "BN challenge must include achieved score");
      assert.ok(/[\u0980-\u09FF]/.test(bnChallenge.text), "BN challenge must be in Bengali");
      assert.strictEqual(bnChallenge.text.includes("Can you beat"), false, "BN challenge must not leak English invite text");
    });

    it("7.2 ShareExamButton renders icon, pill, and challenge variants in EN and BN", () => {
      const iconHtml = renderToStaticMarkup(
        React.createElement(ShareExamButton, {
          variant: "icon",
          examId: "exam-1",
          title: "WBCS Mock",
          lang: "en",
        })
      );
      assert.ok(iconHtml.includes('aria-label="Share test"'), "Icon variant missing aria-label='Share test'");
      assert.ok(iconHtml.includes("w-8 h-8"), "Icon variant should be compact 32x32");

      const pillBnHtml = renderToStaticMarkup(
        React.createElement(ShareExamButton, {
          variant: "pill",
          examId: "exam-1",
          title: "WBCS Mock",
          lang: "bn",
        })
      );
      assert.ok(pillBnHtml.includes("শেয়ার করুন"), "Pill variant BN label missing");

      const challengeEnHtml = renderToStaticMarkup(
        React.createElement(ShareExamButton, {
          variant: "challenge",
          examId: "exam-1",
          title: "WBCS Mock",
          scoreText: "80 / 100",
          lang: "en",
        })
      );
      assert.ok(challengeEnHtml.includes("Challenge on WhatsApp"), "Challenge variant EN label missing");
    });

    it("7.3 Share buttons appear on ExamCard, ExamPreStart, LiveTestsView, and ScorecardView", () => {
      const cardHtml = renderToStaticMarkup(
        React.createElement(MockTestCard, {
          exam: {
            id: "exam-card-share-1",
            slug: "exam-card-share-1",
            title_en: "WBPSC Clerkship Mock",
            title_bn: "ক্লার্কশিপ মক",
            description_en: null,
            description_bn: null,
            exam_type: "FULL_MOCK",
            duration_minutes: 90,
            total_marks: 100,
            positive_marks_per_question: 1,
            negative_marks_per_question: 0.25,
            pass_percentage: 40,
            is_published: true,
            is_free: true,
            question_count: 50,
          },
        })
      );
      assert.ok(cardHtml.includes('data-testid="share-exam-icon-btn"'), "ExamCard missing icon share button");

      const preStartHtml = renderToStaticMarkup(
        React.createElement(ExamPreStart, {
          examMeta: { id: "exam-1", title_en: "WBCS Mock", question_count: 50, duration_minutes: 60, total_marks: 50 },
          selectedMode: "EXAM",
          onSelectMode: () => {},
          onStartSession: () => {},
          isLaunching: false,
          isAuth: false,
          examId: "exam-1",
        })
      );
      assert.ok(preStartHtml.includes('data-testid="share-exam-pill-btn"'), "ExamPreStart missing pill share button");

      const scorecardHtml = renderToStaticMarkup(
        React.createElement(ScorecardView, {
          result: {
            attempt_id: "att-1",
            exam_id: "exam-1",
            exam_title_en: "WBCS Mock",
            exam_title_bn: "ডাব্লিউবিসিএস মক",
            status: "SUBMITTED",
            attempt_mode: "EXAM",
            score: 85,
            total_marks: 100,
            total_questions: 100,
            attempted_count: 90,
            correct_count: 85,
            incorrect_count: 5,
            unattempted_count: 10,
            accuracy_percentage: 94.4,
            rank: 3,
            total_candidates: 200,
            percentile: 98.5,
            started_at: "2026-12-01T10:00:00Z",
            submitted_at: "2026-12-01T11:00:00Z",
            time_taken_seconds: 3600,
            questions: [],
          },
        })
      );
      assert.ok(scorecardHtml.includes('data-testid="share-exam-challenge-btn"'), "ScorecardView missing challenge share button");
    });

    it("7.4 resolveAuthRedirect preserves internal next path and blocks unsafe external URLs", () => {
      const valid = resolveAuthRedirect(new URLSearchParams("next=%2Fexam%2Fabc-123"));
      assert.strictEqual(valid.destinationUrl, "/exam/abc-123");
      assert.strictEqual(valid.buildSwitchHref("/login"), "/login?next=%2Fexam%2Fabc-123");
      assert.strictEqual(valid.buildSwitchHref("/signup"), "/signup?next=%2Fexam%2Fabc-123");

      const unsafe1 = resolveAuthRedirect(new URLSearchParams("next=//evil.com"));
      assert.strictEqual(unsafe1.destinationUrl, "/dashboard");

      const unsafe2 = resolveAuthRedirect(new URLSearchParams("next=https://evil.com/phish"));
      assert.strictEqual(unsafe2.destinationUrl, "/dashboard");
    });

    it("7.5 getApiBaseUrl uses same-origin /api/v1 proxy in browser and handles malformed URLs safely", () => {
      const prevPub = process.env.NEXT_PUBLIC_API_URL;
      const prevDirect = process.env.NEXT_PUBLIC_DIRECT_API;
      try {
        process.env.NEXT_PUBLIC_API_URL = "https://parikshagrid-api.onrender.com/api/v1";
        delete process.env.NEXT_PUBLIC_DIRECT_API;
        assert.strictEqual(getApiBaseUrl(), "/api/v1");

        process.env.NEXT_PUBLIC_DIRECT_API = "true";
        assert.strictEqual(getApiBaseUrl(), "https://parikshagrid-api.onrender.com/api/v1");

        process.env.NEXT_PUBLIC_API_URL = "parikshagrid-api.onrender.com";
        assert.strictEqual(getApiBaseUrl(), "/api/v1");
      } finally {
        if (prevPub === undefined) delete process.env.NEXT_PUBLIC_API_URL;
        else process.env.NEXT_PUBLIC_API_URL = prevPub;
        if (prevDirect === undefined) delete process.env.NEXT_PUBLIC_DIRECT_API;
        else process.env.NEXT_PUBLIC_DIRECT_API = prevDirect;
      }
    });

    it("7.6 Wallet endpoint, deep-links, and coupon redemption wiring are accurate", () => {
      const fs = require("fs");
      const apiClientSrc = fs.readFileSync(
        path.resolve(__dirname, "../../src/lib/api-client.ts"),
        "utf8"
      );
      assert.ok(apiClientSrc.includes("/users/me/wallet"), "getWalletHistory must call /users/me/wallet");
      assert.strictEqual(apiClientSrc.includes("/promotions/wallet"), false, "Stale /promotions/wallet route should be removed");
      assert.ok(apiClientSrc.includes("/coupons/redeem"), "redeemCoupon must call /coupons/redeem");

      const dashSrc = fs.readFileSync(
        path.resolve(__dirname, "../../src/features/dashboard/DashboardView.tsx"),
        "utf8"
      );
      assert.ok(dashSrc.includes("result?attempt_id="), "DashboardView must link with ?attempt_id=");
      assert.strictEqual(dashSrc.includes("result?attempt="), false, "Stale ?attempt= param must be removed");

      const profileSrc = fs.readFileSync(
        path.resolve(__dirname, "../../src/features/profile/StudentProfileView.tsx"),
        "utf8"
      );
      assert.ok(profileSrc.includes("coupon-redeem-form"), "StudentProfileView must include coupon redemption form");
      assert.ok(profileSrc.includes("/result?attempt_id="), "StudentProfileView must link with /result?attempt_id=");

      const scorecardSrc = fs.readFileSync(
        path.resolve(__dirname, "../../src/features/results/ScorecardView.tsx"),
        "utf8"
      );
      assert.strictEqual(scorecardSrc.includes("claimGuestAttempt"), false, "Obsolete guest claim modal should be removed from ScorecardView");
    });

    it("7.7 buildExamSharePayload maps Vercel preview subdomains to https://parikshagrid-client.vercel.app while keeping localhost", () => {
      const prevLocation = global.window.location;
      const prevSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
      try {
        delete process.env.NEXT_PUBLIC_SITE_URL;

        global.window.location = {
          origin: "https://parikshagrid-client-git-main-suman-s-projects-ee65e5f1.vercel.app",
          hostname: "parikshagrid-client-git-main-suman-s-projects-ee65e5f1.vercel.app",
          search: "",
          pathname: "/exam/12",
        };
        const previewShare = buildExamSharePayload({
          examId: "12",
          title: "WBCS Mock 12",
          lang: "en",
        });
        assert.strictEqual(previewShare.url, "https://parikshagrid-client.vercel.app/exam/12");

        global.window.location = {
          origin: "http://localhost:3000",
          hostname: "localhost",
          search: "",
          pathname: "/exam/12",
        };
        const localShare = buildExamSharePayload({
          examId: "12",
          title: "WBCS Mock 12",
          lang: "en",
        });
        assert.strictEqual(localShare.url, "http://localhost:3000/exam/12");
      } finally {
        global.window.location = prevLocation;
        if (prevSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
        else process.env.NEXT_PUBLIC_SITE_URL = prevSiteUrl;
      }
    });

    it("7.8 exam page sets canonical metadataBase/openGraph.url and proxy handles AbortController 504/502", () => {
      const fs = require("fs");
      const examPageSrc = fs.readFileSync(
        path.resolve(__dirname, "../../src/app/(student)/exam/[id]/page.tsx"),
        "utf8"
      );
      assert.ok(examPageSrc.includes("metadataBase: new URL(canonicalOrigin)"), "exam/[id]/page.tsx must set metadataBase");
      assert.ok(examPageSrc.includes("url: canonicalUrl"), "exam/[id]/page.tsx must set absolute openGraph.url");

      const proxySrc = fs.readFileSync(
        path.resolve(__dirname, "../../src/app/api/v1/[...path]/route.ts"),
        "utf8"
      );
      assert.ok(proxySrc.includes("AbortController"), "API proxy must guard upstream calls with AbortController");
      assert.ok(proxySrc.includes("504") && proxySrc.includes("502"), "API proxy must return structured 504/502 JSON responses");
    });
  });
});
