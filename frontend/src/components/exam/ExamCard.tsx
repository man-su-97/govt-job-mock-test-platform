"use client";

import React from "react";
import Link from "next/link";
import {
  Clock,
  BookOpen,
  Award,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Target,
  Coins,
  Shield,
} from "lucide-react";
import { ExamListItem } from "@/types";

export interface MockTestCardProps {
  exam: ExamListItem;
  className?: string;
  isDrill?: boolean;
}

export const MockTestCard: React.FC<MockTestCardProps> = ({
  exam,
  className = "",
  isDrill: explicitIsDrill,
}) => {
  const isDrill =
    explicitIsDrill !== undefined
      ? explicitIsDrill
      : exam.exam_type === "TOPIC_PRACTICE";

  const firstCategoryName =
    exam.categories && exam.categories.length > 0
      ? exam.categories[0].name_en
      : exam.category?.name_en || null;

  // Build a concise category/subject taxonomy tag
  const headerTaxonomy =
    exam.subject && exam.chapter
      ? `${exam.subject}: ${exam.chapter}`
      : exam.chapter
      ? exam.chapter
      : exam.subject
      ? exam.subject
      : firstCategoryName || "Mock Exam";

  // Pick single primary target exam for clean teaser scan
  const rawTarget =
    exam.suitable_for && exam.suitable_for.length > 0
      ? exam.suitable_for[0]
      : firstCategoryName;

  const primaryTarget = rawTarget
    ? rawTarget.replace(/^Target:\s*/i, "")
    : null;

  // Level / Difficulty Label
  const levelLabel = isDrill
    ? "Practice Drill"
    : exam.exam_type === "FULL_MOCK"
    ? "Full Mock"
    : "State Level";

  const targetHref = `/exam/${exam.id}${isDrill ? "?mode=PRACTICE" : "?mode=EXAM"}`;

  return (
    <div
      data-testid={`exam-card-${exam.id}`}
      className={`relative h-full flex flex-col justify-between p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-slate-900 via-brand-primary-dark/85 to-slate-950 border border-brand-primary/30 shadow-soft overflow-hidden select-none transition-all duration-200 hover:shadow-xl hover:border-brand-primary/50 group ${className}`}
    >
      {/* Ambient background glow for high-end EdTech feel */}
      <div className="absolute top-0 right-0 -mr-16 -mt-16 w-52 h-52 rounded-full bg-brand-primary/20 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 -mb-16 w-44 h-44 rounded-full bg-brand-primary-light/10 blur-3xl pointer-events-none" />

      {/* ── Content Area (Flexible Vertical Layout) ───────────────────────── */}
      <div className="relative z-10 flex-1 flex flex-col">
        {/* 1. Category Badge, Level Indicator & FREE/PAID Status Row */}
        <div className="flex items-center justify-between gap-2 flex-wrap min-h-[26px]">
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Header Taxonomy Badge (e2e selector test-id preserved) */}
            <span
              data-testid="exam-card-header"
              className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold leading-none tracking-wide text-brand-primary-light bg-brand-primary-dark/80 border border-brand-primary/40 backdrop-blur-xs max-w-[190px] sm:max-w-[240px] truncate"
              title={headerTaxonomy}
            >
              {headerTaxonomy}
            </span>

            {/* Difficulty / Format Level Badge */}
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold leading-none tracking-wide border backdrop-blur-xs ${
                isDrill
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/30"
                  : "bg-indigo-500/15 text-indigo-200 border-indigo-400/30"
              }`}
            >
              {isDrill ? (
                <Sparkles className="w-2.5 h-2.5 text-emerald-300 shrink-0" />
              ) : (
                <Shield className="w-2.5 h-2.5 text-indigo-300 shrink-0" />
              )}
              <span>{levelLabel}</span>
            </span>
          </div>

          {/* Pricing Status Badge: Distinct FREE vs PAID */}
          {exam.is_free ? (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-black leading-none tracking-wider uppercase text-emerald-300 bg-emerald-500/20 border border-emerald-400/30 backdrop-blur-xs shadow-2xs shrink-0">
              FREE
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black leading-none tracking-wider uppercase text-amber-300 bg-amber-500/20 border border-amber-400/30 backdrop-blur-xs shadow-2xs shrink-0">
              <Coins className="w-3 h-3 text-amber-300 shrink-0" />
              <span>1 CREDIT</span>
            </span>
          )}
        </div>

        {/* 2. Title & Bilingual Bengali Representation */}
        <div className="mt-3.5 sm:mt-4 flex-1 flex flex-col justify-start">
          <Link href={targetHref} className="block group-hover:text-indigo-200 transition-colors">
            <h3
              data-testid="exam-card-title"
              className="text-base sm:text-lg font-bold text-white leading-snug tracking-tight line-clamp-2"
            >
              {exam.title_en}
            </h3>
          </Link>

          {/* Bengali Title / Subtitle with Proper Script Line-Height */}
          {exam.title_bn && (
            <p
              className="mt-1 text-xs sm:text-sm font-medium text-slate-300/90 font-bengali leading-relaxed line-clamp-1"
              dir="ltr"
            >
              {exam.title_bn}
            </p>
          )}

          {/* Optional Chapter/Topic context if not already in header */}
          {exam.chapter && !headerTaxonomy.includes(exam.chapter) && (
            <p className="mt-1 text-[11px] text-slate-400 font-medium">
              Topic: <strong className="text-slate-200 font-semibold">{exam.chapter}</strong>
            </p>
          )}

          {/* Optional English description fallback */}
          {exam.description_en && (
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed line-clamp-2">
              {exam.description_en}
            </p>
          )}
        </div>

        {/* 3. Test Metadata Row (Questions, Duration, Marks, Neg Marking, Target) */}
        <div className="mt-4 pt-3.5 border-t border-white/10 flex items-center gap-x-4 gap-y-2 flex-wrap text-xs text-slate-300 font-medium">
          {/* Questions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <BookOpen className="w-3.5 h-3.5 text-brand-primary-light shrink-0" />
            <span>{exam.question_count} Questions</span>
          </div>

          {/* Duration */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Clock className="w-3.5 h-3.5 text-brand-primary-light shrink-0" />
            <span>{exam.duration_minutes} Mins</span>
          </div>

          {/* Total Marks */}
          {exam.total_marks > 0 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <Award className="w-3.5 h-3.5 text-brand-primary-light shrink-0" />
              <span>{exam.total_marks} Marks</span>
            </div>
          )}

          {/* Negative Marking */}
          {isDrill ? (
            <div className="flex items-center gap-1 shrink-0 text-emerald-400 font-semibold text-[11px]">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>No Negative</span>
            </div>
          ) : exam.negative_marks_per_question > 0 ? (
            <div className="flex items-center gap-1 shrink-0 text-rose-300/90 font-semibold text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
              <span>-{exam.negative_marks_per_question} Neg</span>
            </div>
          ) : (
            <div className="flex items-center gap-1 shrink-0 text-slate-400 text-[11px]">
              <span>No Neg</span>
            </div>
          )}

          {/* Target Exam Suitability (e2e test-id preserved) */}
          {primaryTarget && (
            <div
              data-testid="exam-suitability-container"
              className="flex items-center gap-1.5 shrink-0 text-slate-400 text-[11px]"
            >
              <Target className="w-3.5 h-3.5 text-brand-primary-light shrink-0" />
              <span data-testid="exam-suitability-badge">Target: {primaryTarget}</span>
            </div>
          )}
        </div>
      </div>

      {/* 4. Action Area (CTA Pinned at Bottom, Accessible 44px Touch-Target) */}
      <div className="relative z-10 mt-5 pt-0">
        <Link href={targetHref} className="block w-full">
          <button
            data-testid="start-mock-btn"
            type="button"
            className={`w-full active:scale-[0.98] text-white text-xs sm:text-sm font-bold min-h-[44px] px-5 py-2.5 rounded-xl border flex items-center justify-center gap-2 shadow-md transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 cursor-pointer ${
              isDrill
                ? "bg-emerald-600 hover:bg-emerald-700 border-emerald-400/30 shadow-emerald-950/20"
                : "bg-brand-primary hover:bg-brand-primary-dark border-indigo-400/30 shadow-brand-primary/20"
            }`}
          >
            {isDrill ? (
              <>
                <Sparkles className="w-4 h-4 text-emerald-200 shrink-0" />
                <span>Start Practice Drill (অনুশীলন)</span>
              </>
            ) : (
              <>
                <span>Attempt Mock Test (পরীক্ষা)</span>
                <ArrowRight className="w-4 h-4 stroke-[2.5] shrink-0 transition-transform group-hover:translate-x-0.5" />
              </>
            )}
          </button>
        </Link>
      </div>
    </div>
  );
};

export const ExamCard = MockTestCard;
export type ExamCardProps = MockTestCardProps;
export default MockTestCard;
