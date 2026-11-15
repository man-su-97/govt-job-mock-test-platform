import { create } from "zustand";
import { apiClient } from "@/lib/api-client";
import { AttemptSession, ExamQuestionAttempt } from "@/types";

export interface PendingAutosaveItem {
  question_id: string;
  selected_option_id: string | null;
  is_marked_for_review: boolean;
  version: number;
  time_spent_seconds: number;
  client_timestamp: string;
}

export type SimulatorMode = "EXAM" | "PRACTICE";
export type SyncStatus = "SAVED" | "SAVING" | "OFFLINE_QUEUED" | "SYNCING";

interface ExamStoreState {
  session: AttemptSession | null;
  currentIndex: number;
  remainingSeconds: number;
  timeElapsedSeconds: number;
  mode: SimulatorMode;
  language: "en" | "bn";
  isOnline: boolean;
  syncStatus: SyncStatus;
  queuedCount: number;
  isPaletteOpen: boolean;
  isSubmitModalOpen: boolean;
  isCancelModalOpen: boolean;
  isSaving: boolean;
  saveError: string | null;
  isGuest: boolean;
  practiceRevealedMap: Record<string, boolean>;
  visitedQuestionIds: string[];

  // Actions
  initSession: (session: AttemptSession, isGuest?: boolean, initialMode?: SimulatorMode) => void;
  setCurrentIndex: (index: number) => void;
  setMode: (mode: SimulatorMode) => void;
  setLanguage: (lang: "en" | "bn") => void;
  selectOption: (questionId: string, optionId: string) => Promise<void>;
  clearOption: (questionId: string) => Promise<void>;
  toggleMarkForReview: (questionId: string) => Promise<void>;
  revealPracticeSolution: (questionId: string) => void;
  setPaletteOpen: (open: boolean) => void;
  setSubmitModalOpen: (open: boolean) => void;
  setCancelModalOpen: (open: boolean) => void;
  resetSession: () => void;
  setOnlineStatus: (status: boolean) => void;
  decrementTimer: () => void;
  incrementStopwatch: () => void;
  flushOfflineQueue: () => Promise<void>;
  getGuestAttemptPayload: () => {
    exam_id: string;
    time_taken_seconds: number;
    answers: { question_id: string; selected_option_id: string | null }[];
  };
}

const OFFLINE_QUEUE_KEY = "wb_offline_sync_queue";

function getQueuedItems(): PendingAutosaveItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveQueuedItems(items: PendingAutosaveItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
  } catch {}
}

