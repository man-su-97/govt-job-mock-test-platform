import React from "react";
import { X } from "lucide-react";
import { useExamStore } from "@/stores/exam-store";

export const QuestionPaletteSheet: React.FC = () => {
  const session = useExamStore((state) => state.session);
  const currentIndex = useExamStore((state) => state.currentIndex);
  const visitedQuestionIds = useExamStore((state) => state.visitedQuestionIds);
  const isPaletteOpen = useExamStore((state) => state.isPaletteOpen);
  const setPaletteOpen = useExamStore((state) => state.setPaletteOpen);
  const setCurrentIndex = useExamStore((state) => state.setCurrentIndex);

  if (!isPaletteOpen || !session) return null;

  const questions = session.questions;

  // Calculate statistics according to WBPSC / TCS-iON standard 5-state palette
  let answeredCount = 0;
  let visitedNotAnsweredCount = 0;
  let markedOnlyCount = 0;
  let answeredAndMarkedCount = 0;
  let notVisitedCount = 0;

  questions.forEach((q) => {
    const isAnswered = q.saved_answer.selected_option_id !== null;
    const isMarked = q.saved_answer.is_marked_for_review;
    const isVisited = visitedQuestionIds.includes(q.question_id);

    if (isMarked && isAnswered) {
      answeredAndMarkedCount++;
    } else if (isMarked) {
      markedOnlyCount++;
    } else if (isAnswered) {
      answeredCount++;
    } else if (isVisited) {
      visitedNotAnsweredCount++;
    } else {
      notVisitedCount++;
    }
  });

  return (
    <div
      data-testid="question-palette-sheet"
      className="fixed inset-0 z-50 flex flex-col justify-end bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 select-none"
    >
      <div
        className="bg-white rounded-t-2xl shadow-2xl max-h-[85vh] flex flex-col p-4 sm:p-6 w-full max-w-3xl mx-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Question Palette</h2>
            <p className="text-xs text-slate-500 font-medium">
              Tap any question number to jump directly
            </p>
          </div>
          <button
            data-testid="close-palette-btn"
            onClick={() => setPaletteOpen(false)}
            className="p-2.5 rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 touch-target transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
            title="Close Palette"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 5-State TCS-iON Standard Legend */}
        <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-5 gap-2 py-2.5 text-[11px] sm:text-xs border-b border-slate-200">
          <div className="flex items-center space-x-1.5">
            <span className="w-3.5 h-3.5 rounded-sm bg-emerald-600 border border-emerald-700 flex-shrink-0" />
            <span className="text-slate-800 font-bold truncate">Answered ({answeredCount})</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-3.5 h-3.5 rounded-sm bg-red-600 border border-red-700 flex-shrink-0" />
            <span className="text-slate-800 font-bold truncate">Not Answered ({visitedNotAnsweredCount})</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-3.5 h-3.5 rounded-sm bg-purple-600 border border-purple-700 flex-shrink-0" />
            <span className="text-slate-800 font-bold truncate">Review Only ({markedOnlyCount})</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <div className="relative w-3.5 h-3.5 rounded-sm bg-purple-600 border border-purple-700 flex-shrink-0">
              <span className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-400 border border-white" />
            </div>
            <span className="text-slate-800 font-bold truncate">Ans &amp; Review ({answeredAndMarkedCount})</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <span className="w-3.5 h-3.5 rounded-sm bg-slate-100 border border-slate-300 flex-shrink-0" />
            <span className="text-slate-800 font-bold truncate">Not Visited ({notVisitedCount})</span>
          </div>
        </div>

        {/* TCS-iON Legend Footnote */}
        <div className="py-1.5 text-[10px] sm:text-[11px] text-purple-900 bg-purple-50/70 border border-purple-200/80 rounded-md px-2.5 my-1 flex items-center justify-between">
          <span>🟣🟢 <strong>Answered &amp; Marked for Review:</strong> Will be evaluated in your final score.</span>
        </div>

        {/* Scrollable Numbered Grid Container with Anti-Clipping Padding */}
        <div className="overflow-y-auto py-3 px-1 my-1">
          <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-8 gap-3 place-items-center">
            {questions.map((q, idx) => {
              const isAnswered = q.saved_answer.selected_option_id !== null;
              const isMarked = q.saved_answer.is_marked_for_review;
              const isVisited = visitedQuestionIds.includes(q.question_id);
              const isCurrent = idx === currentIndex;

              // 5-Color TCS-iON Scheme:
              // 1. Purple with Green Dot: Answered & Marked for Review (Evaluated)
              // 2. Purple: Marked for Review only (Not evaluated)
              // 3. Green: Answered
              // 4. Red: Visited but not answered
              // 5. Gray: Not visited
              let stateClasses = "bg-slate-100 text-slate-800 border border-slate-300"; // Gray: Not Visited
              const isAnsweredAndMarked = isMarked && isAnswered;

              if (isAnsweredAndMarked) {
                stateClasses = "bg-purple-600 text-white border border-purple-700";
              } else if (isMarked) {
                stateClasses = "bg-purple-600 text-white border border-purple-700";
              } else if (isAnswered) {
                stateClasses = "bg-emerald-600 text-white border border-emerald-700";
              } else if (isVisited) {
                stateClasses = "bg-red-600 text-white border border-red-700";
              }

              // Active Question State: Uses Tailwind 'ring' utility to prevent layout shift & border clipping
              const activeClasses = isCurrent
                ? "ring-2 ring-offset-2 ring-blue-600 z-10"
                : "";

              return (
                <button
                  key={q.question_id}
                  data-testid={`palette-button-${idx + 1}`}
                  onClick={() => {
                    setCurrentIndex(idx);
                    setPaletteOpen(false);
                  }}
                  className={`relative w-11 h-11 sm:w-12 sm:h-12 flex-shrink-0 flex items-center justify-center rounded-md text-xs sm:text-sm font-bold transition-all active:scale-95 shadow-2xs ${stateClasses} ${activeClasses}`}
                >
                  {idx + 1}
                  {isAnsweredAndMarked && (
                    <span
                      data-testid="answered-and-marked-dot"
                      className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-emerald-500 rounded-full border-2 border-white flex items-center justify-center shadow-xs"
                      title="Answered & Marked for Review (Will be evaluated)"
                    >
                      <span className="w-1 h-1 bg-white rounded-full" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
