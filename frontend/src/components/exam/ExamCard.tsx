"use client";

import React from "react";
import Link from "next/link";
import { Clock, FileText, Target, Award, ArrowRight } from "lucide-react";
import { ExamListItem } from "@/types";

export interface MockTestCardProps {
  exam: ExamListItem;
  className?: string;
}

export const MockTestCard: React.FC<MockTestCardProps> = ({
  exam,
  className = "",
}) => {
  // Build a concise category/subject taxonomy tag
  const headerTaxonomy =
    exam.subject && exam.chapter
      ? `${exam.subject}: ${exam.chapter}`
      : exam.chapter
      ? exam.chapter
      : exam.subject
      ? exam.subject
      : exam.category?.name_en || "Mock Exam";

  // Pick single primary target exam for clean teaser scan
  const rawTarget =
    exam.suitable_for && exam.suitable_for.length > 0
      ? exam.suitable_for[0]
      : exam.category?.name_en || null;

  const primaryTarget = rawTarget
    ? rawTarget.replace(/^Target:\s*/i, "")
    : null;

  const descriptionText =
    exam.description_en ||
    (exam.title_bn ? exam.title_bn : null) ||
    "Official syllabus full-length mock drill with standard negative marking and bilingual solution review.";

  return (
    <div
      data-testid={`exam-card-${exam.id}`}
      className={`relative h-full flex flex-col justify-between p-6 rounded-2xl bg-gradient-to-br from-slate-900 via-brand-primary-dark/85 to-slate-950 border border-brand-primary/30 shadow-soft overflow-hidden select-none transition-all duration-200 hover:shadow-xl hover:border-brand-primary/50 ${className}`}
    >
      {/* Ambient background glow for high-end EdTech feel */}
      <div className="absolute top-0 right-0 -mr-16 -mt-16 w-52 h-52 rounded-full bg-brand-primary/20 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 -mb-16 w-44 h-44 rounded-full bg-brand-primary-light/10 blur-3xl pointer-events-none" />

      {/* ── Content Area (Flexible Vertical Layout) ───────────────────────── */}
      <div className="relative z-10 flex-1 flex flex-col">
        {/* 1. Category Badge & Status Indicator Row */}
        <div className="flex items-center justify-between gap-2 min-h-[26px]">
          <span
            data-testid="exam-card-header"
            className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold leading-none tracking-wide text-brand-primary-light bg-brand-primary-dark/80 border border-brand-primary/40 backdrop-blur-xs"
          >
            {headerTaxonomy}
          </span>

          {exam.is_free && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold leading-none tracking-wider uppercase text-emerald-300 bg-emerald-500/20 border border-emerald-400/30 backdrop-blur-xs">
              FREE
            </span>
          )}
        </div>

        {/* 2. Title & Supporting Description (8px title-to-description gap) ─ */}
        <div className="mt-4 flex-1 flex flex-col justify-start">
          <h3
            data-testid="exam-card-title"
            className="text-lg sm:text-xl font-bold text-white leading-snug tracking-tight line-clamp-2"
          >
            {exam.title_en}
          </h3>

          <p className="mt-2 text-xs sm:text-sm font-normal text-slate-300 leading-relaxed line-clamp-2 font-bengali">
            {descriptionText}
          </p>
        </div>

        {/* 3. Relevant Test Metadata Teaser Row (16px gap to description) ─── */}
        <div className="mt-4 pt-4 border-t border-white/10 flex items-center gap-x-4 gap-y-2 flex-wrap text-xs text-slate-300 font-medium">
          <div className="flex items-center gap-1.5 shrink-0">
            <Clock className="w-4 h-4 text-brand-primary-light shrink-0" />
            <span>{exam.duration_minutes} Mins</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <FileText className="w-4 h-4 text-brand-primary-light shrink-0" />
            <span>{exam.question_count} MCQs</span>
          </div>

          {exam.total_marks > 0 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <Award className="w-4 h-4 text-brand-primary-light shrink-0" />
              <span>{exam.total_marks} Marks</span>
            </div>
          )}

          {primaryTarget && (
            <div
              data-testid="exam-suitability-container"
              className="flex items-center gap-1.5 shrink-0"
            >
              <Target className="w-4 h-4 text-brand-primary-light shrink-0" />
              <span data-testid="exam-suitability-badge">Target: {primaryTarget}</span>
            </div>
          )}
        </div>
      </div>

      {/* 4. Action Area (24px gap from metadata, horizontally aligned at bottom) */}
      <div className="relative z-10 mt-6 pt-0">
        <Link href={`/exam/${exam.id}`} className="block w-full">
          <button
            data-testid="start-mock-btn"
            type="button"
            className="w-full bg-brand-primary hover:bg-brand-primary-dark active:bg-brand-primary-dark active:scale-[0.98] text-white text-sm font-semibold min-h-[48px] sm:min-h-[44px] px-6 py-2.5 rounded-xl border border-indigo-400/30 flex items-center justify-center gap-2 shadow-md shadow-brand-primary/20 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
          >
            <span>Enter Exam</span>
            <ArrowRight className="w-4 h-4 stroke-[2.5] shrink-0" />
          </button>
        </Link>
      </div>
    </div>
  );
};

export const ExamCard = MockTestCard;
export type ExamCardProps = MockTestCardProps;
export default MockTestCard;
