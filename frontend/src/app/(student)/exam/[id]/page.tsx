"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Grid,
  Sparkles,
  Clock,
  CheckCircle2,
  ArrowLeft,
  AlertTriangle,
  ShieldCheck,
  Check,
  BookOpen,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { SimulatorMode, useExamStore } from "@/stores/exam-store";
import { ExamHeader } from "@/components/exam/ExamHeader";
import { ExamPreStart } from "@/components/exam/ExamPreStart";
import { QuestionCard } from "@/components/exam/QuestionCard";
import { QuestionPaletteSheet } from "@/components/exam/QuestionPaletteSheet";
import { SubmitConfirmModal } from "@/components/exam/SubmitConfirmModal";
import { CancelConfirmModal } from "@/components/exam/CancelConfirmModal";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ExamListItem } from "@/types";
import { useExamIntegrity, ExamIntegrityWarningModal } from "@/hooks/useExamIntegrity";
import { hasExceededGuestLimit, incrementGuestMockAttempts } from "@/lib/guest-tracker";
import { executeExamSubmission } from "@/lib/exam-submission";

export default function ExamSessionPage() {
  const params = useParams();
  const router = useRouter();
  const examId = params.id as string;

  const session = useExamStore((state) => state.session);
  const currentIndex = useExamStore((state) => state.currentIndex);
  const initSession = useExamStore((state) => state.initSession);
  const setCurrentIndex = useExamStore((state) => state.setCurrentIndex);
  const setPaletteOpen = useExamStore((state) => state.setPaletteOpen);
  const setSubmitModalOpen = useExamStore((state) => state.setSubmitModalOpen);
  const setOnlineStatus = useExamStore((state) => state.setOnlineStatus);
  const flushOfflineQueue = useExamStore((state) => state.flushOfflineQueue);

  // Pre-exam mode selection & initialization state
  const [selectedMode, setSelectedMode] = useState<SimulatorMode>("PRACTICE");
  const [isStarted, setIsStarted] = useState(false);
  const [examMeta, setExamMeta] = useState<Partial<ExamListItem> | null>(null);
  const [isAuth, setIsAuth] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLaunching, setIsLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mode = useExamStore((state) => state.mode);
  const isExamMode = isStarted && mode === "EXAM";

  const handleAutoSubmitOnViolation = React.useCallback(async () => {
    await executeExamSubmission(router);
  }, [router]);

  // Anti-Cheating Integrity Guard
  const { warningCount, maxWarnings, isWarningModalOpen, dismissWarning } = useExamIntegrity(
    isExamMode,
    handleAutoSubmitOnViolation
  );

  // Monitor network connectivity and flush queued offline answers
  useEffect(() => {
    const handleOnline = () => {
      setOnlineStatus(true);
      flushOfflineQueue();
    };
    const handleOffline = () => setOnlineStatus(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [setOnlineStatus, flushOfflineQueue]);

  // Load exam metadata and auth state on mount
  useEffect(() => {
    async function loadMeta() {
      setIsLoading(true);
      setError(null);

      const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
      setIsAuth(Boolean(token));

      try {
        const detail = await apiClient.getExamDetail(examId);
        setExamMeta(detail);
        const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
        const requestedMode = urlParams?.get("mode");
        if (requestedMode === "PRACTICE") {
          setSelectedMode("PRACTICE");
        } else if (requestedMode === "EXAM") {
          setSelectedMode("EXAM");
        } else if (detail.duration_minutes > 30 || detail.exam_type === "FULL_MOCK") {
          setSelectedMode("EXAM");
        } else {
          setSelectedMode("PRACTICE");
        }
      } catch (err: any) {
        console.warn("Exam not found in database:", err);
        setExamMeta(null);
        setError("Mock test not found or unavailable. This exam might have been deleted or unpublished in the Admin Panel.");
      } finally {
        setIsLoading(false);
      }
    }

    loadMeta();
  }, [examId]);

  const handleStartSession = async () => {
    setIsLaunching(true);
    setError(null);

    const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;

    if (token) {
      try {
        const data = await apiClient.startOrResumeAttempt(examId);
        initSession(data, false, selectedMode);
        setIsStarted(true);
      } catch (err: any) {
        if (
          err.status === 401 ||
          err.message?.toLowerCase().includes("credentials") ||
          err.message?.toLowerCase().includes("authentication") ||
          err.message?.toLowerCase().includes("token")
        ) {
          apiClient.logout();
          setIsAuth(false);
          try {
            const guestData = await apiClient.getPublicExamSession(examId);
            initSession(guestData, true, selectedMode);
            setIsStarted(true);
          } catch (gErr: any) {
            setError(gErr.message || "Failed to load examination questions.");
          }
        } else {
          setError(err.message || "Failed to launch exam session.");
        }
      } finally {
        setIsLaunching(false);
      }
    } else {
      // Guest mode start: Metered Guest Wall (Max 1 free test)
      if (hasExceededGuestLimit()) {
        setIsLaunching(false);
        router.push(`/signup?reason=guest_limit&redirect=/exam/${examId}`);
        return;
      }

      // Guest mode start: load real questions from backend
      try {
        const guestData = await apiClient.getPublicExamSession(examId);
        incrementGuestMockAttempts();
        initSession(guestData, true, selectedMode);
        setIsStarted(true);
      } catch (gErr: any) {
        setError(gErr.message || "Failed to load examination questions.");
      } finally {
        setIsLaunching(false);
      }
    }
  };

  // Loading Screen
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-semibold text-slate-700">
            Preparing exam session &amp; metadata...
          </p>
        </div>
      </div>
    );
  }

  // Error Screen when Exam is not in the Admin Panel / DB
  if (error && !examMeta) {
    return (
      <div className="min-h-screen flex flex-col justify-center items-center p-4 bg-slate-100 select-none w-full">
        <Card className="max-w-md w-full p-6 text-center space-y-4 bg-white shadow-xl border-slate-200">
          <div className="w-12 h-12 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center mx-auto border border-red-200">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="text-base font-extrabold text-slate-900">Exam Not Found</h2>
          <p className="text-xs text-slate-500 leading-relaxed">{error}</p>
          <Link href="/dashboard" className="block pt-2">
            <Button variant="primary" size="sm" className="w-full text-xs font-bold min-h-[42px]">
              Back to Dashboard
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  // ── Pre-Exam Mode Selection Screen (Before entering live test) ────────────
  if (!isStarted || !session || session.questions.length === 0) {
    return (
      <ExamPreStart
        examMeta={examMeta}
        selectedMode={selectedMode}
        onSelectMode={setSelectedMode}
        onStartSession={handleStartSession}
        isLaunching={isLaunching}
        isAuth={isAuth}
        examId={examId}
      />
    );
  }

  // ── Live Simulator View (Questions & Navigation) ──────────────────────────
  const currentQuestion = session.questions[currentIndex];
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === session.questions.length - 1;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
      className="min-h-screen bg-slate-50 flex flex-col justify-between select-none w-full"
    >
      {/* Top Header with static mode badge (no confusing mid-test toggle) */}
      <ExamHeader title={examMeta?.title_en || `Mock Examination (${session.questions.length} Questions)`} />

      {/* Main Question View */}
      <div className="flex-1 p-3.5 sm:p-5 md:p-6 pb-28 w-full max-w-3xl mx-auto">
        {currentQuestion && (
          <QuestionCard
            question={currentQuestion}
            currentIndex={currentIndex}
            totalQuestions={session.questions.length}
          />
        )}
      </div>

      {/* Fixed Bottom Exam Control Bar (Bounded to Tablet max-w-3xl on Desktop) */}
      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-3xl z-40 bg-white/95 backdrop-blur-sm border-t border-x border-slate-200 px-4 md:px-6 py-2.5 shadow-lg safe-area-bottom">
        <div className="w-full flex items-center justify-between gap-3">
          {/* Previous Button */}
          <Button
            data-testid="prev-question-btn"
            variant="secondary"
            size="sm"
            onClick={() => setCurrentIndex(currentIndex - 1)}
            disabled={isFirst}
            className="text-xs md:text-sm px-3.5 md:px-5 min-h-[44px] font-bold"
          >
            <ChevronLeft className="w-4 h-4 mr-0.5" />
            <span>Prev</span>
          </Button>

          {/* Question Palette Trigger */}
          <button
            data-testid="open-palette-btn"
            onClick={() => setPaletteOpen(true)}
            className="flex-1 inline-flex items-center justify-center space-x-1.5 py-2.5 px-3 md:px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs md:text-sm font-bold min-h-[44px] touch-target transition-colors border border-slate-200"
          >
            <Grid className="w-4 h-4 text-slate-600" />
            <span>
              Question {currentIndex + 1} of {session.questions.length}
            </span>
          </button>

          {/* Next or Finish Button */}
          {isLast ? (
            <Button
              data-testid="finish-drill-btn"
              variant="primary"
              size="sm"
              onClick={() => setSubmitModalOpen(true)}
              className="text-xs md:text-sm px-4 md:px-6 min-h-[44px] font-bold bg-emerald-600 hover:bg-emerald-700"
            >
              <span>{session.duration_minutes <= 30 ? "Finish Drill" : "Submit Exam"}</span>
            </Button>
          ) : (
            <Button
              data-testid="next-question-btn"
              variant="primary"
              size="sm"
              onClick={() => setCurrentIndex(currentIndex + 1)}
              className="text-xs md:text-sm px-4 md:px-6 min-h-[44px] font-bold"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4 ml-0.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Palette Bottom Sheet with 5 TCS-iON States */}
      <QuestionPaletteSheet />

      {/* Submit Confirmation Modal */}
      <SubmitConfirmModal />

      {/* Cancel Exam Confirmation Modal */}
      <CancelConfirmModal />

      {/* Anti-Cheating Integrity Warning Modal */}
      <ExamIntegrityWarningModal
        isOpen={isWarningModalOpen}
        warningCount={warningCount}
        maxWarnings={maxWarnings}
        onDismiss={dismissWarning}
      />
    </div>
  );
}
