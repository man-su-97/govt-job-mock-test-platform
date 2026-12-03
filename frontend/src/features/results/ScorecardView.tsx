"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle,
  XCircle,
  MinusCircle,
  Clock,
  Award,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Sparkles,
  Trophy,
  UserCheck,
  Languages,
  BookOpen,
  Bookmark,
  Target,
} from "lucide-react";
import { AttemptResultDetail } from "@/types";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { FormattedQuestionText } from "@/components/ui/FormattedQuestionText";
import { ConfettiCelebration } from "@/components/ui/ConfettiCelebration";
import { apiClient } from "@/lib/api-client";
import { ShareExamButton } from "@/components/exam/ShareExamButton";

export interface ScorecardViewProps {
  result: AttemptResultDetail;
  isGuest?: boolean;
}

export const ScorecardView: React.FC<ScorecardViewProps> = ({
  result,
  isGuest = false,
}) => {
  const router = useRouter();
  type FilterType = "ALL" | "INCORRECT" | "CORRECT" | "NOT_ANSWERED" | "MARKED_FOR_REVIEW";
  const [filter, setFilter] = useState<FilterType>("ALL");
  const [lang, setLang] = useState<"bn" | "en">("bn");

  // Determine whether this attempt is an unranked self-paced practice drill
  const isPractice = result.attempt_mode === "PRACTICE" || result.rank == null;

  // Track expanded question indices; auto-expand all INCORRECT questions on initial mount
  const [expandedIndices, setExpandedIndices] = useState<Set<number>>(new Set());

  useEffect(() => {
    // Auto-expand all questions answered incorrectly for immediate learning review
    const initialExpanded = new Set<number>();
    result.questions.forEach((q, idx) => {
      if (q.user_selected_option_id !== null && q.is_correct_selection === false) {
        initialExpanded.add(idx);
      }
    });
    // If no incorrect answers, expand the first question
    if (initialExpanded.size === 0 && result.questions.length > 0) {
      initialExpanded.add(0);
    }
    setExpandedIndices(initialExpanded);
  }, [result.questions]);

  const toggleExpand = (idx: number) => {
    setExpandedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
  };

  // Claim guest modal state
  const [isClaimModalOpen, setIsClaimModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"SIGNUP" | "LOGIN">("SIGNUP");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimSuccess, setClaimSuccess] = useState(false);

  const markedForReviewCount = result.questions.filter((q) => Boolean(q.is_marked_for_review)).length;
  const hasMarkedForReview = markedForReviewCount > 0;

  const filteredQuestions = result.questions.filter((q) => {
    const isAnswered = q.user_selected_option_id !== null;
    if (filter === "CORRECT") return isAnswered && q.is_correct_selection === true;
    if (filter === "INCORRECT") return isAnswered && q.is_correct_selection === false;
    if (filter === "NOT_ANSWERED") return !isAnswered;
    if (filter === "MARKED_FOR_REVIEW") return Boolean(q.is_marked_for_review);
    return true;
  });

  const minutesTaken = Math.floor(result.time_taken_seconds / 60);
  const secondsTaken = result.time_taken_seconds % 60;
  const isHighScore = result.accuracy_percentage >= 80;

  // Handle conversion: register/login and claim attempt
  const handleClaimAttempt = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsClaiming(true);
    setClaimError(null);

    try {
      if (authMode === "SIGNUP") {
        await apiClient.signup(email, password, fullName || "WB Aspirant");
      } else {
        await apiClient.login(email, password);
      }

      let payload = {
        exam_id: result.exam_id,
        time_taken_seconds: result.time_taken_seconds,
        answers: result.questions.map((q) => ({
          question_id: q.question_id,
          selected_option_id: q.user_selected_option_id,
        })),
      };

      if (typeof window !== "undefined") {
        const stored = sessionStorage.getItem(`wb_guest_payload_${result.attempt_id}`);
        if (stored) {
          try {
            payload = JSON.parse(stored);
          } catch {}
        }
      }

      await apiClient.claimGuestAttempt(payload);
      setClaimSuccess(true);
      setTimeout(() => {
        router.push("/profile");
      }, 1500);
    } catch (err: any) {
      setClaimError(err.message || "Failed to link attempt. Please check your credentials.");
      setIsClaiming(false);
    }
  };

  return (
    <div className="space-y-6 pb-24 pt-4 px-4 sm:px-6 md:px-8 w-full max-w-3xl mx-auto">
      {/* High-Score Confetti Burst (>= 80% accuracy) */}
      {isHighScore && <ConfettiCelebration durationMs={3500} />}

      {/* ── Top Header Navigation ─────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Link
            href="/dashboard"
            className="p-1 -ml-1 text-slate-600 hover:text-slate-900 touch-target"
            title="Back to Dashboard"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-base font-extrabold text-slate-900">
              Exam Scorecard &amp; Analysis
            </h1>
            <p className="text-xs text-slate-500 truncate max-w-[220px]">
              {lang === "bn" && result.exam_title_bn
                ? result.exam_title_bn
                : result.exam_title_en}
            </p>
          </div>
        </div>

        {/* Bilingual View Toggle */}
        <button
          onClick={() => setLang(lang === "en" ? "bn" : "en")}
          className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 bg-white border border-slate-200 px-2.5 py-1 rounded-md shadow-2xs min-h-[44px] hover:bg-slate-50 transition-colors"
        >
          <Languages className="w-3.5 h-3.5 text-slate-500" />
          <span>{lang === "en" ? "বাংলা" : "ENG"}</span>
        </button>
      </div>

      {/* ── Guest Conversion Hook Banner ─────────────────────────────────── */}
      {isGuest && (
        <div className="bg-gradient-to-r from-amber-500 to-amber-600 text-white rounded-2xl p-4 shadow-sm space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-100 flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5" /> {isPractice ? "Practice Drill Completed" : "Guest Mock Completed"}
              </span>
              <h2 className="text-sm font-extrabold text-white">
                Save Score &amp; Mistakes to My Profile
              </h2>
              <p className="text-xs text-amber-100 leading-snug">
                {isPractice
                  ? "Save your answers to your Mistakes Notebook and track your subject progress over time."
                  : "Track your All-Bengal rank, bookmark wrong answers to your Mistakes Notebook, and view progress over time."}
              </p>
            </div>
            <Sparkles className="w-8 h-8 text-amber-200 flex-shrink-0" />
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsClaimModalOpen(true)}
            className="w-full text-xs font-extrabold bg-white text-amber-900 hover:bg-amber-50 border-white min-h-[42px] shadow-2xs"
          >
            Save Attempt to My Profile →
          </Button>
        </div>
      )}

      {/* ── Hero Section (Dark Sleek Tablet Card) ─────────────────────────── */}
      <div
        data-testid="scorecard-hero"
        className="bg-slate-900 text-white rounded-3xl p-6 shadow-xl space-y-5 border border-slate-800 relative overflow-hidden"
      >
        {/* Subtle background glow */}
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 -ml-16 -mb-16 w-48 h-48 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Hero Top: Rank & Percentile Badge */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            {isPractice ? (
              <div
                data-testid="scorecard-practice-badge"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-950/80 border border-emerald-700/60 text-xs font-extrabold text-emerald-300"
              >
                <Target className="w-4 h-4 text-emerald-400" />
                <span>Practice Mode — Self-Paced Learning</span>
                <span className="text-emerald-500/60">·</span>
                <span className="text-emerald-400 font-medium">Unranked</span>
              </div>
            ) : (
              <div
                data-testid="scorecard-rank-badge"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-800/90 border border-slate-700/60 text-xs font-extrabold text-amber-300"
              >
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>
                  All-Bengal Rank #{result.rank || 1} of {result.total_candidates || 1}
                </span>
                {result.percentile != null && (
                  <>
                    <span className="text-slate-400">·</span>
                    <span className="text-emerald-400">
                      Top {result.percentile}%
                    </span>
                  </>
                )}
              </div>
            )}

            {isPractice ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800/90 border border-slate-700/60 text-xs font-semibold text-emerald-400">
                <span className="text-slate-400">Marking:</span>
                <span className="font-bold">+{Number(result.positive_marks_per_question ?? 1).toFixed(2)}</span>
                <span className="text-slate-500">/</span>
                <span className="font-bold text-emerald-400">0.00 (No Negative)</span>
              </div>
            ) : (
              (result.positive_marks_per_question != null || result.negative_marks_per_question != null) && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800/90 border border-slate-700/60 text-xs font-semibold text-slate-300">
                  <span className="text-slate-400">Marking:</span>
                  <span className="text-emerald-400 font-bold">
                    +{Number(result.positive_marks_per_question ?? 1).toFixed(2)}
                  </span>
                  <span className="text-slate-500">/</span>
                  <span className="text-rose-400 font-bold">
                    -{Number(result.negative_marks_per_question ?? 0).toFixed(2)}
                  </span>
                </div>
              )
            )}
          </div>

          <div className="text-[11px] text-slate-400 font-semibold">
            {result.submitted_at
              ? new Date(result.submitted_at).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "Completed"}
          </div>
        </div>

        {/* Hero Middle: Total Score & Accuracy Metrics */}
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider block">
              Total Score
            </span>
            <div className="flex items-baseline space-x-1.5 pt-1">
              <span className="text-4xl font-black text-emerald-400 tracking-tight">
                {result.score}
              </span>
              <span className="text-sm font-semibold text-slate-400">
                / {result.total_marks}
              </span>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider block">
              Accuracy
            </span>
            <div className="text-3xl font-black text-teal-300 pt-1">
              {result.accuracy_percentage}%
            </div>
          </div>
        </div>

        {/* Hero Bottom: 4-Column Responsive Metric Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 pt-1 text-center">
          <div className="bg-emerald-500/10 border border-emerald-500/20 p-2.5 rounded-2xl">
            <span className="block text-base font-black text-emerald-400">
              {result.correct_count}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300/80">
              Correct
            </span>
          </div>

          <div className="bg-rose-500/10 border border-rose-500/20 p-2.5 rounded-2xl">
            <span className="block text-base font-black text-rose-400">
              {result.incorrect_count}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-300/80">
              Incorrect
            </span>
          </div>

          <div className="bg-slate-800 border border-slate-700 p-2.5 rounded-2xl">
            <span className="block text-base font-black text-slate-300">
              {result.unattempted_count}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Not Answered
            </span>
          </div>

          <div className="bg-amber-500/10 border border-amber-500/20 p-2.5 rounded-2xl">
            <span className="block text-base font-black text-amber-300">
              {minutesTaken}m {secondsTaken}s
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300/80">
              Time Taken
            </span>
          </div>
        </div>
      </div>

      {/* ── Quick Action Row ──────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <ShareExamButton
          variant="challenge"
          examId={result.exam_id}
          title={
            lang === "bn" && result.exam_title_bn
              ? result.exam_title_bn
              : result.exam_title_en
          }
          questionsCount={result.total_questions}
          totalMarks={result.total_marks}
          scoreText={`${result.score} / ${result.total_marks}`}
          lang={lang}
          className="sm:flex-1"
        />
        <Link href={`/exam/${result.exam_id}`} className="sm:flex-1">
          <Button
            variant="outline"
            size="sm"
            className="w-full text-xs font-bold min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl border-slate-300 hover:bg-slate-100"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retake Exam / Drill</span>
          </Button>
        </Link>
        <Link href="/dashboard" className="sm:flex-1">
          <Button
            variant="secondary"
            size="sm"
            className="w-full text-xs font-bold min-h-[44px] rounded-xl bg-slate-900 text-white hover:bg-slate-800"
          >
            Back to Dashboard
          </Button>
        </Link>
      </div>

      {/* ── Mistakes Notebook & Solution Review ───────────────────────────── */}
      <div className="space-y-3.5 pt-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <BookOpen className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-extrabold text-slate-900">
              Mistakes Notebook &amp; Step-by-Step Solutions
            </h2>
          </div>
          <span className="text-xs font-semibold text-slate-500">
            {filteredQuestions.length} of {result.questions.length} questions
          </span>
        </div>

        {/* Filter Tabs */}
        <div className="flex space-x-1.5 overflow-x-auto no-scrollbar pb-1">
          {(
            [
              { id: "ALL", label: `All (${result.questions.length})` },
              { id: "INCORRECT", label: `Incorrect (${result.incorrect_count})` },
              { id: "CORRECT", label: `Correct (${result.correct_count})` },
              { id: "NOT_ANSWERED", label: `Not Answered (${result.unattempted_count})` },
              ...(hasMarkedForReview
                ? [{ id: "MARKED_FOR_REVIEW", label: `Marked for Review (${markedForReviewCount})` }]
                : []),
            ] as { id: FilterType; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors min-h-[38px] ${
                filter === tab.id
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Question Details List with Formulas ───────────────────────────── */}
      <div className="space-y-3.5">
        {filteredQuestions.map((q, idx) => {
          const isExpanded = expandedIndices.has(idx);
          const isAnswered = q.user_selected_option_id !== null;
          const isCorrect = isAnswered && q.is_correct_selection === true;
          const isIncorrect = isAnswered && q.is_correct_selection === false;
          const isNotAnswered = !isAnswered;
          const isMarkedForReview = Boolean(q.is_marked_for_review);

          const statusIcon = isCorrect ? (
            <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          ) : isIncorrect ? (
            <XCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
          ) : (
            <MinusCircle className="w-4 h-4 text-slate-400 flex-shrink-0" />
          );

          return (
            <Card key={q.question_id} className="p-4 space-y-3 shadow-2xs rounded-2xl border-slate-200">
              <div
                className="flex items-start justify-between cursor-pointer select-none"
                onClick={() => toggleExpand(idx)}
              >
                <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                  {statusIcon}
                  <span className="text-xs font-bold text-slate-900">
                    Question {q.order_index}
                  </span>
                  {isCorrect && (
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      CORRECT
                    </span>
                  )}
                  {isIncorrect && (
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-red-100 text-red-800">
                      INCORRECT
                    </span>
                  )}
                  {isNotAnswered && (
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      NOT ANSWERED
                    </span>
                  )}
                  {isMarkedForReview && (
                    <span className="inline-flex items-center text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                      <Bookmark className="w-3 h-3 text-amber-600 mr-1 flex-shrink-0" />
                      MARKED FOR REVIEW
                    </span>
                  )}
                </div>
                {isExpanded ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </div>

              {/* Statement with KaTeX rendering */}
              <div
                className={`text-sm text-slate-900 font-semibold ${
                  lang === "bn" ? "font-bengali leading-[1.68]" : "leading-relaxed"
                }`}
              >
                <FormattedQuestionText
                  text={lang === "bn" && q.statement_bn ? q.statement_bn : q.statement_en}
                />
              </div>

              {/* Options */}
              <div className="space-y-2 pt-1">
                {q.options.map((opt) => {
                  const isUserSelection = q.user_selected_option_id === opt.id;
                  const isOptionCorrect = Boolean(opt.is_correct);

                  let borderStyle = "border-slate-200 bg-white text-slate-800";
                  let badge = null;

                  if (isUserSelection && isOptionCorrect) {
                    borderStyle = "border-emerald-500 bg-emerald-50 text-emerald-950 font-bold";
                    badge = (
                      <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md ml-auto flex-shrink-0">
                        YOUR ANSWER · CORRECT
                      </span>
                    );
                  } else if (isUserSelection && !isOptionCorrect) {
                    borderStyle = "border-red-400 bg-red-50 text-red-950 font-bold";
                    badge = (
                      <span className="text-[10px] font-bold text-red-800 bg-red-100 px-2 py-0.5 rounded-md ml-auto flex-shrink-0">
                        YOUR ANSWER · INCORRECT
                      </span>
                    );
                  } else if (isOptionCorrect) {
                    borderStyle = "border-emerald-500 bg-emerald-50 text-emerald-950 font-bold";
                    badge = (
                      <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md ml-auto flex-shrink-0">
                        CORRECT ANSWER
                      </span>
                    );
                  }

                  return (
                    <div
                      key={opt.id}
                      className={`p-2.5 rounded-xl border text-xs flex items-center space-x-2.5 ${borderStyle}`}
                    >
                      <span className="font-black w-5 text-center flex-shrink-0">
                        {opt.option_key}.
                      </span>
                      <span className="flex-1 font-medium">
                        <FormattedQuestionText
                          text={lang === "bn" && opt.text_bn ? opt.text_bn : opt.text_en}
                        />
                      </span>
                      {badge}
                    </div>
                  );
                })}
              </div>

              {/* Step-by-Step Derivation & Explanation Container (Auto-Expanded for Mistakes) */}
              {isExpanded && (q.explanation_en || q.explanation_bn) && (
                <div
                  data-testid="solution-container"
                  className="mt-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2 animate-in fade-in duration-150"
                >
                  <div className="flex items-center space-x-1.5 text-slate-800 font-bold">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>
                      {lang === "bn"
                        ? "ধাপে ধাপে সমাধান:"
                        : "Step-by-Step Explanation & Derivation:"}
                    </span>
                  </div>
                  <div className="text-slate-700 whitespace-pre-line leading-relaxed font-medium">
                    <FormattedQuestionText
                      text={lang === "bn" && q.explanation_bn ? q.explanation_bn : q.explanation_en}
                    />
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* ── Guest Claim Modal ─────────────────────────────────────────────── */}
      {isClaimModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center space-x-2">
                <UserCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="text-sm font-extrabold text-slate-900">
                  {authMode === "SIGNUP" ? "Create Free Aspirant Account" : "Sign In to Record Score"}
                </h3>
              </div>
              <button
                onClick={() => setIsClaimModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                ✕
              </button>
            </div>

            {claimSuccess ? (
              <div className="py-6 text-center space-y-2">
                <CheckCircle className="w-10 h-10 text-emerald-600 mx-auto animate-bounce" />
                <h4 className="text-sm font-bold text-slate-900">Attempt Successfully Linked!</h4>
                <p className="text-xs text-slate-500">Redirecting to your student profile...</p>
              </div>
            ) : (
              <form onSubmit={handleClaimAttempt} className="space-y-3">
                <p className="text-xs text-slate-500 leading-snug">
                  {isPractice
                    ? `Save your ${result.score} score, track your progress, and store questions in your Mistakes Notebook.`
                    : `Save your ${result.score} score, unlock your All-Bengal ranking, and store questions in your Mistakes Notebook.`}
                </p>

                {authMode === "SIGNUP" && (
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Sourav Mondal"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="aspirant@wbpsc.in"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="At least 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                {claimError && (
                  <p className="text-xs text-red-600 bg-red-50 p-2 rounded border border-red-200">
                    {claimError}
                  </p>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  isLoading={isClaiming}
                  className="w-full text-xs font-extrabold min-h-[44px] bg-emerald-600 hover:bg-emerald-700 shadow-sm"
                >
                  {authMode === "SIGNUP" ? "Register & Save to Profile" : "Sign In & Save to Profile"}
                </Button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => setAuthMode(authMode === "SIGNUP" ? "LOGIN" : "SIGNUP")}
                    className="text-xs font-bold text-emerald-600 hover:text-emerald-800"
                  >
                    {authMode === "SIGNUP"
                      ? "Already have an account? Sign In"
                      : "New aspirant? Create account"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
