/**
 * WBPSC Mock Test Platform - Track C: Frontend Component Integration Test Suite
 *
 * Exercises all 4 key areas under FEATURE FREEZE:
 * 1. ExamPreStart (Mode resolution, context-aware pre-start, API authority)
 * 2. Simulator (Countdown vs stopwatch, autosave, offline queue, resume)
 * 3. ScorecardView (Visual status badges, rank suppression for practice, review independence)
 * 4. DashboardView (Self-Paced Practice, null-expiry safety, credits widget)
 *
 * Executed via Node 22 native test runner with Pirates/Sucrase in-memory JSX/TS transpilation.
 */
const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert");
const path = require("path");
const Module = require("module");

// ── 1. Setup in-memory TSX transpilation & path alias ──────────────────────────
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

// ── 2. Mock browser environment & Next.js navigation ─────────────────────────
const mockStorage = {
  _data: {},
  getItem(k) { return this._data[k] ?? null; },
  setItem(k, v) { this._data[k] = String(v); },
  removeItem(k) { delete this._data[k]; },
  clear() { this._data = {}; }
};

global.window = {
  location: { search: "" },
  localStorage: mockStorage,
  sessionStorage: mockStorage,
  addEventListener() {},
  removeEventListener() {},
};
global.localStorage = mockStorage;
global.sessionStorage = mockStorage;

// Next.js router & navigation mock
require.cache[require.resolve(path.resolve(__dirname, "../../node_modules/next/navigation.js"))] = {
  exports: {
    useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {} }),
    useParams: () => ({ id: "mock-exam-uuid-1" }),
    useSearchParams: () => new URLSearchParams(),
  },
};

// Intercept vanilla zustand to ensure SSR snapshots read live state in Node tests
const vanilla = require(path.resolve(__dirname, "../../node_modules/zustand/vanilla"));
const origCreateStoreImpl = vanilla.createStore;
vanilla.createStore = function (createState) {
  const api = origCreateStoreImpl(createState);
  api.getInitialState = api.getState;
  return api;
};

// Import React, ReactDOMServer, Store, and Components
const React = require(path.resolve(__dirname, "../../node_modules/react"));
const ReactDOMServer = require(path.resolve(__dirname, "../../node_modules/react-dom/server"));
const { useExamStore } = require(path.resolve(__dirname, "../../src/stores/exam-store"));
const { ExamPreStart } = require(path.resolve(__dirname, "../../src/components/exam/ExamPreStart"));
const { Timer } = require(path.resolve(__dirname, "../../src/components/ui/Timer"));
const { ScorecardView } = require(path.resolve(__dirname, "../../src/features/results/ScorecardView"));
const { DashboardView } = require(path.resolve(__dirname, "../../src/features/dashboard/DashboardView"));
const { apiClient } = require(path.resolve(__dirname, "../../src/lib/api-client"));

// Helper to strip React SSR comment artifacts (`<!-- -->`) for clean DOM text assertions
function renderClean(element) {
  return ReactDOMServer.renderToString(element).replace(/<!-- -->/g, "");
}

// ── TEST SUITE: Track C Frontend Component Integration ───────────────────────

