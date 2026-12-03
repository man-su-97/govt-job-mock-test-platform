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
import { SimulatorMode } from "@/stores/exam-store";
import { useLanguage } from "@/context/LanguageContext";
import { translateSubject } from "@/i18n/translations";
import { ShareExamButton } from "@/components/exam/ShareExamButton";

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
  const { lang, t, pickLang } = useLanguage();

  const isTopicDrill =
    examMeta?.exam_type === "TOPIC_PRACTICE" ||
    (examMeta?.duration_minutes !== undefined &&
      examMeta.duration_minutes <= 20 &&
      examMeta.exam_type !== "FULL_MOCK");
  const isPractice = selectedMode === "PRACTICE" || isTopicDrill;

  // Single source of truth for eligible examinations from database categories
  const rawCategories =
    examMeta?.categories && examMeta.categories.length > 0
      ? examMeta.categories
      : examMeta?.category
      ? [examMeta.category]
      : [];

  const eligibleExams: { id: string; label: string }[] =
    rawCategories.length > 0
      ? rawCategories.map((c, i) => ({
          id: c.id || c.slug || String(i),
          label: pickLang(c.name_en, c.name_bn) || t("card.mockExam"),
        }))
      : examMeta?.suitable_for && examMeta.suitable_for.length > 0
      ? examMeta.suitable_for.map((s, i) => ({
          id: String(i),
          label: s.replace(/^Target:\s*/i, ""),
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

  const displayTitle =
    pickLang(examMeta?.title_en, examMeta?.title_bn) || t("card.mockExam");

  return (
    <div className="w-full max-w-xl mx-auto px-4 py-4 sm:py-6 space-y-4 sm:space-y-5">
      {/* ── 1. Top Bar: Back, Share Pill & Exam Type Pill ────────────────── */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/exams"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-indigo-600 transition-colors py-1 px-2.5 rounded-lg hover:bg-slate-100"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t("prestart.backToMocks")}</span>
        </Link>
        <div className="flex items-center gap-2 shrink-0">
          <ShareExamButton
            variant="pill"
            examId={examId}
            title={displayTitle}
            questionsCount={typeof questionCount === "number" ? questionCount : examMeta?.question_count}
            durationMinutes={typeof durationMins === "number" ? durationMins : examMeta?.duration_minutes}
            totalMarks={examMeta?.total_marks}
            lang={lang}
          />
          <span
            className={`text-[11px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider border ${
              isTopicDrill
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-indigo-50 text-indigo-700 border-indigo-200"
            }`}
          >
            {isTopicDrill
              ? t("card.practiceDrill")
              : examMeta?.exam_type === "FULL_MOCK" || !examMeta?.exam_type
              ? t("card.fullMock")
              : examMeta.exam_type.replace(/_/g, " ")}
          </span>
        </div>
      </div>

      {/* ── Main Exam Lobby Card ───────────────────────────────────────────── */}
      <div className="bg-white border border-slate-200/90 shadow-sm rounded-2xl p-5 sm:p-7 space-y-5">
        {/* ── 2. Exam Title & Single-Language Header ──────────────────────── */}
        <div className="space-y-2 text-left">
          {/* Subject & Topic Badges */}
          <div className="flex flex-wrap items-center gap-1.5">
            {examMeta?.subject && (
              <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-100 uppercase tracking-wide">
                {translateSubject(examMeta.subject, lang)}
              </span>
            )}
            {examMeta?.chapter && (
              <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                {examMeta.chapter}
              </span>
            )}
            {examMeta?.is_free && (
              <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 uppercase tracking-wider">
                {t("card.free")}
              </span>
            )}
          </div>

          {/* Single-Language Title */}
          <h1
            className={`text-xl sm:text-2xl font-black text-slate-900 leading-snug tracking-tight ${
              lang === "bn" ? "font-bengali" : ""
            }`}
          >
            {displayTitle}
          </h1>

          {/* Target Examinations */}
          {eligibleExams.length > 0 && (
            <div className="pt-2 space-y-1.5">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>{t("prestart.targetExams")}</span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {eligibleExams.map((exam) => (
                  <span
                    key={exam.id}
                    className="inline-flex flex-wrap items-center gap-1 max-w-full px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50/80 text-indigo-950"
                  >
                    <span>{exam.label}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── 3. 3-Column Key Metrics Row ─────────────────────────────────── */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 text-center border-t border-slate-100 pt-4">
          <div className="p-3 rounded-xl bg-slate-50/80">
            <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 mb-0.5">
              <BookOpen className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>{t("prestart.questions")}</span>
            </div>
            <span className="text-base sm:text-lg font-black text-slate-900">
              {questionCount}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50/80">
            <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 mb-0.5">
              <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>{t("prestart.duration")}</span>
            </div>
            <span className="text-base sm:text-lg font-black text-slate-900">
              {durationMins}m
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50/80">
            <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 mb-0.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>{t("prestart.totalMarks")}</span>
            </div>
            <span className="text-base sm:text-lg font-black text-slate-900">
              {totalMarks}
            </span>
          </div>
        </div>

        {/* ── 4. Compact Marking Scheme & Simulator Strip ──────────────────── */}
        <div className="border-t border-slate-100 pt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="space-y-0.5">
            <span className="text-[11px] text-slate-500 block">{t("prestart.correct")}</span>
            <span className="font-bold text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>+{positiveMarks}</span>
            </span>
          </div>

          <div className="space-y-0.5">
            <span className="text-[11px] text-slate-500 block">{t("prestart.negative")}</span>
            <span className={`font-bold flex items-center gap-1 ${isPractice ? "text-slate-600" : "text-rose-600"}`}>
              <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${isPractice ? "text-slate-400" : "text-rose-500"}`} />
              <span>{isPractice ? t("prestart.nonePractice") : `-${negativeMarks}`}</span>
            </span>
          </div>

          <div className="space-y-0.5">
            <span className="text-[11px] text-slate-500 block">{t("prestart.medium")}</span>
            <span className="font-bold text-slate-800 flex items-center gap-1">
              <Languages className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>{t("prestart.mediumValue")}</span>
            </span>
          </div>

          <div className="space-y-0.5">
            <span className="text-[11px] text-slate-500 block">{t("prestart.simulator")}</span>
            <span className="font-bold text-slate-800 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>{t("prestart.autosave")}</span>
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
                  {isPractice ? t("prestart.signedInPractice") : t("prestart.signedInExam")}
                </p>
                <p className="text-[11px] text-emerald-800">
                  {t("prestart.bilingualNote")}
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
                  <span>{t("prestart.launching")}</span>
                </span>
              ) : isPractice ? (
                <>
                  <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  <span>{t("prestart.startPractice")}</span>
                </>
              ) : (
                <>
                  <Clock className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  <span>{t("prestart.startOfficial")}</span>
                </>
              )}
            </button>

            {/* Subtle Mode Switch */}
            {!isTopicDrill && (
              <div className="text-center pt-0.5">
                {isPractice ? (
                  <button
                    type="button"
                    onClick={() => onSelectMode("EXAM")}
                    className="text-xs text-slate-500 hover:text-indigo-600 font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer py-1 px-2.5 rounded-lg hover:bg-slate-50"
                  >
                    <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>
                      {t("prestart.readyTimed")}{" "}
                      <strong className="text-indigo-600 underline">
                        {t("prestart.returnOfficial")}
                      </strong>
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectMode("PRACTICE")}
                    className="text-xs text-slate-500 hover:text-emerald-700 font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer py-1 px-2.5 rounded-lg hover:bg-slate-50"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>
                      {t("prestart.preferUntimed")}{" "}
                      <strong className="text-emerald-700 underline">
                        {t("prestart.switchPractice")}
                      </strong>
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          /* Unauthenticated State */
          <div className="border-t border-slate-100 pt-4">
            <div className="rounded-xl bg-gradient-to-r from-indigo-900 via-indigo-800 to-indigo-950 text-white p-4 sm:p-5 shadow-sm space-y-3.5">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-400 text-amber-950">
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span>{t("prestart.guestBadge")}</span>
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
                  {t("prestart.guestHeading")}
                </h3>
                <p className="text-xs text-indigo-100 leading-relaxed">
                  {t("prestart.guestBody")}
                </p>
              </div>

              <div className="space-y-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => router.push(`/signup?next=${encodeURIComponent(`/exam/${examId}`)}`)}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold text-xs sm:text-sm transition-all text-center leading-snug shadow-sm active:scale-[0.98] cursor-pointer text-white min-h-[46px] bg-[#4F46E5] hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <span>{t("prestart.signUpCta")}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => router.push(`/login?next=${encodeURIComponent(`/exam/${examId}`)}`)}
                  className="w-full text-xs font-semibold py-2 px-3 rounded-lg text-indigo-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>{t("prestart.alreadyAccount")}</span>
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
