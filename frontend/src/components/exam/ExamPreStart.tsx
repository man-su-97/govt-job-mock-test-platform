"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  BookOpen,
  Languages,
  AlertTriangle,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Target,
  LogIn,
} from "lucide-react";
import { ExamListItem } from "@/types";
import { SimulatorMode, useExamStore } from "@/stores/exam-store";

export interface ExamPreStartProps {
  examMeta: Partial<ExamListItem> | null;
  selectedMode: SimulatorMode;
  onSelectMode: (mode: SimulatorMode) => void;
  onStartSession: () => void;
  isLaunching: boolean;
  isAuth: boolean;
  examId: string;
  error?: string | null;
}

export const ExamPreStart: React.FC<ExamPreStartProps> = ({
  examMeta,
  selectedMode,
  onSelectMode,
  onStartSession,
  isLaunching,
  isAuth,
  examId,
  error,
}) => {
  const router = useRouter();
  const language = useExamStore((state) => state.language);

  const isTopicDrill =
    examMeta?.exam_type === "TOPIC_PRACTICE" ||
    (examMeta?.duration_minutes !== undefined && examMeta.duration_minutes <= 20 && examMeta.exam_type !== "FULL_MOCK");
  const isPractice = selectedMode === "PRACTICE" || isTopicDrill;

  // Single source of truth for eligible examinations from database categories
  const rawCategories =
    examMeta?.categories && examMeta.categories.length > 0
      ? examMeta.categories
      : examMeta?.category
      ? [examMeta.category]
      : [];

  const eligibleExams: { id: string; primary: string; secondary?: string }[] =
    rawCategories.length > 0
      ? rawCategories.map((c, i) => {
          const hasBn = Boolean(c.name_bn && c.name_bn.trim());
          const hasEn = Boolean(c.name_en && c.name_en.trim());
          if (hasBn && hasEn && c.name_bn !== c.name_en) {
            return {
              id: c.id || c.slug || String(i),
              primary: c.name_bn!.trim(),
              secondary: c.name_en,
            };
          }
          return {
            id: c.id || c.slug || String(i),
            primary: c.name_bn?.trim() || c.name_en || "Competitive Exam",
            secondary: undefined,
          };
        })
      : examMeta?.suitable_for && examMeta.suitable_for.length > 0
      ? examMeta.suitable_for.map((s, i) => ({
          id: String(i),
          primary: s.replace(/^Target:\s*/i, ""),
          secondary: undefined,
        }))
      : [];

  // Calculate marking figures cleanly
  const questionCount = examMeta?.question_count ?? (examMeta as any)?.total_questions ?? "--";
  const durationMins = examMeta?.duration_minutes ?? "--";
  const totalMarks = examMeta?.total_marks ?? "--";

  const positiveMarks =
    examMeta?.positive_marks_per_question !== undefined
      ? Number(examMeta.positive_marks_per_question).toFixed(2)
      : typeof totalMarks === "number" && typeof questionCount === "number" && questionCount > 0
      ? (totalMarks / questionCount).toFixed(2)
      : "1.00";

  const negativeMarks =
    examMeta?.negative_marks_per_question !== undefined
      ? Number(examMeta.negative_marks_per_question).toFixed(2)
      : "0.33";

  return (
    <div className="w-full max-w-xl mx-auto px-4 py-4 sm:py-6 space-y-4 sm:space-y-5">
      {/* ── 1. Top Bar: Back & Exam Catalog Navigation ─────────────────────── */}
      <div className="flex items-center justify-between">
        <Link
          href="/exams"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-indigo-600 transition-colors py-1 px-2.5 rounded-lg hover:bg-slate-100"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Mock Tests</span>
        </Link>
        <span
          className={`text-[11px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider border ${
            isTopicDrill
              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
              : "bg-indigo-50 text-indigo-700 border-indigo-200"
          }`}
        >
          {isTopicDrill ? "Practice Drill" : examMeta?.exam_type?.replace(/_/g, " ") || "Full Mock"}
        </span>
      </div>

      {/* ── Main Exam Lobby Card (Clean, flattened hierarchy without nested boxes) ── */}
      <div className="bg-white border border-slate-200/90 shadow-sm rounded-2xl p-5 sm:p-7 space-y-5">
        {/* ── 2. Exam Title & Bilingual Header ─────────────────────────────── */}
        <div className="space-y-2 text-left">
          {/* Subject & Topic Badges */}
          <div className="flex flex-wrap items-center gap-1.5">
            {examMeta?.subject && (
              <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-100 uppercase tracking-wide">
                {examMeta.subject}
              </span>
            )}
            {examMeta?.chapter && (
              <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                {examMeta.chapter}
              </span>
            )}
            {examMeta?.is_free && (
              <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 uppercase tracking-wider">
                FREE
              </span>
            )}
          </div>

          {/* Bilingual Title Hierarchy */}
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 leading-snug tracking-tight">
            {language === "bn"
              ? examMeta?.title_bn || examMeta?.title_en || "মক টেস্ট"
              : examMeta?.title_en || "Mock Test"}
          </h1>
          {examMeta?.title_bn && examMeta.title_en && (
            <p className="text-xs sm:text-sm font-medium text-slate-500 font-bengali leading-relaxed">
              {language === "bn" ? examMeta.title_en : examMeta.title_bn}
            </p>
          )}

          {/* Target Examinations: Clean flex-wrap gap-2 so long pills wrap without clipping */}
          {eligibleExams.length > 0 && (
            <div className="pt-2 space-y-1.5">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>Target Examinations:</span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {eligibleExams.map((exam) => (
                  <span
                    key={exam.id}
                    className="inline-flex flex-wrap items-center gap-1 max-w-full px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50/80 text-indigo-950"
                  >
                    <span>{exam.primary}</span>
                    {exam.secondary && (
                      <span className="text-[10px] text-slate-500 font-normal">
                        ({exam.secondary})
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── 3. 3-Column Key Metrics Row (Questions, Duration, Total Marks) ── */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 text-center border-t border-slate-100 pt-4">
          <div className="p-3 rounded-xl bg-slate-50/80">
            <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 mb-0.5">
              <BookOpen className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>Questions</span>
            </div>
            <span className="text-base sm:text-lg font-black text-slate-900">
              {questionCount}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50/80">
            <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 mb-0.5">
              <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>Duration</span>
            </div>
            <span className="text-base sm:text-lg font-black text-slate-900">
              {durationMins}m
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50/80">
            <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 mb-0.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>Total Marks</span>
            </div>
            <span className="text-base sm:text-lg font-black text-slate-900">
              {totalMarks}
            </span>
          </div>
        </div>

        {/* ── 4. Compact Marking Scheme & Simulator Strip ──────────────────── */}
        <div className="border-t border-slate-100 pt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="space-y-0.5">
            <span className="text-[11px] text-slate-500 block">Correct</span>
            <span className="font-bold text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>+{positiveMarks}</span>
            </span>
          </div>

          <div className="space-y-0.5">
            <span className="text-[11px] text-slate-500 block">Negative</span>
            <span className={`font-bold flex items-center gap-1 ${isPractice ? "text-slate-600" : "text-rose-600"}`}>
              <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${isPractice ? "text-slate-400" : "text-rose-500"}`} />
              <span>{isPractice ? "None (Practice)" : `-${negativeMarks}`}</span>
            </span>
          </div>

          <div className="space-y-0.5">
            <span className="text-[11px] text-slate-500 block">Medium</span>
            <span className="font-bold text-slate-800 flex items-center gap-1">
              <Languages className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>EN &amp; বাংলা</span>
            </span>
          </div>

          <div className="space-y-0.5">
            <span className="text-[11px] text-slate-500 block">Simulator</span>
            <span className="font-bold text-slate-800 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>Autosave</span>
            </span>
          </div>
        </div>

        {/* ── 5. Single Clear Action Zone ──────────────────────────────────── */}
        {error && (
          <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {isAuth ? (
          /* Authenticated State */
          <div className="border-t border-slate-100 pt-4 space-y-3">
            {/* Concise Pre-Start Note */}
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/70 text-xs text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold text-emerald-950">
                  {isPractice
                    ? "Signed in — practice answers and explanations will be saved to your study history."
                    : "Signed in — score & official All-Bengal Rank will be recorded to your profile."}
                </p>
                <p className="text-[11px] text-emerald-800">
                  Bilingual toggle is available inside the test anytime. Click below when you are ready.
                </p>
              </div>
            </div>

            {/* Primary Action Button */}
            <button
              type="button"
              data-testid="start-mock-btn"
              onClick={onStartSession}
              disabled={isLaunching}
              className={`w-full flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl font-bold text-sm sm:text-base transition-all text-center leading-snug shadow-sm active:scale-[0.98] cursor-pointer text-white min-h-[48px] ${
                isPractice
                  ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20"
                  : "bg-[#4F46E5] hover:bg-indigo-700 shadow-indigo-600/20"
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {isLaunching ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Launching Exam Environment...</span>
                </span>
              ) : isPractice ? (
                <>
                  <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  <span>Start Practice Drill (অনুশীলন শুরু করুন) →</span>
                </>
              ) : (
                <>
                  <Clock className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  <span>Start Official Mock Test (পরীক্ষা শুরু করুন) →</span>
                </>
              )}
            </button>

            {/* Subtle Mode Switch (when applicable) */}
            {!isTopicDrill && (
              <div className="text-center pt-0.5">
                {isPractice ? (
                  <button
                    type="button"
                    onClick={() => onSelectMode("EXAM")}
                    className="text-xs text-slate-500 hover:text-indigo-600 font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer py-1 px-2.5 rounded-lg hover:bg-slate-50"
                  >
                    <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>Ready for timed simulation? <strong className="text-indigo-600 underline">Return to Official Mock Exam (পরীক্ষা)</strong></span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectMode("PRACTICE")}
                    className="text-xs text-slate-500 hover:text-emerald-700 font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer py-1 px-2.5 rounded-lg hover:bg-slate-50"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Prefer untimed study with instant solutions? <strong className="text-emerald-700 underline">Switch to Practice Mode (অনুশীলন)</strong></span>
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          /* Unauthenticated State: Single unified guest prompt with zero repetitive copy */
          <div className="border-t border-slate-100 pt-4">
            <div className="rounded-xl bg-gradient-to-r from-indigo-900 via-indigo-800 to-indigo-950 text-white p-4 sm:p-5 shadow-sm space-y-3.5">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-400 text-amber-950">
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span>Free Student Account Required</span>
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
                  Sign up free to begin this test &amp; save your results
                </h3>
                <p className="text-xs text-indigo-100 leading-relaxed">
                  Create your free student account in 30 seconds to unlock{" "}
                  <strong className="text-white font-semibold">25 Free Mock Tests</strong>, save your answers, and view All-Bengal ranks.
                </p>
              </div>

              <div className="space-y-2 pt-0.5">
                {/* Primary Signup CTA */}
                <button
                  type="button"
                  onClick={() => router.push(`/signup?redirect=/exam/${examId}`)}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold text-xs sm:text-sm transition-all text-center leading-snug shadow-sm active:scale-[0.98] cursor-pointer text-white min-h-[46px] bg-[#4F46E5] hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <span>Sign Up Free — Get 25 Free Mock Tests</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                {/* Secondary Sign In CTA */}
                <button
                  type="button"
                  onClick={() => router.push(`/login?redirect=/exam/${examId}`)}
                  className="w-full text-xs font-semibold py-2 px-3 rounded-lg text-indigo-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>Already have an account? Sign In</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ExamPreStart;
