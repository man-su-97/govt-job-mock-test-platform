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
  Tag,
} from "lucide-react";
import { ExamListItem } from "@/types";

const UPPERCASE_ACRONYMS = new Set([
  "WBCS",
  "WBPSC",
  "WBPRB",
  "WBP",
  "GK",
  "GS",
  "SI",
  "ASI",
  "PYQ",
  "PYQS",
  "SSC",
  "CGL",
  "CHSL",
  "MTS",
  "RRB",
  "NTPC",
  "PSC",
  "MCQ",
  "MCQS",
  "ICDS",
  "UPSC",
  "TET",
  "PT",
  "II",
  "III",
  "IV",
  "VI",
  "VII",
  "VIII",
  "IX",
  "XI",
  "XII",
]);

const MINOR_TITLE_WORDS = new Set([
  "of",
  "and",
  "in",
  "on",
  "at",
  "to",
  "for",
  "by",
  "the",
  "a",
  "an",
  "with",
  "or",
]);

function normalizeAllCapsTitle(title: string): string {
  // Only transform when the string contains uppercase ASCII letters and zero lowercase ASCII letters
  if (!/[A-Z]/.test(title) || /[a-z]/.test(title)) {
    return title;
  }

  return title
    .split(/\s+/)
    .map((token, idx) => {
      const match = token.match(/^([^A-Za-z0-9]*)([A-Za-z0-9-]+)([^A-Za-z0-9]*)$/);
      if (!match) return token;
      const [, prefix, core, suffix] = match;

      const formatSegment = (seg: string, segIdx: number): string => {
        const upper = seg.toUpperCase();
        if (upper === "PYQS") return "PYQs";
        if (upper === "MCQS") return "MCQs";
        if (UPPERCASE_ACRONYMS.has(upper)) return upper;

        const lower = seg.toLowerCase();
        if (idx > 0 && segIdx === 0 && MINOR_TITLE_WORDS.has(lower)) {
          return lower;
        }
        return lower.charAt(0).toUpperCase() + lower.slice(1);
      };

      const formattedCore = core
        .split("-")
        .map((seg, segIdx) => formatSegment(seg, segIdx))
        .join("-");

      return `${prefix}${formattedCore}${suffix}`;
    })
    .join(" ");
}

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

  // Avoid duplicating "Math:" or "${subject}:" at the start of the card title when topic/subject badge already displays it
  const cleanTitleEn = React.useMemo(() => {
    const raw = (exam.title_en || "").trim();
    if (!raw) return "";
    let t = raw;
    if (exam.subject) {
      const escapedSubject = exam.subject.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const subjectPrefix = new RegExp(`^${escapedSubject}\\s*:\\s*`, "i");
      t = t.replace(subjectPrefix, "");
    }
    if (exam.subject || /^(Math|Mathematics|English|Reasoning|GK|General Studies)\b/i.test(headerTaxonomy)) {
      t = t.replace(/^(Math|Mathematics|English|Reasoning|GK|General Studies)\s*:\s*/i, "");
    }
    const stripped = t.trim() || raw;
    return normalizeAllCapsTitle(stripped);
  }, [exam.title_en, exam.subject, headerTaxonomy]);

  const cleanTitleBn = React.useMemo(() => {
    let t = exam.title_bn || "";
    t = t.replace(/^(গণিত|ইংরেজি|রিজনিং|জিকে|সাধারণ জ্ঞান)\s*:\s*/i, "");
    return t.trim();
  }, [exam.title_bn]);

  return (
    <div
      data-testid={`exam-card-${exam.id}`}
      className={`relative h-full flex flex-col justify-between p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 hover:border-indigo-300 shadow-sm select-none transition-all duration-200 hover:shadow-md group ${className}`}
    >
      {/* ── Content Area (Flexible Vertical Layout) ───────────────────────── */}
      <div className="relative z-10 flex-1 flex flex-col">
        {/* 1. Standardized Badge Row (Flexible wrap with shrink-0 so no badge text or icon ever clips) */}
        <div className="flex flex-wrap items-center gap-1.5 min-h-[26px]">
          {/* Header Taxonomy Badge (Clickable Topic / Subject Pill) */}
          {exam.chapter ? (
            <Link
              href={`/exams?topic=${encodeURIComponent(exam.chapter)}${
                exam.subject ? `&subject=${encodeURIComponent(exam.subject)}` : ""
              }`}
              onClick={(e) => e.stopPropagation()}
              data-testid="exam-card-header"
              className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold leading-none tracking-wide text-slate-700 bg-slate-100 border border-slate-200 hover:border-indigo-400 hover:text-indigo-700 hover:bg-indigo-50 max-w-[170px] sm:max-w-[240px] truncate transition-colors cursor-pointer group/pill shrink-0"
              title={`Topic: ${headerTaxonomy} — Click to view all tests`}
            >
              <Tag className="w-3 h-3 mr-1 text-slate-400 group-hover/pill:text-indigo-600 shrink-0" />
              <span className="truncate">{headerTaxonomy}</span>
            </Link>
          ) : exam.subject ? (
            <Link
              href={`/exams?subject=${encodeURIComponent(exam.subject)}`}
              onClick={(e) => e.stopPropagation()}
              data-testid="exam-card-header"
              className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold leading-none tracking-wide text-slate-700 bg-slate-100 border border-slate-200 hover:border-indigo-400 hover:text-indigo-700 hover:bg-indigo-50 max-w-[170px] sm:max-w-[240px] truncate transition-colors cursor-pointer group/pill shrink-0"
              title={`Subject: ${exam.subject} — Click to view all tests`}
            >
              <Tag className="w-3 h-3 mr-1 text-slate-400 group-hover/pill:text-indigo-600 shrink-0" />
              <span className="truncate">{headerTaxonomy}</span>
            </Link>
          ) : (
            <span
              data-testid="exam-card-header"
              className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold leading-none tracking-wide text-slate-700 bg-slate-100 border border-slate-200 max-w-[170px] sm:max-w-[240px] truncate shrink-0"
              title={headerTaxonomy}
            >
              {headerTaxonomy}
            </span>
          )}

          {/* Difficulty / Format Level Badge */}
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold leading-none tracking-wide border shrink-0 ${
              isDrill
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-indigo-50 text-indigo-700 border-indigo-200"
            }`}
          >
            {isDrill ? (
              <Sparkles className="w-3 h-3 text-emerald-600 shrink-0" />
            ) : (
              <Shield className="w-3 h-3 text-indigo-600 shrink-0" />
            )}
            <span>{levelLabel}</span>
          </span>

          {/* Pricing Status Badge: Distinct FREE vs PAID */}
          {exam.is_free ? (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-black leading-none tracking-wider uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 shadow-sm shrink-0 ml-auto">
              FREE
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black leading-none tracking-wider uppercase text-amber-800 bg-amber-50 border border-amber-200 shadow-sm shrink-0 ml-auto">
              <Coins className="w-3 h-3 text-amber-600 shrink-0" />
              <span>1 CREDIT</span>
            </span>
          )}
        </div>

        {/* 2. Dark Slate Title & Bilingual Bengali Representation */}
        <div className="mt-3.5 sm:mt-4 flex-1 flex flex-col justify-start">
          <Link href={targetHref} className="block group-hover:text-indigo-600 transition-colors">
            <h3
              data-testid="exam-card-title"
              className="text-base sm:text-lg font-bold text-slate-900 leading-snug tracking-tight line-clamp-2 min-h-[2.5rem] sm:min-h-[3rem]"
            >
              {cleanTitleEn}
            </h3>
          </Link>

          {/* Bengali Title / Subtitle with Proper Script Line-Height */}
          {cleanTitleBn && (
            <p
              className="mt-1 text-xs sm:text-sm font-medium text-slate-600 font-bengali leading-relaxed line-clamp-1 min-h-[1.25rem]"
              dir="ltr"
            >
              {cleanTitleBn}
            </p>
          )}

          {/* Optional Chapter/Topic context if not already in header */}
          {exam.chapter && !headerTaxonomy.includes(exam.chapter) && (
            <p className="mt-1 text-[11px] text-slate-500 font-medium">
              Topic: <strong className="text-slate-700 font-semibold">{exam.chapter}</strong>
            </p>
          )}

          {/* Optional English description fallback */}
          {exam.description_en && (
            <p className="mt-1.5 text-xs text-slate-500 leading-relaxed line-clamp-2">
              {exam.description_en}
            </p>
          )}
        </div>

        {/* 3. High-Contrast Clean Stats Strip (No redundant divider, clear spacing) */}
        <div className="mt-3 flex items-center gap-x-3.5 gap-y-1.5 flex-wrap text-xs text-slate-600 font-medium">
          {/* Questions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <BookOpen className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span><strong className="text-slate-900 font-bold">{exam.question_count}</strong> Questions</span>
          </div>

          {/* Duration */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span><strong className="text-slate-900 font-bold">{exam.duration_minutes}</strong> Mins</span>
          </div>

          {/* Total Marks */}
          {exam.total_marks > 0 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <Award className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span><strong className="text-slate-900 font-bold">{exam.total_marks}</strong> Marks</span>
            </div>
          )}

          {/* Negative Marking */}
          {isDrill ? (
            <div className="flex items-center gap-1 shrink-0 text-emerald-700 font-semibold text-[11px]">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>No Neg</span>
            </div>
          ) : exam.negative_marks_per_question > 0 ? (
            <div className="flex items-center gap-1 shrink-0 text-rose-700 font-semibold text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
              <span>-{exam.negative_marks_per_question} Neg</span>
            </div>
          ) : (
            <div className="flex items-center gap-1 shrink-0 text-slate-500 text-[11px]">
              <span>No Neg</span>
            </div>
          )}

          {/* Target Exam Suitability */}
          {primaryTarget && (
            <div
              data-testid="exam-suitability-container"
              className="flex items-center gap-1.5 shrink-0 text-slate-500 text-[11px]"
            >
              <Target className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span data-testid="exam-suitability-badge">Target: <strong className="text-slate-800 font-semibold">{primaryTarget}</strong></span>
            </div>
          )}
        </div>
      </div>

      {/* 4. Action Area (Solid Indigo #4F46E5 CTA Pinned at Bottom, Accessible 44px Touch-Target) */}
      <div className="relative z-10 mt-5 pt-0">
        <Link href={targetHref} className="block w-full">
          <button
            data-testid="start-mock-btn"
            type="button"
            className={`w-full active:scale-[0.98] text-white text-xs sm:text-sm font-bold min-h-[44px] px-5 py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 cursor-pointer ${
              isDrill
                ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20"
                : "bg-[#4F46E5] hover:bg-indigo-700 shadow-indigo-500/20"
            }`}
          >
            {isDrill ? (
              <>
                <Sparkles className="w-4 h-4 text-emerald-100 shrink-0" />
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
