"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  FileText,
  Languages,
  AlertTriangle,
  Target,
  CheckCircle2,
  Sparkles,
  ShieldCheck,
  Coins,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { ExamListItem } from "@/types";
import { SimulatorMode } from "@/stores/exam-store";
import { useGuestTracker } from "@/hooks/useGuestTracker";

export interface ExamPreStartProps {
  examMeta: Partial<ExamListItem> | null;
  selectedMode: SimulatorMode;
  onSelectMode: (mode: SimulatorMode) => void;
  onStartSession: () => void;
  isLaunching: boolean;
  isAuth: boolean;
  examId: string;
}

export const ExamPreStart: React.FC<ExamPreStartProps> = ({
  examMeta,
  selectedMode,
  onSelectMode,
  onStartSession,
  isLaunching,
  isAuth,
  examId,
}) => {
  const router = useRouter();
  const { isLimitExceeded } = useGuestTracker();
  const isGuestBlocked = !isAuth && isLimitExceeded;

  // Exhaustive target exams list for syllabus alignment
  const suitableExams =
    examMeta?.suitable_for && examMeta.suitable_for.length > 0
      ? examMeta.suitable_for
      : examMeta?.category?.name_en
      ? [examMeta.category.name_en, "WBCS Prelims", "WBPSC Clerkship"]
      : ["WBCS Prelims", "WBPSC Clerkship", "WB Police SI", "WBPSC Miscellaneous"];

  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-3 sm:p-6 bg-slate-100 select-none w-full">
      <Card className="max-w-xl w-full p-4 sm:p-7 md:p-8 bg-brand-surface-card shadow-soft border-slate-200 rounded-app">
        {/* ── 1. Top Bar & Typography (The Reading Zone) ────────────────────────── */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3 sm:pb-4">
          <Link
            href="/dashboard"
            className="text-slate-500 hover:text-slate-800 font-medium text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 transition-colors touch-target min-h-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back to Dashboard</span>
          </Link>

          <span className="bg-brand-primary-light text-brand-primary px-2 py-1 sm:px-3 sm:py-1 rounded-full text-[10px] sm:text-xs font-bold tracking-wide shrink-0">
            {examMeta?.category?.name_en || "WBPSC Simulator"}
          </span>
        </div>

        {/* Titles */}
        <div className="mt-5 sm:mt-6">
          <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-slate-900 leading-tight">
            {examMeta?.title_en || "Mock Examination"}
          </h1>
          {examMeta?.title_bn && (
            <p className="text-sm sm:text-base text-slate-500 font-medium mt-1.5 sm:mt-2 font-bengali leading-snug">
              {examMeta.title_bn}
            </p>
          )}
        </div>

        {/* ── 2. The Detailed Metrics Strip (Preventing the Ladder Effect) ──────── */}
        <div className="flex flex-row flex-wrap items-center gap-2 mt-3 sm:mt-4">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 text-slate-600 px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap">
            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 shrink-0" />
            <span>{examMeta?.duration_minutes || 30} Mins</span>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 text-slate-600 px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap">
            <FileText className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 shrink-0" />
            <span>{examMeta?.question_count || 10} Questions</span>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 text-slate-600 px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap">
            <Languages className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 shrink-0" />
            <span>Bilingual (EN / বাংলা)</span>
          </div>

          <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 text-rose-700 px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap">
            <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-500 shrink-0" />
            <span>-{examMeta?.negative_marks_per_question ?? 0.33} Neg. Marking</span>
          </div>

          <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap">
            <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600 shrink-0" />
            <span>Cost: 1 Credit</span>
          </div>
        </div>

        {/* ── 3. Target Exams / Syllabus Alignment Section ─────────────────────── */}
        <div className="mt-6 sm:mt-8">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2.5 sm:mb-3">
            Syllabus Alignment / Eligible For
          </h3>
          <div className="flex flex-wrap gap-2">
            {suitableExams.map((examName, idx) => (
              <span
                key={idx}
                className="bg-white border border-slate-200 shadow-sm text-slate-700 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Target className="w-3.5 h-3.5 text-brand-accent shrink-0" />
                <span>{examName}</span>
              </span>
            ))}
          </div>
        </div>

        {/* ── 4. Session Mode Selection (Tactile UI) ───────────────────────────── */}
        <div className="mt-6 sm:mt-8">
          <h3 className="text-sm font-bold text-slate-900 mb-3 sm:mb-4">
            Select Session Mode / মোড নির্বাচন করুন
          </h3>

          <div className="grid grid-cols-1 gap-2.5 sm:gap-3">
            {/* Option 1: Practice Mode */}
            <button
              type="button"
              onClick={() => onSelectMode("PRACTICE")}
              className={`w-full text-left p-3.5 sm:p-4 rounded-xl cursor-pointer transition-all flex items-center gap-3 sm:gap-4 ${
                selectedMode === "PRACTICE"
                  ? "border-2 border-brand-accent bg-emerald-50/60 shadow-soft"
                  : "border-2 border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  selectedMode === "PRACTICE"
                    ? "bg-brand-accent text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>

              <div className="flex-1 min-w-0">
                <span className="text-sm sm:text-base font-bold text-slate-900 block">
                  Practice Mode (অনুশীলন)
                </span>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 leading-snug">
                  Self-paced practice with instant step-by-step solutions
                </p>
              </div>

              <div className="shrink-0">
                {selectedMode === "PRACTICE" ? (
                  <CheckCircle2 className="w-5 h-5 text-brand-accent" />
                ) : (
                  <div className="w-5 h-5 rounded-full border-2 border-slate-300" />
                )}
              </div>
            </button>

            {/* Option 2: Exam Mode */}
            <button
              type="button"
              onClick={() => onSelectMode("EXAM")}
              className={`w-full text-left p-3.5 sm:p-4 rounded-xl cursor-pointer transition-all flex items-center gap-3 sm:gap-4 ${
                selectedMode === "EXAM"
                  ? "border-2 border-brand-primary-dark bg-brand-primary-light/40 shadow-soft"
                  : "border-2 border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  selectedMode === "EXAM"
                    ? "bg-brand-primary-dark text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                <Clock className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>

              <div className="flex-1 min-w-0">
                <span className="text-sm sm:text-base font-bold text-slate-900 block">
                  Exam Mode (পরীক্ষা)
                </span>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 leading-snug">
                  Strict timed simulation with negative marking &amp; scorecards
                </p>
              </div>

              <div className="shrink-0">
                {selectedMode === "EXAM" ? (
                  <CheckCircle2 className="w-5 h-5 text-brand-primary-dark" />
                ) : (
                  <div className="w-5 h-5 rounded-full border-2 border-slate-300" />
                )}
              </div>
            </button>
          </div>
        </div>

        {/* ── Guest Limit Wall Banner ─────────────────────────────────── */}
        {isGuestBlocked && (
          <div className="p-4 bg-gradient-to-r from-amber-500 via-amber-500 to-orange-400 text-white rounded-xl shadow-soft space-y-1.5 mt-6 border border-amber-300 text-left">
            <div className="flex items-center gap-2 font-black text-sm">
              <Sparkles className="w-4 h-4 text-amber-200 shrink-0" />
              <span>1 Free Guest Mock Completed</span>
            </div>
            <p className="text-xs text-amber-100 leading-relaxed">
              You&apos;ve used your free guest attempt! Sign up now to claim your <strong>20 Free Mock Credits</strong>, save all answers, and record your official Bengal Rank.
            </p>
          </div>
        )}

        {/* ── 5. Call to Action (Handling Bilingual Text Responsively) ─────────── */}
        <button
          data-testid="start-guest-drill-btn"
          type="button"
          onClick={
            isGuestBlocked
              ? () => router.push(`/signup?reason=guest_limit&redirect=/exam/${examId}`)
              : onStartSession
          }
          disabled={isLaunching}
          className={`w-full flex items-center justify-center gap-2 py-3 sm:py-3.5 px-4 rounded-app font-bold text-base sm:text-lg transition-all text-center leading-snug shadow-soft active:scale-[0.98] mt-6 text-white ${
            isGuestBlocked
              ? "bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 shadow-md"
              : selectedMode === "EXAM"
              ? "bg-brand-primary-dark hover:bg-slate-900"
              : "bg-brand-accent hover:bg-brand-accent-hover"
          } disabled:opacity-50 disabled:cursor-not-allowed`}
        >
          {isLaunching ? (
            <span>Starting session...</span>
          ) : isGuestBlocked ? (
            <>
              <Coins className="w-5 h-5 text-amber-200 shrink-0" />
              <span>Sign Up to Continue (20 Free Credits)</span>
            </>
          ) : selectedMode === "EXAM" ? (
            <>
              <Clock className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
                <span>Start Official Exam</span>
                <span className="font-normal opacity-90 text-xs sm:text-base font-bengali">
                  (পরীক্ষা শুরু করুন)
                </span>
              </span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
                <span>Start Practice Drill</span>
                <span className="font-normal opacity-90 text-xs sm:text-base font-bengali">
                  (অনুশীলন শুরু করুন)
                </span>
              </span>
            </>
          )}
        </button>

        {/* Auth status helper */}
        {isAuth ? (
          <div className="flex items-center justify-center space-x-1.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg py-2 px-3 mt-3">
            <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>Signed in — score &amp; rank will be recorded to your profile.</span>
          </div>
        ) : (
          <div className="space-y-2 pt-2 text-center mt-3">
            <button
              type="button"
              className="w-full text-xs font-semibold py-2.5 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors"
              onClick={() => router.push(`/login?redirect=/exam/${examId}`)}
            >
              Sign In to Record Official Rank on Profile
            </button>
            <p className="text-[10px] text-slate-400">
              New aspirants receive 20 free full mock credits on registration.
            </p>
          </div>
        )}
      </Card>
    </div>
  );
};

export default ExamPreStart;
