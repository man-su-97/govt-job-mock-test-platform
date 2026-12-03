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
import { useLanguage } from "@/context/LanguageContext";
import { translateSubject } from "@/i18n/translations";
import { ShareExamButton } from "@/components/exam/ShareExamButton";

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
  const { lang, t, pickLang } = useLanguage();

  const isDrill =
    explicitIsDrill !== undefined
      ? explicitIsDrill
      : exam.exam_type === "TOPIC_PRACTICE";

  const firstCategoryObj =
    exam.categories && exam.categories.length > 0
      ? exam.categories[0]
      : exam.category || null;

  const firstCategoryName = firstCategoryObj
    ? pickLang(firstCategoryObj.name_en, firstCategoryObj.name_bn)
    : null;

  const displaySubject = exam.subject ? translateSubject(exam.subject, lang) : null;

  // Build a concise single-language category/subject taxonomy tag
  const headerTaxonomy =
    displaySubject && exam.chapter
      ? `${displaySubject}: ${exam.chapter}`
      : exam.chapter
      ? exam.chapter
      : displaySubject
      ? displaySubject
      : firstCategoryName || t("card.mockExam");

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
    ? t("card.practiceBadge")
    : exam.exam_type === "FULL_MOCK"
    ? t("card.mockBadge")
    : t("card.stateLevel");

  const targetHref = `/exam/${exam.id}${isDrill ? "?mode=PRACTICE" : "?mode=EXAM"}`;

  // Avoid duplicating "Math:" or "${subject}:" at the start of the card title when topic/subject badge already displays it
  const cleanTitleEn = React.useMemo(() => {
    const raw = (exam.title_en || "").trim();
    if (!raw) return "";
    let tTitle = raw;
    if (exam.subject) {
      const escapedSubject = exam.subject.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const subjectPrefix = new RegExp(`^${escapedSubject}\\s*:\\s*`, "i");
      tTitle = tTitle.replace(subjectPrefix, "");
    }
    if (exam.subject || /^(Math|Mathematics|English|Reasoning|GK|General Studies)\b/i.test(headerTaxonomy)) {
      tTitle = tTitle.replace(/^(Math|Mathematics|English|Reasoning|GK|General Studies)\s*:\s*/i, "");
    }
    const stripped = tTitle.trim() || raw;
    return normalizeAllCapsTitle(stripped);
  }, [exam.title_en, exam.subject, headerTaxonomy]);

  const cleanTitleBn = React.useMemo(() => {
    let tTitle = exam.title_bn || "";
    tTitle = tTitle.replace(/^(গণিত|ইংরেজি|রিজনিং|জিকে|সাধারণ জ্ঞান)\s*:\s*/i, "");
    return tTitle.trim();
  }, [exam.title_bn]);

  const displayTitle = pickLang(cleanTitleEn, cleanTitleBn || exam.title_bn);
  const displayDescription = pickLang(exam.description_en, exam.description_bn);

  return (
    <div
      data-testid={`exam-card-${exam.id}`}
      className={`relative h-auto md:h-full min-h-0 md:min-h-[260px] flex flex-col justify-between p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 border-t-4 ${
        isDrill ? "border-t-emerald-500" : "border-t-indigo-600"
      } hover:border-indigo-300 shadow-sm hover:shadow-md hover:-translate-y-0.5 select-none transition-all duration-200 group ${className}`}
    >
      {/* ── Content Area (Flexible Vertical Layout) ───────────────────────── */}
      <div className="relative z-10 flex-1 flex flex-col">
        {/* 1. Single-Line Header Row: Topic + Format on left, FREE/Credit pinned right */}
        <div className="flex items-center justify-between gap-2 min-h-[26px]">
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            {/* Header Taxonomy Badge (Clickable Topic / Subject Pill) */}
            {exam.chapter ? (
              <Link
                href={`/exams?topic=${encodeURIComponent(exam.chapter)}${
                  exam.subject ? `&subject=${encodeURIComponent(exam.subject)}` : ""
                }`}
                onClick={(e) => e.stopPropagation()}
                data-testid="exam-card-header"
                className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold leading-none tracking-wide text-slate-700 bg-slate-100 border border-slate-200 hover:border-indigo-400 hover:text-indigo-700 hover:bg-indigo-50 min-w-0 max-w-full truncate transition-colors cursor-pointer group/pill shrink"
                title={headerTaxonomy}
              >
                <Tag className="w-3 h-3 mr-1 text-slate-400 group-hover/pill:text-indigo-600 shrink-0" />
                <span className="truncate">{headerTaxonomy}</span>
              </Link>
            ) : exam.subject ? (
              <Link
                href={`/exams?subject=${encodeURIComponent(exam.subject)}`}
                onClick={(e) => e.stopPropagation()}
                data-testid="exam-card-header"
                className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold leading-none tracking-wide text-slate-700 bg-slate-100 border border-slate-200 hover:border-indigo-400 hover:text-indigo-700 hover:bg-indigo-50 min-w-0 max-w-full truncate transition-colors cursor-pointer group/pill shrink"
                title={headerTaxonomy}
              >
                <Tag className="w-3 h-3 mr-1 text-slate-400 group-hover/pill:text-indigo-600 shrink-0" />
                <span className="truncate">{headerTaxonomy}</span>
              </Link>
            ) : (
              <span
                data-testid="exam-card-header"
                className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold leading-none tracking-wide text-slate-700 bg-slate-100 border border-slate-200 min-w-0 max-w-full truncate shrink"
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
          </div>

          {/* Pricing Status Badge + Share Action pinned right */}
          <div className="flex items-center gap-1.5 shrink-0">
            {exam.is_free ? (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-black leading-none tracking-wider uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 shadow-sm shrink-0">
                {t("card.free")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black leading-none tracking-wider uppercase text-amber-800 bg-amber-50 border border-amber-200 shadow-sm shrink-0">
                <Coins className="w-3 h-3 text-amber-600 shrink-0" />
                <span>{t("card.oneCredit")}</span>
              </span>
            )}
            <ShareExamButton
              variant="icon"
              examId={exam.id}
              title={displayTitle}
              questionsCount={exam.question_count}
              durationMinutes={exam.duration_minutes}
              totalMarks={exam.total_marks}
              lang={lang}
            />
          </div>
        </div>

        {/* 2. Single-Language Card Title & Optional Description */}
        <div className="mt-3.5 sm:mt-4 mb-4 flex flex-col justify-start">
          <Link href={targetHref} className="block group-hover:text-indigo-600 transition-colors">
            <h3
              data-testid="exam-card-title"
              className={`text-base sm:text-lg font-bold text-slate-900 leading-snug tracking-tight line-clamp-2 min-h-0 md:min-h-[3rem] ${
                lang === "bn" ? "font-bengali" : ""
              }`}
            >
              {displayTitle}
            </h3>
          </Link>

          {/* Single-language description */}
          {displayDescription && (
            <p className="mt-1.5 text-xs text-slate-500 leading-relaxed line-clamp-2">
              {displayDescription}
            </p>
          )}
        </div>

        {/* 3. Structured Spec Container anchored above CTA */}
        <div className="mt-auto rounded-xl bg-slate-50/90 border border-slate-100 p-3 flex items-center gap-x-3.5 gap-y-2 flex-wrap text-xs text-slate-600 font-medium">
          {/* Questions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <BookOpen className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span>
              <strong className="text-slate-900 font-bold">{exam.question_count}</strong>{" "}
              {t("card.questions")}
            </span>
          </div>

          {/* Duration */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span>
              <strong className="text-slate-900 font-bold">{exam.duration_minutes}</strong>{" "}
              {t("card.mins")}
            </span>
          </div>

          {/* Total Marks */}
          {exam.total_marks > 0 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <Award className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>
                <strong className="text-slate-900 font-bold">{exam.total_marks}</strong>{" "}
                {t("card.marks")}
              </span>
            </div>
          )}

          {/* Negative Marking */}
          {isDrill ? (
            <div className="flex items-center gap-1 shrink-0 text-emerald-700 font-semibold text-[11px]">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>{t("card.noNeg")}</span>
            </div>
          ) : exam.negative_marks_per_question > 0 ? (
            <div className="flex items-center gap-1 shrink-0 text-rose-700 font-semibold text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
              <span>-{exam.negative_marks_per_question} {t("card.neg")}</span>
            </div>
          ) : (
            <div className="flex items-center gap-1 shrink-0 text-slate-500 text-[11px]">
              <span>{t("card.noNeg")}</span>
            </div>
          )}

          {/* Target Exam Suitability */}
          {primaryTarget && (
            <div
              data-testid="exam-suitability-container"
              className="flex items-center gap-1.5 shrink-0 text-slate-500 text-[11px]"
            >
              <Target className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span data-testid="exam-suitability-badge">
                {t("card.target")} <strong className="text-slate-800 font-semibold">{primaryTarget}</strong>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 4. Action Area */}
      <div className="relative z-10 mt-4 pt-0">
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
                <span>{t("card.startPractice")}</span>
              </>
            ) : (
              <>
                <span>{t("card.attemptMock")}</span>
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
