"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  FileText,
  Languages,
  AlertTriangle,
  Award,
  Sparkles,
  ShieldCheck,
  Coins,
  Check,
  CheckCircle2,
  Target,
  ChevronLeft,
  ChevronRight,
  LogIn,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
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
            primary: c.name_bn?.trim() || c.name_en || "Government Competitive Exam",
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

  // Drag & Scrollable Horizontal Tags Strip State
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isMouseDown, setIsMouseDown] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeftState, setScrollLeftState] = useState(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkScrollability = () => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      setCanScrollLeft(scrollLeft > 2);
      setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 2);
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!scrollRef.current) return;
    setIsMouseDown(true);
    setStartX(e.pageX - scrollRef.current.offsetLeft);
    setScrollLeftState(scrollRef.current.scrollLeft);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isMouseDown || !scrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - scrollRef.current.offsetLeft;
    const walk = (x - startX) * 1.5;
    scrollRef.current.scrollLeft = scrollLeftState - walk;
    checkScrollability();
  };

  const handleMouseUpOrLeave = () => {
    setIsMouseDown(false);
  };

  const scrollByAmount = (offset: number) => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({ left: offset, behavior: "smooth" });
      setTimeout(checkScrollability, 300);
    }
  };

  return (
    <div className="w-full max-w-xl mx-auto space-y-4 sm:space-y-6">
      {/* ── Top Bar: Back & Exam Catalog Navigation ───────────────────────── */}
      <div className="flex items-center justify-between">
        <Link
          href="/exams"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-brand-primary transition-colors py-1 px-2 rounded-lg hover:bg-slate-100"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Mock Tests</span>
        </Link>
        <span className="text-[11px] font-semibold text-brand-primary bg-indigo-50 border border-indigo-200/60 px-2.5 py-1 rounded-full uppercase tracking-wider">
          {examMeta?.exam_type?.replace(/_/g, " ") || "MOCK EXAM"}
        </span>
      </div>

      <Card className="p-4 sm:p-6 md:p-8 space-y-5 sm:space-y-6 border border-slate-200/90 shadow-soft bg-white text-slate-800 rounded-2xl">
        {/* ── 1. Exam Title & Bilingual Header ─────────────────────────────── */}
        <div className="space-y-1.5 text-left border-b border-slate-100 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            {examMeta?.subject && (
              <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-100 uppercase tracking-wide">
                {examMeta.subject}
              </span>
            )}
            {examMeta?.chapter && (
              <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                {examMeta.chapter}
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 leading-snug tracking-tight">
            {language === "bn"
              ? examMeta?.title_bn || examMeta?.title_en || "মক টেস্ট"
              : examMeta?.title_en || "Mock Test"}
          </h1>
          {examMeta?.title_bn && examMeta.title_en && (
            <p className="text-xs sm:text-sm text-slate-500 font-bengali leading-relaxed">
              {language === "bn" ? examMeta.title_en : examMeta.title_bn}
            </p>
          )}
        </div>

        {/* ── 2. Exam Metadata Strip (Questions, Duration, Marks) ───────────── */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center">
          <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-[11px] text-slate-500 block mb-0.5">Questions</span>
            <span className="text-base sm:text-lg font-black text-slate-900">
              {examMeta?.question_count ?? (examMeta as any)?.total_questions ?? "--"}
            </span>
          </div>
          <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-[11px] text-slate-500 block mb-0.5">Duration</span>
            <span className="text-base sm:text-lg font-black text-slate-900">
              {examMeta?.duration_minutes ?? "--"}m
            </span>
          </div>
          <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="text-[11px] text-slate-500 block mb-0.5">Total Marks</span>
            <span className="text-base sm:text-lg font-black text-slate-900">
              {examMeta?.total_marks ?? "--"}
            </span>
          </div>
        </div>

        {/* ── 3. Target Examinations Section ─────────────────────────────────── */}
        {eligibleExams.length > 0 && (
          <div className="space-y-2 text-left bg-indigo-50/50 p-3.5 rounded-xl border border-indigo-100">
            <span className="text-xs font-bold text-indigo-900 flex items-center gap-1.5 uppercase tracking-wide">
              <Award className="w-3.5 h-3.5 text-brand-primary" />
              <span>Target Examinations</span>
            </span>
            <div className="relative">
              {canScrollLeft && (
                <button
                  type="button"
                  onClick={() => scrollByAmount(-180)}
                  className="absolute left-0 top-1/2 -translate-y-1/2 -ml-2 z-10 w-6 h-6 rounded-full bg-white shadow-md border border-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900"
                  aria-label="Scroll left"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}
              <div
                ref={scrollRef}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUpOrLeave}
                onMouseLeave={handleMouseUpOrLeave}
                onScroll={checkScrollability}
                className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 cursor-grab active:cursor-grabbing select-none"
              >
                {eligibleExams.map((exam) => (
                  <span
                    key={exam.id}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-white border border-indigo-200 text-indigo-950 shadow-2xs whitespace-nowrap shrink-0"
                  >
                    <span>{exam.primary}</span>
                    {exam.secondary && (
                      <span className="text-[10px] text-slate-400 font-normal">
                        ({exam.secondary})
                      </span>
                    )}
                  </span>
                ))}
              </div>
              {canScrollRight && (
                <button
                  type="button"
                  onClick={() => scrollByAmount(180)}
                  className="absolute right-0 top-1/2 -translate-y-1/2 -mr-2 z-10 w-6 h-6 rounded-full bg-white shadow-md border border-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900"
                  aria-label="Scroll right"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* ── 4. Exam Rules & Marking Scheme ───────────────────────────────── */}
        <div className="space-y-2 text-left bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs text-slate-600 leading-relaxed">
          <span className="font-bold text-slate-800 block text-xs uppercase tracking-wide">
            Marking Rules &amp; Guidelines:
          </span>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-slate-500">Correct Answer: </span>
              <span className="font-semibold text-emerald-700">
                +{examMeta?.positive_marks_per_question ?? "1.00"} marks
              </span>
            </div>
            <div>
              <span className="text-slate-500">Negative Marking: </span>
              <span className="font-semibold text-rose-600">
                {isPractice ? "0.00 (Practice Mode)" : `-${examMeta?.negative_marks_per_question ?? "0.33"} marks`}
              </span>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-200">
            TCS-iON layout: bilingual toggles, question review palettes, and autosave.
          </p>
        </div>

        {/* ── 5. Authenticated vs. Unauthenticated CTA Actions ─────────────── */}
        {isAuth ? (
          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={onStartSession}
              disabled={isLaunching}
              className={`w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl font-bold text-sm sm:text-base transition-all text-center leading-snug shadow-md active:scale-[0.98] cursor-pointer text-white min-h-[46px] ${
                isPractice
                  ? "bg-teal-700 hover:bg-teal-800 shadow-teal-700/20"
                  : "bg-brand-primary hover:bg-brand-primary-dark shadow-brand-primary/20"
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {isLaunching ? (
                <span>Starting session...</span>
              ) : isPractice ? (
                <>
                  <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  <span className="flex items-center justify-center gap-1.5">
                    <span>Start Practice Drill</span>
                    <span className="font-normal opacity-90 text-xs sm:text-sm font-bengali">
                      (অনুশীলন শুরু করুন)
                    </span>
                  </span>
                </>
              ) : (
                <>
                  <Clock className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  <span className="flex items-center justify-center gap-1.5">
                    <span>Start Official Mock Test</span>
                    <span className="font-normal opacity-90 text-xs sm:text-sm font-bengali">
                      (পরীক্ষা শুরু করুন)
                    </span>
                  </span>
                </>
              )}
            </button>

            {/* Subtle Secondary Mode Switch — Prevents Decision Fatigue */}
            {!isTopicDrill && (
              <div className="text-center pt-0.5">
                {isPractice ? (
                  <button
                    type="button"
                    onClick={() => onSelectMode("EXAM")}
                    className="text-xs text-slate-500 hover:text-brand-primary font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer py-1 px-2.5 rounded-lg hover:bg-slate-50"
                  >
                    <Clock className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                    <span>Ready for timed simulation? <strong className="text-brand-primary underline">Return to Official Mock Exam (পরীক্ষা)</strong></span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectMode("PRACTICE")}
                    className="text-xs text-slate-500 hover:text-teal-700 font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer py-1 px-2.5 rounded-lg hover:bg-slate-50"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span>Prefer untimed study with instant solutions? <strong className="text-teal-700 underline">Switch to Practice Mode (অনুশীলন)</strong></span>
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-center space-x-1.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg py-1.5 px-3">
              <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>
                {isPractice
                  ? "Signed in — practice answers and explanations will be saved to your study history."
                  : "Signed in — score & official All-Bengal Rank will be recorded to your profile."}
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* Registration Required Notice Box */}
            <div className="p-3.5 bg-gradient-to-r from-brand-primary to-indigo-700 text-white rounded-xl shadow-soft space-y-1.5 text-left border border-indigo-400/30">
              <div className="flex items-center gap-2 font-black text-xs sm:text-sm">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Free Student Account Required</span>
              </div>
              <p className="text-[11px] sm:text-xs text-indigo-100 leading-relaxed font-normal">
                All mock tests require a registered student account. Sign up free in 30 seconds to immediately receive{" "}
                <strong className="text-white font-bold">25 Free Mock Tests</strong>, save your answers, and compete on the All-Bengal leaderboard!
              </p>
            </div>

            {/* Primary Signup CTA */}
            <button
              type="button"
              onClick={() => router.push(`/signup?redirect=/exam/${examId}`)}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold text-sm sm:text-base transition-all text-center leading-snug shadow-md active:scale-[0.98] cursor-pointer text-white min-h-[44px] bg-brand-primary hover:bg-brand-primary-dark shadow-brand-primary/20"
            >
              <Coins className="w-5 h-5 text-amber-300 shrink-0" />
              <span>Sign Up Free — Get 25 Free Mock Tests</span>
            </button>

            {/* Secondary Sign In Link */}
            <div className="space-y-1.5 text-center pt-1">
              <button
                type="button"
                className="w-full text-xs font-semibold py-2 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                onClick={() => router.push(`/login?redirect=/exam/${examId}`)}
              >
                <LogIn className="w-3.5 h-3.5 text-slate-600" />
                <span>Already have an account? Sign In</span>
              </button>
              <p className="text-[11px] text-slate-500">
                New aspirants receive 25 free full mock credits immediately on registration.
              </p>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};

export default ExamPreStart;