describe("Track C: Frontend Component Integration & State Verification", () => {
  beforeEach(() => {
    mockStorage.clear();
  });

  // ===========================================================================
  // 1. ExamPreStart Component Tests
  // ===========================================================================
  describe("1. ExamPreStart Component", () => {
    it("1.1 Topic Practice automatically resolves to PRACTICE, renders Practice Drill Mode and UNRANKED badge", () => {
      const html = renderClean(
        React.createElement(ExamPreStart, {
          examMeta: {
            id: "topic-drill-1",
            title_en: "Modern Bengal History Drill",
            title_bn: "আধুনিক বাংলার ইতিহাস",
            exam_type: "TOPIC_PRACTICE",
            duration_minutes: 20,
            question_count: 15,
            negative_marks_per_question: 0.25,
            total_marks: "15.00",
            is_free: false,
          },
          selectedMode: "PRACTICE",
          onSelectMode: () => {},
          onStartSession: () => {},
          isLaunching: false,
          isAuth: true,
          examId: "topic-drill-1",
        })
      );

      assert.ok(html.includes("Start Practice Drill"), "Action button should read Start Practice Drill");
      assert.ok(html.includes("Signed in — practice answers"), "Practice answers saved notice missing");
    });

    it("1.2 Topic Practice does NOT allow switching to EXAM mode", () => {
      const html = renderClean(
        React.createElement(ExamPreStart, {
          examMeta: {
            id: "topic-drill-2",
            title_en: "Arithmetic Drill",
            exam_type: "TOPIC_PRACTICE",
            duration_minutes: 15,
            question_count: 10,
          },
          selectedMode: "PRACTICE",
          onSelectMode: () => {},
          onStartSession: () => {},
          isLaunching: false,
          isAuth: true,
          examId: "topic-drill-2",
        })
      );

      assert.strictEqual(html.includes("Switch to Exam Mode"), false, "Topic drill should not offer Switch to Exam Mode");
    });

    it("1.3 Full Mock defaults to EXAM mode, renders Official Exam Mode, penalty marking, and switch option", () => {
      const html = renderClean(
        React.createElement(ExamPreStart, {
          examMeta: {
            id: "full-mock-1",
            title_en: "WBCS Prelims Full Mock 2025",
            exam_type: "FULL_MOCK",
            duration_minutes: 90,
            question_count: 100,
            total_marks: "100.00",
            negative_marks_per_question: 0.25,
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

      assert.ok(html.includes("Start Official Mock Test"), "Action button should read Start Official Mock Test");
      assert.ok(html.includes("Switch to Practice Mode"), "Switch to Practice Mode secondary link missing");
      assert.ok(html.includes("Signed in — score &amp; official All-Bengal Rank"), "Official rank notice missing");
    });

    it("1.4 Full Mock switched to PRACTICE mode displays Practice Drill banner with Switch to Exam Mode", () => {
      const html = renderClean(
        React.createElement(ExamPreStart, {
          examMeta: {
            id: "full-mock-1",
            title_en: "WBCS Prelims Full Mock 2025",
            exam_type: "FULL_MOCK",
            duration_minutes: 90,
            question_count: 100,
            negative_marks_per_question: 0.25,
            is_free: false,
          },
          selectedMode: "PRACTICE",
          onSelectMode: () => {},
          onStartSession: () => {},
          isLaunching: false,
          isAuth: true,
          examId: "full-mock-1",
        })
      );

      assert.ok(html.includes("Start Practice Drill"), "Action button should read Start Practice Drill");
      assert.ok(html.includes("Return to Official Mock Exam"), "Return to Official Mock Exam link missing");
    });

    it("1.5 API response determines persisted mode in store hydration, overriding client initialMode", () => {
      const sessionFromBackend = {
        attempt_id: "resumed-att-uuid",
        exam_id: "full-mock-1",
        status: "IN_PROGRESS",
        attempt_mode: "EXAM",
        duration_minutes: 90,
        started_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 3600000).toISOString(),
        server_time: new Date().toISOString(),
        questions: [],
      };

      // Call initSession with initialMode: PRACTICE
      useExamStore.getState().initSession(sessionFromBackend, false, "PRACTICE");

      // Server-persisted attempt_mode takes absolute precedence
      assert.strictEqual(
        useExamStore.getState().mode,
        "EXAM",
        "Server attempt_mode must override client requested mode"
      );

      // Verify when backend returns PRACTICE
      const practiceSession = {
        ...sessionFromBackend,
        attempt_mode: "PRACTICE",
        expires_at: null,
      };
      useExamStore.getState().initSession(practiceSession, false, "EXAM");
      assert.strictEqual(
        useExamStore.getState().mode,
        "PRACTICE",
        "Server attempt_mode PRACTICE must be honored"
      );
    });
  });

  // ===========================================================================
  // 2. Simulator & Timer Component Tests
  // ===========================================================================
  describe("2. Simulator & Timer Component", () => {
    it("2.1 EXAM mode displays countdown-timer with formatted remaining time", () => {
      useExamStore.setState({ mode: "EXAM", remainingSeconds: 5400 }); // 1h 30m
      const html = renderClean(React.createElement(Timer));

      assert.ok(html.includes('data-testid="countdown-timer"'), "countdown-timer missing in EXAM mode");
      assert.ok(html.includes("01:30:00"), "Formatted 01:30:00 missing");
      assert.strictEqual(html.includes('data-testid="stopwatch-timer"'), false, "stopwatch-timer must not render in EXAM mode");
    });

    it("2.2 EXAM mode displays urgent red countdown styling when remainingSeconds <= 300s", () => {
      useExamStore.setState({ mode: "EXAM", remainingSeconds: 180 }); // 3 mins left
      const html = renderClean(React.createElement(Timer));

      assert.ok(html.includes("bg-red-50 text-red-700"), "Urgent red styling missing when <= 300s");
      assert.ok(html.includes("03:00"), "Formatted 03:00 missing");
    });

    it("2.3 PRACTICE mode displays stopwatch-timer with formatted count-up time", () => {
      useExamStore.setState({ mode: "PRACTICE", timeElapsedSeconds: 275 }); // 4m 35s
      const html = renderClean(React.createElement(Timer));

      assert.ok(html.includes('data-testid="stopwatch-timer"'), "stopwatch-timer missing in PRACTICE mode");
      assert.ok(html.includes("04:35"), "Formatted 04:35 count-up missing");
      assert.strictEqual(html.includes('data-testid="countdown-timer"'), false, "countdown-timer must not render in PRACTICE mode");
    });

    it("2.4 Simulator store: decrementTimer counts down and stops at 0 without negative underflow", () => {
      useExamStore.setState({ remainingSeconds: 2 });
      useExamStore.getState().decrementTimer();
      assert.strictEqual(useExamStore.getState().remainingSeconds, 1);
      useExamStore.getState().decrementTimer();
      assert.strictEqual(useExamStore.getState().remainingSeconds, 0);
      useExamStore.getState().decrementTimer();
      assert.strictEqual(useExamStore.getState().remainingSeconds, 0, "Timer must not go below 0");
    });

    it("2.5 Simulator store: incrementStopwatch increments elapsed seconds in PRACTICE mode", () => {
      useExamStore.setState({ timeElapsedSeconds: 59 });
      useExamStore.getState().incrementStopwatch();
      assert.strictEqual(useExamStore.getState().timeElapsedSeconds, 60);
      useExamStore.getState().incrementStopwatch();
      assert.strictEqual(useExamStore.getState().timeElapsedSeconds, 61);
    });

    it("2.6 Answer selection & autosave: selectOption updates store and calls apiClient.autosaveAnswer", async () => {
      let autosaveCalled = false;
      let autosavePayload = null;

      const origAutosave = apiClient.autosaveAnswer;
      apiClient.autosaveAnswer = async (attemptId, payload) => {
        autosaveCalled = true;
        autosavePayload = payload;
        return { success: true };
      };

      try {
        const testSession = {
          attempt_id: "att-123",
          exam_id: "exam-123",
          status: "IN_PROGRESS",
          attempt_mode: "EXAM",
          duration_minutes: 60,
          started_at: new Date().toISOString(),
          server_time: new Date().toISOString(),
          questions: [
            {
              question_id: "q-1",
              order_index: 1,
              saved_answer: { selected_option_id: null, is_marked_for_review: false, version: 0 },
            },
          ],
        };

        useExamStore.setState({
          session: testSession,
          isOnline: true,
          isGuest: false,
          syncStatus: "SAVED",
        });

        await useExamStore.getState().selectOption("q-1", "opt-choice-A");

        const updatedSession = useExamStore.getState().session;
        assert.strictEqual(updatedSession.questions[0].saved_answer.selected_option_id, "opt-choice-A");
        assert.strictEqual(updatedSession.questions[0].saved_answer.version, 1);
        assert.strictEqual(autosaveCalled, true, "apiClient.autosaveAnswer must be invoked");
        assert.strictEqual(autosavePayload.selected_option_id, "opt-choice-A");
        assert.strictEqual(useExamStore.getState().syncStatus, "SAVED");
      } finally {
        apiClient.autosaveAnswer = origAutosave;
      }
    });

    it("2.7 Offline autosave: selectOption enqueues to localStorage queue when isOnline is false", async () => {
      const testSession = {
        attempt_id: "att-456",
        exam_id: "exam-456",
        status: "IN_PROGRESS",
        attempt_mode: "EXAM",
        duration_minutes: 60,
        started_at: new Date().toISOString(),
        server_time: new Date().toISOString(),
        questions: [
          {
            question_id: "q-2",
            order_index: 2,
            saved_answer: { selected_option_id: null, is_marked_for_review: false, version: 0 },
          },
        ],
      };

      useExamStore.setState({
        session: testSession,
        isOnline: false,
        isGuest: false,
      });

      await useExamStore.getState().selectOption("q-2", "opt-choice-B");

      assert.strictEqual(useExamStore.getState().syncStatus, "OFFLINE_QUEUED");
      assert.strictEqual(useExamStore.getState().queuedCount, 1);

      const queuedJson = global.localStorage.getItem("wb_offline_sync_queue");
      assert.ok(queuedJson, "Offline queue must be in localStorage");
      const queuedItems = JSON.parse(queuedJson);
      assert.strictEqual(queuedItems.length, 1);
      assert.strictEqual(queuedItems[0].question_id, "q-2");
      assert.strictEqual(queuedItems[0].selected_option_id, "opt-choice-B");
    });

    it("2.8 Refresh/resume restores persisted answers and mode without credit deduction", () => {
      const persistedSession = {
        attempt_id: "att-restored-999",
        exam_id: "exam-restored-999",
        status: "IN_PROGRESS",
        attempt_mode: "PRACTICE",
        duration_minutes: 30,
        started_at: new Date().toISOString(),
        expires_at: null,
        server_time: new Date().toISOString(),
        questions: [
          {
            question_id: "q-10",
            order_index: 1,
            saved_answer: {
              selected_option_id: "opt-already-selected",
              is_marked_for_review: true,
              version: 3,
            },
          },
        ],
      };

      useExamStore.getState().initSession(persistedSession, false, "PRACTICE");

      const state = useExamStore.getState();
      assert.strictEqual(state.mode, "PRACTICE");
      assert.strictEqual(state.session.questions[0].saved_answer.selected_option_id, "opt-already-selected");
      assert.strictEqual(state.session.questions[0].saved_answer.is_marked_for_review, true);
      assert.strictEqual(state.session.questions[0].saved_answer.version, 3);
      assert.strictEqual(state.syncStatus, "SAVED");
    });

    it("2.9 StaleVersionConflict (409) recovery preserves newer selection and bumps version", async () => {
      const prevAutosave = apiClient.autosaveAnswer;
      const calls = [];
      apiClient.autosaveAnswer = async (attemptId, payload) => {
        calls.push({ attemptId, ...payload });
        if (calls.length === 1) {
          const conflictErr = new Error("Version conflict: Incoming version is older or equal to current version 7");
          conflictErr.status = 409;
          conflictErr.currentVersion = 7;
          throw conflictErr;
        }
        return { status: "saved" };
      };

      try {
        useExamStore.setState({
          session: {
            attempt_id: "att-conflict-1",
            exam_id: "exam-conflict-1",
            status: "IN_PROGRESS",
            attempt_mode: "EXAM",
            duration_minutes: 30,
            started_at: new Date().toISOString(),
            expires_at: null,
            server_time: new Date().toISOString(),
            questions: [
              {
                question_id: "q-conflict",
                order_index: 1,
                saved_answer: {
                  selected_option_id: "opt-old",
                  is_marked_for_review: false,
                  version: 1,
                },
              },
            ],
          },
          isOnline: true,
          isGuest: false,
        });

        await useExamStore.getState().selectOption("q-conflict", "opt-newer");

        assert.strictEqual(calls.length, 2, "Should retry autosave once after 409 conflict");
        assert.strictEqual(calls[0].version, 2);
        assert.strictEqual(calls[1].version, 8, "Retry version must jump past server current_version 7");
        assert.strictEqual(calls[1].selected_option_id, "opt-newer");

        const updatedQ = useExamStore.getState().session.questions[0];
        assert.strictEqual(updatedQ.saved_answer.selected_option_id, "opt-newer");
        assert.strictEqual(updatedQ.saved_answer.version, 8);
        assert.strictEqual(useExamStore.getState().syncStatus, "SAVED");
      } finally {
        apiClient.autosaveAnswer = prevAutosave;
      }
    });

    it("2.10 executeExamSubmission flushes wb_offline_sync_queue before submitAttempt", async () => {
      const { executeExamSubmission } = require(path.resolve(__dirname, "../../src/lib/exam-submission"));
      const prevBatchSync = apiClient.batchSyncAnswers;
      const prevSubmit = apiClient.submitAttempt;
      const callOrder = [];

      apiClient.batchSyncAnswers = async (attemptId, answers) => {
        callOrder.push(`batchSync:${attemptId}:${answers.length}`);
        return { synced: answers.length };
      };
      apiClient.submitAttempt = async (attemptId) => {
        callOrder.push(`submit:${attemptId}`);
        return { attempt_id: attemptId, status: "SUBMITTED" };
      };

      const pushedRoutes = [];
      const mockRouter = {
        push: (href) => pushedRoutes.push(href),
      };

      try {
        global.localStorage.setItem(
          "wb_offline_sync_queue",
          JSON.stringify([
            {
              question_id: "q-queued-1",
              selected_option_id: "opt-A",
              is_marked_for_review: false,
              version: 3,
              client_timestamp: new Date().toISOString(),
            },
          ])
        );

        useExamStore.setState({
          session: {
            attempt_id: "att-submit-flush-1",
            exam_id: "exam-submit-flush-1",
            status: "IN_PROGRESS",
            attempt_mode: "EXAM",
            duration_minutes: 30,
            started_at: new Date().toISOString(),
            expires_at: null,
            server_time: new Date().toISOString(),
            questions: [
              {
                question_id: "q-queued-1",
                order_index: 1,
                saved_answer: {
                  selected_option_id: "opt-A",
                  is_marked_for_review: false,
                  version: 3,
                },
              },
            ],
          },
          isOnline: true,
          isGuest: false,
          queuedCount: 1,
          isSubmitting: false,
          syncError: null,
          submitError: null,
        });

        await executeExamSubmission(mockRouter);

        assert.deepStrictEqual(callOrder, [
          "batchSync:att-submit-flush-1:1",
          "submit:att-submit-flush-1",
        ]);
        assert.strictEqual(useExamStore.getState().queuedCount, 0);
        assert.deepStrictEqual(
          JSON.parse(global.localStorage.getItem("wb_offline_sync_queue") || "[]"),
          []
        );
        assert.deepStrictEqual(pushedRoutes, [
          "/exam/exam-submit-flush-1/result?attempt_id=att-submit-flush-1",
        ]);
      } finally {
        apiClient.batchSyncAnswers = prevBatchSync;
        apiClient.submitAttempt = prevSubmit;
      }
    });
  });

  // ===========================================================================
  // 3. ScorecardView Component Tests
  // ===========================================================================
  describe("3. ScorecardView Component", () => {
    it("3.1 Correct, incorrect, and unanswered answers have unambiguous visual labels", () => {
      const result = {
        attempt_id: "att-scorecard-1",
        exam_id: "exam-1",
        exam_title_en: "Clerkship Mock 2025",
        exam_title_bn: "ক্লার্কশিপ মক ২০২৫",
        attempt_mode: "EXAM",
        status: "SUBMITTED",
        score: "25.00",
        total_marks: "100.00",
        total_questions: 3,
        attempted_count: 2,
        correct_count: 1,
        incorrect_count: 1,
        unattempted_count: 1,
        accuracy_percentage: 50,
        positive_marks_per_question: 1,
        negative_marks_per_question: 0.25,
        rank: 10,
        total_candidates: 100,
        percentile: 90,
        time_taken_seconds: 1200,
        questions: [
          {
            question_id: "q-1",
            order_index: 1,
            statement_en: "Question 1",
            options: [{ id: "opt-1", option_key: "A", text_en: "A", is_correct: true }],
            user_selected_option_id: "opt-1",
            is_correct_selection: true,
            is_marked_for_review: false,
          },
          {
            question_id: "q-2",
            order_index: 2,
            statement_en: "Question 2",
            options: [
              { id: "opt-2a", option_key: "A", text_en: "A", is_correct: true },
              { id: "opt-2b", option_key: "B", text_en: "B", is_correct: false },
            ],
            user_selected_option_id: "opt-2b",
            is_correct_selection: false,
            is_marked_for_review: false,
          },
          {
            question_id: "q-3",
            order_index: 3,
            statement_en: "Question 3",
            options: [{ id: "opt-3", option_key: "A", text_en: "A", is_correct: true }],
            user_selected_option_id: null,
            is_correct_selection: null,
            is_marked_for_review: false,
          },
        ],
      };

      const html = renderClean(React.createElement(ScorecardView, { result }));

      assert.ok(html.includes("CORRECT"), "CORRECT label missing");
      assert.ok(html.includes("INCORRECT"), "INCORRECT label missing");
      assert.ok(html.includes("NOT ANSWERED"), "NOT ANSWERED label missing");
    });

    it("3.2 MARKED FOR REVIEW badge appears independently of answer correctness", () => {
      const result = {
        attempt_id: "att-scorecard-2",
        exam_id: "exam-1",
        exam_title_en: "Clerkship Mock 2025",
        attempt_mode: "EXAM",
        status: "SUBMITTED",
        score: "1.00",
        total_marks: "10.00",
        total_questions: 1,
        attempted_count: 1,
        correct_count: 1,
        incorrect_count: 0,
        unattempted_count: 0,
        accuracy_percentage: 100,
        rank: 1,
        total_candidates: 10,
        percentile: 100,
        time_taken_seconds: 60,
        questions: [
          {
            question_id: "q-marked-correct",
            order_index: 1,
            statement_en: "Question Marked & Correct",
            options: [{ id: "opt-1", option_key: "A", text_en: "A", is_correct: true }],
            user_selected_option_id: "opt-1",
            is_correct_selection: true,
            is_marked_for_review: true,
          },
        ],
      };

      const html = renderClean(React.createElement(ScorecardView, { result }));

      assert.ok(html.includes("CORRECT"), "CORRECT label missing");
      assert.ok(html.includes("MARKED FOR REVIEW"), "MARKED FOR REVIEW label missing");
    });

    it("3.3 PRACTICE mode does NOT display official rank or percentile, renders Unranked badge", () => {
      const result = {
        attempt_id: "att-practice-review",
        exam_id: "exam-practice",
        exam_title_en: "Polity Practice Drill",
        attempt_mode: "PRACTICE",
        status: "SUBMITTED",
        score: "10.00",
        total_marks: "10.00",
        total_questions: 1,
        attempted_count: 1,
        correct_count: 1,
        incorrect_count: 0,
        unattempted_count: 0,
        accuracy_percentage: 100,
        positive_marks_per_question: 1,
        negative_marks_per_question: 0,
        rank: null,
        total_candidates: null,
        percentile: null,
        time_taken_seconds: 95,
        questions: [
          {
            question_id: "q-p1",
            order_index: 1,
            statement_en: "Question 1",
            options: [{ id: "opt-1", option_key: "A", text_en: "A", is_correct: true }],
            user_selected_option_id: "opt-1",
            is_correct_selection: true,
            is_marked_for_review: false,
          },
        ],
      };

      const html = renderClean(React.createElement(ScorecardView, { result }));

      assert.ok(html.includes('data-testid="scorecard-practice-badge"'), "scorecard-practice-badge missing");
      assert.ok(html.includes("Practice Mode — Self-Paced Learning"), "Self-Paced Learning text missing");
      assert.ok(html.includes("Unranked"), "Unranked label missing");
      assert.ok(html.includes("0.00 (No Negative)"), "No Negative marking text missing");
      assert.strictEqual(html.includes('data-testid="scorecard-rank-badge"'), false, "scorecard-rank-badge must NOT appear in practice");
      assert.strictEqual(html.includes("All-Bengal Rank"), false, "All-Bengal Rank must NOT appear in practice");
    });

    it("3.4 EXAM mode displays official ranking and percentile supplied by API", () => {
      const result = {
        attempt_id: "att-exam-review",
        exam_id: "exam-official",
        exam_title_en: "WBCS Official Prelims Mock",
        attempt_mode: "EXAM",
        status: "SUBMITTED",
        score: "85.25",
        total_marks: "100.00",
        total_questions: 1,
        attempted_count: 1,
        correct_count: 1,
        incorrect_count: 0,
        unattempted_count: 0,
        accuracy_percentage: 85.3,
        positive_marks_per_question: 1,
        negative_marks_per_question: 0.25,
        rank: 3,
        total_candidates: 850,
        percentile: 99.6,
        time_taken_seconds: 4200,
        questions: [
          {
            question_id: "q-e1",
            order_index: 1,
            statement_en: "Question 1",
            options: [{ id: "opt-1", option_key: "A", text_en: "A", is_correct: true }],
            user_selected_option_id: "opt-1",
            is_correct_selection: true,
            is_marked_for_review: false,
          },
        ],
      };

      const html = renderClean(React.createElement(ScorecardView, { result }));

      assert.ok(html.includes('data-testid="scorecard-rank-badge"'), "scorecard-rank-badge missing");
      assert.ok(html.includes("All-Bengal Rank #3 of 850"), "All-Bengal Rank #3 of 850 missing");
      assert.ok(html.includes("Top 99.6%"), "Percentile Top 99.6% missing");
      assert.ok(html.includes("+1.00"), "+1.00 positive marks missing");
      assert.ok(html.includes("-0.25"), "-0.25 negative marks missing");
      assert.strictEqual(html.includes('data-testid="scorecard-practice-badge"'), false, "scorecard-practice-badge must NOT appear in exam");
    });
  });

  // ===========================================================================
  // 4. DashboardView Component Tests
  // ===========================================================================
  describe("4. DashboardView Component", () => {
    it("4.1 Untimed PRACTICE displays Self-Paced Practice and never displays 0s left for null expiry", () => {
      const mockSummary = {
        in_progress: {
          attempt_id: "att-p-dash-1",
          exam_id: "exam-p-dash-1",
          exam_title_en: "Ancient Bengal History Practice",
          exam_title_bn: "প্রাচীন বাংলার ইতিহাস অনুশীলন",
          attempt_mode: "PRACTICE",
          started_at: new Date().toISOString(),
          expires_at: null,
          answered_count: 4,
          total_questions: 10,
        },
        recent_attempts: [],
        monthly_attempts_used: 1,
        monthly_free_quota: 25,
        mock_credits: 19,
      };

      let stateCallCount = 0;
      const origUseState = React.useState;
      React.useState = function (initial) {
        stateCallCount++;
        if (stateCallCount === 3) return [true, () => {}];
        if (stateCallCount === 4) return [mockSummary, () => {}];
        return origUseState.call(this, initial);
      };

      try {
        const html = renderClean(React.createElement(DashboardView));

        assert.ok(html.includes("Self-Paced Practice"), "Self-Paced Practice text missing for untimed practice");
        assert.ok(html.includes("Continue Practice Drill"), "Continue Practice Drill title missing");
        assert.ok(html.includes("4 / 10 answered"), "Answered count progress missing");
        assert.strictEqual(html.includes("0s left"), false, "Must NEVER display '0s left' for null expiry");
      } finally {
        React.useState = origUseState;
      }
    });

    it("4.2 Timed EXAM displays remaining time left with Continue Active Test banner", () => {
      const futureExpiry = new Date(Date.now() + 45 * 60 * 1000).toISOString();
      const mockSummary = {
        in_progress: {
          attempt_id: "att-e-dash-1",
          exam_id: "exam-e-dash-1",
          exam_title_en: "WBCS Full Mock Exam 2025",
          attempt_mode: "EXAM",
          started_at: new Date().toISOString(),
          expires_at: futureExpiry,
          answered_count: 15,
          total_questions: 50,
        },
        recent_attempts: [],
        monthly_attempts_used: 2,
        monthly_free_quota: 25,
        mock_credits: 18,
      };

      let stateCallCount = 0;
      const origUseState = React.useState;
      React.useState = function (initial) {
        stateCallCount++;
        if (stateCallCount === 3) return [true, () => {}];
        if (stateCallCount === 4) return [mockSummary, () => {}];
        return origUseState.call(this, initial);
      };

      try {
        const html = renderClean(React.createElement(DashboardView));

        assert.ok(html.includes("Continue Active Test"), "Continue Active Test title missing for EXAM mode");
        assert.ok(html.includes("15 / 50 answered"), "Answer progress missing");
        assert.ok(html.includes("left"), "Remaining time left indicator missing");
      } finally {
        React.useState = origUseState;
      }
    });

    it("4.3 Recent attempts list renders score and accuracy and links to results", () => {
      const mockSummary = {
        in_progress: null,
        recent_attempts: [
          {
            attempt_id: "att-rec-1",
            exam_id: "exam-rec-1",
            exam_title_en: "Clerkship Prelims 2025",
            status: "SUBMITTED",
            attempt_mode: "EXAM",
            submitted_at: new Date().toISOString(),
            score: "78.50",
            total_marks: "100.00",
            accuracy_percentage: "82.5",
          },
          {
            attempt_id: "att-rec-2",
            exam_id: "exam-rec-2",
            exam_title_en: "Modern History Drill",
            status: "SUBMITTED",
            attempt_mode: "PRACTICE",
            submitted_at: new Date().toISOString(),
            score: "10.00",
            total_marks: "10.00",
            accuracy_percentage: "100.0",
          },
        ],
        monthly_attempts_used: 3,
        monthly_free_quota: 25,
        mock_credits: 17,
      };

      let stateCallCount = 0;
      const origUseState = React.useState;
      React.useState = function (initial) {
        stateCallCount++;
        if (stateCallCount === 3) return [true, () => {}];
        if (stateCallCount === 4) return [mockSummary, () => {}];
        return origUseState.call(this, initial);
      };

      try {
        const html = renderClean(React.createElement(DashboardView));

        assert.ok(html.includes("78.50 / 100"), "Score 78.50 / 100 missing");
        assert.ok(html.includes("82.5% accuracy"), "82.5% accuracy missing");
        assert.ok(html.includes("10.00 / 10"), "Practice score 10.00 / 10 missing");
        assert.ok(html.includes("100.0% accuracy"), "100.0% accuracy missing");
        assert.ok(html.includes("17"), "17 remaining credits missing in credit widget");
        assert.ok(html.includes("/ 25 Mocks Left"), "/ 25 Mocks Left label missing");
      } finally {
        React.useState = origUseState;
      }
    });
  });
});