export const useExamStore = create<ExamStoreState>((set, get) => ({
  session: null,
  currentIndex: 0,
  remainingSeconds: 0,
  timeElapsedSeconds: 0,
  mode: "EXAM",
  language: "bn", // Default to Bengali for state exam platform
  isOnline: true,
  syncStatus: "SAVED",
  queuedCount: 0,
  isPaletteOpen: false,
  isSubmitModalOpen: false,
  isCancelModalOpen: false,
  isSaving: false,
  saveError: null,
  isGuest: false,
  practiceRevealedMap: {},
  visitedQuestionIds: [],

  initSession: (session: AttemptSession, isGuest: boolean = false, initialMode?: SimulatorMode) => {
    const expiresAt = new Date(session.expires_at).getTime();
    const serverTime = new Date(session.server_time).getTime();
    const diffSeconds = Math.max(0, Math.floor((expiresAt - serverTime) / 1000));

    const initialVisited: string[] = [];
    if (session.questions.length > 0) {
      initialVisited.push(session.questions[0].question_id);
    }

    // Explicit mode selection takes precedence; fallback based on duration
    const isTopicDrill = session.duration_minutes <= 30;
    const resolvedMode = initialMode || (isTopicDrill ? "PRACTICE" : "EXAM");

    set({
      session,
      currentIndex: 0,
      remainingSeconds: diffSeconds,
      timeElapsedSeconds: 0,
      mode: resolvedMode,
      isGuest,
      saveError: null,
      syncStatus: "SAVED",
      queuedCount: getQueuedItems().length,
      practiceRevealedMap: {},
      visitedQuestionIds: initialVisited,
    });
  },

  setMode: (mode: SimulatorMode) => {
    set({ mode });
  },

  setLanguage: (lang: "en" | "bn") => {
    set({ language: lang });
  },

  setCurrentIndex: (index: number) => {
    const { session, visitedQuestionIds } = get();
    if (!session) return;
    if (index >= 0 && index < session.questions.length) {
      const targetQ = session.questions[index];
      const nextVisited = visitedQuestionIds.includes(targetQ.question_id)
        ? visitedQuestionIds
        : [...visitedQuestionIds, targetQ.question_id];

      set({ currentIndex: index, visitedQuestionIds: nextVisited });
    }
  },

  revealPracticeSolution: (questionId: string) => {
    set((state) => ({
      practiceRevealedMap: {
        ...state.practiceRevealedMap,
        [questionId]: true,
      },
    }));
  },

  selectOption: async (questionId: string, optionId: string) => {
    const { session, isOnline, isGuest } = get();
    if (!session) return;

    // Optimistically update local session
    const updatedQuestions = session.questions.map((q) => {
      if (q.question_id === questionId) {
        return {
          ...q,
          saved_answer: {
            ...q.saved_answer,
            selected_option_id: optionId,
            version: q.saved_answer.version + 1,
          },
        };
      }
      return q;
    });

    const targetQuestion = updatedQuestions.find((q) => q.question_id === questionId);
    if (!targetQuestion) return;

    set({
      session: { ...session, questions: updatedQuestions },
      isSaving: true,
      syncStatus: "SAVING",
      saveError: null,
    });

    const payloadItem: PendingAutosaveItem = {
      question_id: questionId,
      selected_option_id: optionId,
      is_marked_for_review: targetQuestion.saved_answer.is_marked_for_review,
      version: targetQuestion.saved_answer.version,
      time_spent_seconds: 5,
      client_timestamp: new Date().toISOString(),
    };

    if (!isOnline) {
      // Offline: Enqueue immediately to localStorage
      const currentQueue = getQueuedItems().filter((item) => item.question_id !== questionId);
      currentQueue.push(payloadItem);
      saveQueuedItems(currentQueue);

      set({
        isSaving: false,
        syncStatus: "OFFLINE_QUEUED",
        queuedCount: currentQueue.length,
        saveError: "Offline: Saving answers locally",
      });
      return;
    }

    // If guest attempt and online, we store in session only (no backend sync yet)
    if (isGuest) {
      set({ isSaving: false, syncStatus: "SAVED" });
      return;
    }

    try {
      await apiClient.autosaveAnswer(session.attempt_id, {
        question_id: questionId,
        selected_option_id: optionId,
        is_marked_for_review: targetQuestion.saved_answer.is_marked_for_review,
        version: targetQuestion.saved_answer.version,
        time_spent_seconds: 5,
      });
      set({ isSaving: false, syncStatus: "SAVED" });
    } catch (err: any) {
      // Enqueue to offline sync queue on network error
      const currentQueue = getQueuedItems().filter((item) => item.question_id !== questionId);
      currentQueue.push(payloadItem);
      saveQueuedItems(currentQueue);

      set({
        isSaving: false,
        syncStatus: "OFFLINE_QUEUED",
        queuedCount: currentQueue.length,
        saveError: "Offline: Saving answers locally",
      });
    }
  },

  clearOption: async (questionId: string) => {
    const { session, isOnline, isGuest } = get();
    if (!session) return;

    const updatedQuestions = session.questions.map((q) => {
      if (q.question_id === questionId) {
        return {
          ...q,
          saved_answer: {
            ...q.saved_answer,
            selected_option_id: null,
            version: q.saved_answer.version + 1,
          },
        };
      }
      return q;
    });

    const targetQuestion = updatedQuestions.find((q) => q.question_id === questionId);
    if (!targetQuestion) return;

    set({
      session: { ...session, questions: updatedQuestions },
      isSaving: true,
      syncStatus: "SAVING",
    });

    if (isGuest) {
      set({ isSaving: false, syncStatus: "SAVED" });
      return;
    }

    const payloadItem: PendingAutosaveItem = {
      question_id: questionId,
      selected_option_id: null,
      is_marked_for_review: targetQuestion.saved_answer.is_marked_for_review,
      version: targetQuestion.saved_answer.version,
      time_spent_seconds: 2,
      client_timestamp: new Date().toISOString(),
    };

    if (isOnline) {
      try {
        await apiClient.autosaveAnswer(session.attempt_id, {
          question_id: questionId,
          selected_option_id: null,
          is_marked_for_review: targetQuestion.saved_answer.is_marked_for_review,
          version: targetQuestion.saved_answer.version,
          time_spent_seconds: 2,
        });
        set({ isSaving: false, syncStatus: "SAVED" });
      } catch (err: any) {
        const currentQueue = getQueuedItems().filter((item) => item.question_id !== questionId);
        currentQueue.push(payloadItem);
        saveQueuedItems(currentQueue);

        set({
          isSaving: false,
          syncStatus: "OFFLINE_QUEUED",
          queuedCount: currentQueue.length,
        });
      }
    } else {
      const currentQueue = getQueuedItems().filter((item) => item.question_id !== questionId);
      currentQueue.push(payloadItem);
      saveQueuedItems(currentQueue);

      set({
        isSaving: false,
        syncStatus: "OFFLINE_QUEUED",
        queuedCount: currentQueue.length,
      });
    }
  },

  toggleMarkForReview: async (questionId: string) => {
    const { session, isOnline, isGuest } = get();
    if (!session) return;

    const updatedQuestions = session.questions.map((q) => {
      if (q.question_id === questionId) {
        return {
          ...q,
          saved_answer: {
            ...q.saved_answer,
            is_marked_for_review: !q.saved_answer.is_marked_for_review,
            version: q.saved_answer.version + 1,
          },
        };
      }
      return q;
    });

    const targetQuestion = updatedQuestions.find((q) => q.question_id === questionId);
    if (!targetQuestion) return;

    set({ session: { ...session, questions: updatedQuestions } });

    if (isGuest) return;

    if (isOnline) {
      try {
        await apiClient.autosaveAnswer(session.attempt_id, {
          question_id: questionId,
          selected_option_id: targetQuestion.saved_answer.selected_option_id,
          is_marked_for_review: targetQuestion.saved_answer.is_marked_for_review,
          version: targetQuestion.saved_answer.version,
          time_spent_seconds: 1,
        });
      } catch {}
    }
  },

  flushOfflineQueue: async () => {
    const { session, isGuest } = get();
    if (!session) return;

    const queue = getQueuedItems();
    if (queue.length === 0) {
      set({ syncStatus: "SAVED", queuedCount: 0 });
      return;
    }

    set({ syncStatus: "SYNCING" });

    try {
      if (!isGuest) {
        await apiClient.batchSyncAnswers(session.attempt_id, queue);
      }
      saveQueuedItems([]);
      set({ syncStatus: "SAVED", queuedCount: 0, saveError: null });
    } catch (err: any) {
      set({
        syncStatus: "OFFLINE_QUEUED",
        queuedCount: queue.length,
        saveError: "Offline: Retry syncing when network improves",
      });
    }
  },

  setPaletteOpen: (open: boolean) => set({ isPaletteOpen: open }),
  setSubmitModalOpen: (open: boolean) => set({ isSubmitModalOpen: open }),
  setCancelModalOpen: (open: boolean) => set({ isCancelModalOpen: open }),
  resetSession: () =>
    set({
      session: null,
      currentIndex: 0,
      remainingSeconds: 0,
      timeElapsedSeconds: 0,
      isCancelModalOpen: false,
      isSubmitModalOpen: false,
      isPaletteOpen: false,
      practiceRevealedMap: {},
      visitedQuestionIds: [],
      saveError: null,
    }),
  setOnlineStatus: (status: boolean) => {
    set({ isOnline: status });
    if (status) {
      get().flushOfflineQueue();
    }
  },

  decrementTimer: () =>
    set((state) => ({
      remainingSeconds: Math.max(0, state.remainingSeconds - 1),
    })),

  incrementStopwatch: () =>
    set((state) => ({
      timeElapsedSeconds: state.timeElapsedSeconds + 1,
    })),

  getGuestAttemptPayload: () => {
    const { session, timeElapsedSeconds, remainingSeconds } = get();
    if (!session) {
      return { exam_id: "", time_taken_seconds: 0, answers: [] };
    }
    const durationTotalSeconds = session.duration_minutes * 60;
    const timeTaken =
      timeElapsedSeconds > 0
        ? timeElapsedSeconds
        : Math.max(30, durationTotalSeconds - remainingSeconds);

    const answers = session.questions.map((q) => ({
      question_id: q.question_id,
      selected_option_id: q.saved_answer.selected_option_id,
    }));

    return {
      exam_id: session.exam_id,
      time_taken_seconds: timeTaken,
      answers,
    };
  },
}));
