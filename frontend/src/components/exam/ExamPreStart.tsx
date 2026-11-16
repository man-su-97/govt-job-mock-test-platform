"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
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
  Target,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { ExamListItem } from "@/types";
import { SimulatorMode, useExamStore } from "@/stores/exam-store";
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
  const language = useExamStore((state) => state.language);
  const { isLimitExceeded } = useGuestTracker();
  const isGuestBlocked = !isAuth && isLimitExceeded;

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
          // Prioritize actual Bengali name from database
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

  // ── Drag & Scrollable Horizontal Tags Strip State ─────────────────────────
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isMouseDown, setIsMouseDown] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeftState, setScrollLeftState] = useState(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkScrollability = useCallback(() => {
    if (!scrollRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
    setCanScrollLeft(scrollLeft > 2);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 2);
  }, []);

  useEffect(() => {
    checkScrollability();
    const handleResize = () => checkScrollability();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [eligibleExams, checkScrollability]);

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

  const handleMouseUp = () => {
    setIsMouseDown(false);
    checkScrollability();
  };

  const handleMouseLeave = () => {
    setIsMouseDown(false);
    checkScrollability();
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (!scrollRef.current) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      scrollRef.current.scrollLeft += e.deltaY;
      checkScrollability();
    }
  };

  const scrollByAmount = (amount: number) => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: amount, behavior: "smooth" });
    setTimeout(checkScrollability, 300);
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-3 sm:p-4 md:p-6 bg-slate-100 select-none w-full">
      <Card className="max-w-[600px] w-full p-4 sm:p-6 md:p-7 bg-white shadow-xl border border-slate-200 rounded-2xl sm:rounded-app space-y-4 sm:space-y-4.5">
        {/* ── 1. Top Bar: Back to Dashboard ONLY (No duplicate tag row) ─────── */}
        <div className="border-b border-slate-100 pb-2.5 sm:pb-3">
          <Link
            href="/dashboard"
            className="text-slate-500 hover:text-slate-800 font-medium text-xs sm:text-sm inline-flex items-center gap-1.5 transition-colors touch-target min-h-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back to Dashboard</span>
          </Link>
        </div>

        {/* ── 2. Mock Test Title & Bengali Subtitle (Visually Prominent) ────── */}
        <div className="space-y-0.5 sm:space-y-1">
          <h1 className="text-lg sm:text-xl md:text-2xl font-bold text-slate-900 leading-snug tracking-tight">
            {examMeta?.title_en || "Mock Examination"}
          </h1>
          {examMeta?.title_bn && (
            <p
              className="text-xs sm:text-sm text-slate-600 font-medium font-bengali leading-relaxed"
              dir="ltr"
            >
              {examMeta.title_bn}
            </p>
          )}
        </div>

        {/* ── 3. Test Metadata Strip (Compact & Clean) ─────────────────────── */}
        <div className="flex flex-row flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Duration */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 text-slate-700 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap">
            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>{examMeta?.duration_minutes || 30} Mins</span>
          </div>

          {/* Questions */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 text-slate-700 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap">
            <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>{examMeta?.question_count || 10} Questions</span>
          </div>

          {/* Total Marks */}
          {examMeta?.total_marks ? (
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 text-slate-700 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap">
              <Award className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{examMeta.total_marks} Marks</span>
            </div>
          ) : null}

          {/* Language */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 text-slate-700 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap">
            <Languages className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>Bilingual (EN / বাংলা)</span>
          </div>

          {/* Negative Marking */}
          <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 text-rose-700 px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <span>-{examMeta?.negative_marks_per_question ?? 0.33} Neg. Marking</span>
          </div>

          {/* Credit Cost */}
          <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap">
            <Coins className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>{examMeta?.is_free ? "Cost: FREE" : "Cost: 1 Credit"}</span>
          </div>
        </div>

        {/* ── 4. Target Govt Exams (Interactive Horizontal Scrolling Strip) ── */}
        {eligibleExams.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-700 tracking-wide uppercase">
                {language === "bn"
                  ? "উদ্দিষ্ট পরীক্ষা ও সিলেবাস (Target Govt Exams)"
                  : "Target Govt Exams / Eligible For"}
              </span>

              {/* Interactive Left & Right Scroll Controls */}
              <div className="flex items-center gap-1">
                <span className="text-[10px] font-semibold text-slate-400 mr-1 hidden sm:inline">
                  {eligibleExams.length} Exams
                </span>
                <button
                  type="button"
                  onClick={() => scrollByAmount(-180)}
                  disabled={!canScrollLeft}
                  className={`w-5 h-5 rounded-md flex items-center justify-center transition-all ${
                    canScrollLeft
                      ? "bg-slate-200 hover:bg-brand-primary text-slate-700 hover:text-white cursor-pointer"
                      : "bg-slate-100 text-slate-300 cursor-not-allowed opacity-50"
                  }`}
                  title="Scroll left"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollByAmount(180)}
                  disabled={!canScrollRight}
                  className={`w-5 h-5 rounded-md flex items-center justify-center transition-all ${
                    canScrollRight
                      ? "bg-slate-200 hover:bg-brand-primary text-slate-700 hover:text-white cursor-pointer"
                      : "bg-slate-100 text-slate-300 cursor-not-allowed opacity-50"
                  }`}
                  title="Scroll right"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Horizontal Scroll Area with Mouse Drag, Wheel, & Touch Swipe */}
            <div className="relative">
              <div
                ref={scrollRef}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseLeave}
                onWheel={handleWheel}
                onScroll={checkScrollability}
                className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth py-1 px-0.5 touch-pan-x cursor-grab active:cursor-grabbing select-none"
              >
                {eligibleExams.map((item) => (
                  <span
                    key={item.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-indigo-50/80 text-brand-primary border border-indigo-200/80 shadow-2xs whitespace-nowrap shrink-0 transition-transform active:scale-95 select-none"
                  >
                    <Target className="w-3.5 h-3.5 text-brand-primary shrink-0 pointer-events-none" />
                    <span className="font-bengali font-bold pointer-events-none">{item.primary}</span>
                    {item.secondary && (
                      <span className="text-[10px] text-indigo-400 font-normal pointer-events-none">
                        ({item.secondary})
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── 5. Session Mode Selection (Practice Mode vs Exam Mode - Stacked) ─ */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
            Select Session Mode / মোড নির্বাচন করুন
          </h3>

          <div className="grid grid-cols-1 gap-2.5 sm:gap-3">
            {/* Option 1: Practice Mode */}
            <button
              type="button"
              onClick={() => onSelectMode("PRACTICE")}
              className={`w-full text-left p-3.5 sm:p-4 rounded-xl cursor-pointer transition-all flex items-center gap-3 sm:gap-4 ${
                selectedMode === "PRACTICE"
                  ? "border-2 border-brand-primary bg-indigo-50/70 shadow-soft"
                  : "border-2 border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60"
              }`}
            >
              <div
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  selectedMode === "PRACTICE"
                    ? "bg-brand-primary text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>

              <div className="flex-1 min-w-0">
                <span className="text-sm sm:text-base font-bold text-slate-900 block leading-tight">
                  Practice Mode (অনুশীলন)
                </span>
                <p className="text-xs text-slate-500 mt-1 leading-snug">
                  Self-paced practice with instant step-by-step solutions &amp; hints after each question
                </p>
              </div>

              <div className="shrink-0">
                {selectedMode === "PRACTICE" ? (
                  <div className="w-5 h-5 rounded-full bg-brand-primary text-white flex items-center justify-center">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </div>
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
                  ? "border-2 border-brand-primary bg-indigo-50/70 shadow-soft"
                  : "border-2 border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60"
              }`}
            >
              <div
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  selectedMode === "EXAM"
                    ? "bg-brand-primary text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                <Clock className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>

              <div className="flex-1 min-w-0">
                <span className="text-sm sm:text-base font-bold text-slate-900 block leading-tight">
                  Exam Mode (পরীক্ষা)
                </span>
                <p className="text-xs text-slate-500 mt-1 leading-snug">
                  Strict timed simulation with negative marking, official scorecards &amp; state ranks
                </p>
              </div>

              <div className="shrink-0">
                {selectedMode === "EXAM" ? (
                  <div className="w-5 h-5 rounded-full bg-brand-primary text-white flex items-center justify-center">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </div>
                ) : (
                  <div className="w-5 h-5 rounded-full border-2 border-slate-300" />
                )}
              </div>
            </button>
          </div>
        </div>

        {/* ── Guest Limit Wall Banner ───────────────────────────────────────── */}
        {isGuestBlocked && (
          <div className="p-3.5 bg-gradient-to-r from-amber-500 via-amber-500 to-orange-400 text-white rounded-xl shadow-soft space-y-1 border border-amber-300 text-left">
            <div className="flex items-center gap-2 font-black text-xs sm:text-sm">
              <Sparkles className="w-4 h-4 text-amber-200 shrink-0" />
              <span>1 Free Guest Mock Completed</span>
            </div>
            <p className="text-[11px] text-amber-100 leading-relaxed">
              You&apos;ve used your free guest attempt! Sign up now to claim your <strong>20 Free Mock Credits</strong>, save all answers, and record your official Bengal Rank.
            </p>
          </div>
        )}

        {/* ── 6. Dynamic Start Button (Start Mock Exam vs Start Practice) ──── */}
        <button
          data-testid="start-guest-drill-btn"
          type="button"
          onClick={
            isGuestBlocked
              ? () => router.push(`/signup?reason=guest_limit&redirect=/exam/${examId}`)
              : onStartSession
          }
          disabled={isLaunching}
          className={`w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold text-sm sm:text-base transition-all text-center leading-snug shadow-md active:scale-[0.98] cursor-pointer text-white min-h-[44px] ${
            isGuestBlocked
              ? "bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 shadow-md"
              : "bg-brand-primary hover:bg-brand-primary-dark shadow-brand-primary/20"
          } disabled:opacity-50 disabled:cursor-not-allowed`}
        >
          {isLaunching ? (
            <span>Starting session...</span>
          ) : isGuestBlocked ? (
            <>
              <Coins className="w-4 h-4 sm:w-5 sm:h-5 text-amber-200 shrink-0" />
              <span>Sign Up to Continue (20 Free Credits)</span>
            </>
          ) : selectedMode === "EXAM" ? (
            <>
              <Clock className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span className="flex items-center justify-center gap-1.5">
                <span>Start Mock Exam</span>
                <span className="font-normal opacity-90 text-xs sm:text-sm font-bengali">
                  (পরীক্ষা শুরু করুন)
                </span>
              </span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span className="flex items-center justify-center gap-1.5">
                <span>Start Practice</span>
                <span className="font-normal opacity-90 text-xs sm:text-sm font-bengali">
                  (অনুশীলন শুরু করুন)
                </span>
              </span>
            </>
          )}
        </button>

        {/* ── 7. Account Status Helper ──────────────────────────────────────── */}
        {isAuth ? (
          <div className="flex items-center justify-center space-x-1.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg py-1.5 px-3">
            <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>Signed in — score &amp; rank will be recorded to your profile.</span>
          </div>
        ) : (
          <div className="space-y-1.5 text-center">
            <button
              type="button"
              className="w-full text-xs font-semibold py-1.5 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors cursor-pointer"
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
