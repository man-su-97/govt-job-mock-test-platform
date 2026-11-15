import React, { useState } from "react";
import {
  Bookmark,
  RotateCcw,
  Languages,
  CheckCircle2,
  XCircle,
  Sparkles,
  HelpCircle,
  Lightbulb,
  Loader2,
  Bot,
} from "lucide-react";
import { ExamQuestionAttempt } from "@/types";
import { useExamStore } from "@/stores/exam-store";
import { Button } from "@/components/ui/Button";
import { FormattedQuestionText } from "@/components/ui/FormattedQuestionText";
import { apiClient } from "@/lib/api-client";

interface QuestionCardProps {
  question: ExamQuestionAttempt;
  currentIndex: number;
  totalQuestions: number;
}

export const QuestionCard: React.FC<QuestionCardProps> = ({
  question,
  currentIndex,
  totalQuestions,
}) => {
  const globalLang = useExamStore((state) => state.language);
  const setGlobalLang = useExamStore((state) => state.setLanguage);
  const mode = useExamStore((state) => state.mode);
  const practiceRevealedMap = useExamStore((state) => state.practiceRevealedMap);
  const revealPracticeSolution = useExamStore((state) => state.revealPracticeSolution);
  const selectOption = useExamStore((state) => state.selectOption);
  const clearOption = useExamStore((state) => state.clearOption);
  const toggleMarkForReview = useExamStore((state) => state.toggleMarkForReview);

  const isMarked = question.saved_answer.is_marked_for_review;
  const selectedOptionId = question.saved_answer.selected_option_id;

  const isPracticeMode = mode === "PRACTICE";
  const isRevealed = Boolean(isPracticeMode && practiceRevealedMap[question.question_id]);

  const hasBengali = Boolean(question.statement_bn);
  const activeLang = globalLang;

  const [aiExplanation, setAiExplanation] = useState<{
    explanation_en?: string | null;
    explanation_bn?: string | null;
  } | null>(null);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const hasStoredExplanation = Boolean(
    (question.explanation_en && question.explanation_en.trim()) ||
    (question.explanation_bn && question.explanation_bn.trim())
  );

  const handleGenerateAiSolution = async () => {
    setIsGeneratingAi(true);
    setAiError(null);
    try {
      const res = await apiClient.getQuestionAiHint(question.question_id);
      setAiExplanation({
        explanation_en: res.explanation_en,
        explanation_bn: res.explanation_bn,
      });
    } catch (err: any) {
      setAiError(err.message || "Failed to generate AI solution hint.");
    } finally {
      setIsGeneratingAi(false);
    }
  };

  // Find correct option in practice mode
  const correctOption = question.options.find((opt) => opt.is_correct);
  const correctOptionKey = correctOption?.option_key;

  return (
    <div
      data-testid="question-card"
      className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 sm:p-6 md:p-7 flex flex-col justify-between min-h-[340px] space-y-5 select-none transition-all"
    >
      <div className="space-y-4">
        {/* ── Question Metadata Header ────────────────────────────────────── */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center space-x-2">
            <span className="inline-flex items-center justify-center bg-slate-900 text-white text-xs md:text-sm font-extrabold px-2.5 md:px-3 py-1 rounded-lg">
              Q{currentIndex + 1} / {totalQuestions}
            </span>

            {hasBengali && (
              <button
                data-testid="question-lang-toggle-btn"
                onClick={() => setGlobalLang(activeLang === "en" ? "bn" : "en")}
                className="inline-flex items-center space-x-1 text-xs md:text-sm font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-md hover:bg-slate-200 transition-colors min-h-[36px]"
              >
                <Languages className="w-3.5 h-3.5 text-slate-500" />
                <span>{activeLang === "en" ? "বাংলা ভার্সন" : "English"}</span>
              </button>
            )}

            {isPracticeMode && (
              <span className="inline-flex items-center gap-1 text-[10px] md:text-xs font-bold text-teal-700 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full">
                <Sparkles className="w-3 h-3 text-teal-600" />
                Practice Drill
              </span>
            )}
          </div>

          <button
            data-testid="mark-review-btn"
            onClick={() => toggleMarkForReview(question.question_id)}
            className={`inline-flex items-center space-x-1 text-xs md:text-sm font-bold px-2.5 py-1 rounded-lg transition-colors min-h-[36px] ${
              isMarked
                ? "bg-purple-100 text-purple-700 border border-purple-300"
                : "text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100"
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isMarked ? "fill-purple-600" : ""}`} />
            <span>{isMarked ? "Marked" : "Review"}</span>
          </button>
        </div>

        {/* ── Statement (With Bengali conjuncts line-height protection & optimal measure) ──── */}
        <div
          data-testid="question-statement"
          dir="ltr"
          className={`text-slate-900 text-base md:text-lg font-semibold max-w-prose ${
            activeLang === "bn"
              ? "font-bengali leading-[1.68] md:leading-[1.75] tracking-normal"
              : "leading-relaxed md:leading-[1.7]"
          }`}
        >
          <FormattedQuestionText
            text={
              activeLang === "bn" && question.statement_bn
                ? question.statement_bn
                : question.statement_en
            }
          />
        </div>

        {/* ── Options List ─────────────────────────────────────────────────── */}
        <div className="space-y-2.5 pt-1" data-testid="options-container">
          {question.options.map((opt) => {
            const isSelected = selectedOptionId === opt.id;
            const isCorrect = isRevealed && opt.option_key === correctOptionKey;
            const isWrongSelection = isRevealed && isSelected && !isCorrect;

            let optionStyle =
              "bg-white border-2 border-slate-200 hover:border-slate-400 active:bg-slate-100 text-slate-900 font-semibold";
            let badge = null;

            if (isRevealed) {
              if (isCorrect) {
                optionStyle =
                  "bg-emerald-100 border-2 border-emerald-600 ring-2 ring-emerald-500/40 text-emerald-950 font-black shadow-xs";
                badge = (
                  <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-black text-white bg-emerald-700 px-2.5 py-1 rounded-md flex-shrink-0 shadow-xs">
                    <CheckCircle2 className="w-3.5 h-3.5 text-white stroke-[2.5]" />
                    Correct
                  </span>
                );
              } else if (isWrongSelection) {
                optionStyle =
                  "bg-rose-100 border-2 border-rose-600 ring-2 ring-rose-500/40 text-rose-950 font-black shadow-xs";
                badge = (
                  <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-black text-white bg-rose-700 px-2.5 py-1 rounded-md flex-shrink-0 shadow-xs">
                    <XCircle className="w-3.5 h-3.5 text-white stroke-[2.5]" />
                    Your Choice
                  </span>
                );
              }
            } else if (isSelected) {
              optionStyle =
                "bg-emerald-100 border-2 border-emerald-600 ring-2 ring-emerald-500/30 shadow-xs font-black text-emerald-950";
            }

            // Graceful option text fallback
            const optionText =
              activeLang === "bn" && opt.text_bn ? opt.text_bn : opt.text_en;

            return (
              <button
                key={opt.id}
                data-testid={`option-${opt.option_key}`}
                onClick={() => selectOption(question.question_id, opt.id)}
                dir="ltr"
                className={`w-full text-left p-3.5 md:p-4 rounded-xl border transition-all flex items-start space-x-3.5 min-h-[50px] touch-target ${optionStyle}`}
              >
                <span
                  className={`flex-shrink-0 w-6 h-6 md:w-7 md:h-7 rounded-full border text-xs md:text-sm font-black flex items-center justify-center transition-colors ${
                    isRevealed && isCorrect
                      ? "bg-emerald-700 border-2 border-emerald-800 text-white"
                      : isRevealed && isWrongSelection
                      ? "bg-rose-700 border-2 border-rose-800 text-white"
                      : isSelected
                      ? "bg-emerald-700 border-2 border-emerald-800 text-white"
                      : "border-2 border-slate-300 text-slate-800 bg-slate-100"
                  }`}
                >
                  {opt.option_key}
                </span>
                <span
                  className={`text-sm md:text-base flex-1 pt-0.5 max-w-prose ${
                    activeLang === "bn"
                      ? "font-bengali leading-[1.68]"
                      : "leading-snug"
                  }`}
                >
                  <FormattedQuestionText text={optionText} />
                </span>
                {badge}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Practice Mode: "Check Answer" / "উত্তর দেখুন" Action ──────────── */}
      {isPracticeMode && (
        <div className="pt-2">
          {!isRevealed ? (
            <Button
              data-testid="check-answer-btn"
              type="button"
              variant="secondary"
              onClick={() => revealPracticeSolution(question.question_id)}
              disabled={!selectedOptionId}
              className={`w-full text-xs md:text-sm font-extrabold min-h-[46px] md:min-h-[48px] flex items-center justify-center gap-1.5 shadow-xs touch-target ${
                selectedOptionId
                  ? "bg-teal-700 hover:bg-teal-800 text-white border-teal-800"
                  : "opacity-60 cursor-not-allowed"
              }`}
            >
              <HelpCircle className="w-4 h-4 md:w-5 md:h-5" />
              <span>{activeLang === "bn" ? "উত্তর ও সমাধান দেখুন (Check Answer)" : "Check Answer & Solution"}</span>
            </Button>
          ) : (
            /* Detailed Step-by-Step Mathematical Explanation Box */
            <div
              data-testid="solution-container"
              className="bg-slate-50 border border-slate-200 rounded-xl p-4 md:p-5 space-y-3 animate-in fade-in duration-200 max-w-prose"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs md:text-sm font-extrabold text-slate-800 flex items-center gap-1">
                  <Lightbulb className="w-4 h-4 text-amber-500" />
                  <span>{activeLang === "bn" ? "ধাপে ধাপে সমাধান (Step-by-Step Solution):" : "Step-by-Step Solution:"}</span>
                </span>
                {correctOptionKey && (
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                    Option {correctOptionKey}
                  </span>
                )}
              </div>

              {/* Step-by-step derivation text */}
              {isGeneratingAi ? (
                <div className="py-4 flex flex-col items-center justify-center space-y-2 text-indigo-700 bg-indigo-50/50 rounded-lg p-3">
                  <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
                  <p className="text-xs font-semibold animate-pulse text-center">
                    {activeLang === "bn"
                      ? "AI ধাপে ধাপে সমাধান প্রক্রিয়া তৈরি করছে..."
                      : "Gemini AI is deriving step-by-step mathematical steps..."}
                  </p>
                </div>
              ) : (
                <div
                  dir="ltr"
                  className={`text-xs text-slate-700 whitespace-pre-line font-medium ${
                    activeLang === "bn"
                      ? "font-bengali leading-[1.68]"
                      : "leading-relaxed"
                  }`}
                >
                  <FormattedQuestionText
                    text={
                      (aiExplanation && (activeLang === "bn" ? (aiExplanation.explanation_bn || aiExplanation.explanation_en) : (aiExplanation.explanation_en || aiExplanation.explanation_bn))) ||
                      (activeLang === "bn"
                        ? question.explanation_bn || question.explanation_en || "ধাপে ধাপে সমাধান প্রক্রিয়া উপস্থিত রয়েছে।"
                        : question.explanation_en || question.explanation_bn || "Step-by-step solution is available.")
                    }
                  />
                </div>
              )}

              {/* On-demand AI Generation Button if explanation missing or to get deeper steps */}
              {(!hasStoredExplanation || !aiExplanation) && !isGeneratingAi && (
                <div className="pt-2 border-t border-slate-200/80">
                  <button
                    type="button"
                    onClick={handleGenerateAiSolution}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold transition-colors touch-target"
                  >
                    <Bot className="w-3.5 h-3.5 text-indigo-600" />
                    <span>
                      {activeLang === "bn"
                        ? "🤖 AI সমাধান ও ব্যাখ্যা দেখুন (AI Step-by-Step)"
                        : "🤖 Generate AI Step-by-Step Solution"}
                    </span>
                  </button>
                  {aiError && (
                    <p className="text-[11px] text-red-600 pt-1 font-medium">{aiError}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Clear Option Footer ───────────────────────────────────────────── */}
      {selectedOptionId && !isRevealed && (
        <div className="flex justify-end pt-1">
          <button
            data-testid="clear-response-btn"
            onClick={() => clearOption(question.question_id)}
            className="inline-flex items-center space-x-1 text-xs text-slate-500 hover:text-slate-800 py-1 px-2 rounded touch-target font-semibold"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear response</span>
          </button>
        </div>
      )}
    </div>
  );
};
