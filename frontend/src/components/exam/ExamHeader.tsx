import React from "react";
import { LogOut, WifiOff, Cloud, Check, RefreshCw, Languages, Sparkles } from "lucide-react";
import { Timer } from "@/components/ui/Timer";
import { Button } from "@/components/ui/Button";
import { useExamStore } from "@/stores/exam-store";

interface ExamHeaderProps {
  title: string;
}

export const ExamHeader: React.FC<ExamHeaderProps> = ({ title }) => {
  const isOnline = useExamStore((state) => state.isOnline);
  const syncStatus = useExamStore((state) => state.syncStatus);
  const queuedCount = useExamStore((state) => state.queuedCount);
  const mode = useExamStore((state) => state.mode);
  const language = useExamStore((state) => state.language);
  const setLanguage = useExamStore((state) => state.setLanguage);
  const setSubmitModalOpen = useExamStore((state) => state.setSubmitModalOpen);
  const setCancelModalOpen = useExamStore((state) => state.setCancelModalOpen);

  const isPractice = mode === "PRACTICE";

  return (
    <header className="sticky top-0 z-40 bg-brand-surface-card/95 backdrop-blur-sm border-b border-slate-200 px-3 sm:px-4 md:px-6 py-2 shadow-soft select-none w-full">
      <div className="w-full max-w-3xl mx-auto flex flex-col gap-1.5">
        {/* 1. Mobile-First Top Bar (The Action Row) */}
        <div className="w-full flex items-center justify-between gap-2">
          {/* Left (Navigation): Compact Icon-Only on Mobile (<640px) */}
          <button
            type="button"
            data-testid="cancel-exam-btn"
            onClick={() => setCancelModalOpen(true)}
            className="w-9 h-9 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1.5 flex items-center justify-center gap-1.5 rounded-md border border-slate-200 hover:border-rose-200 hover:bg-rose-50 text-slate-600 hover:text-rose-700 transition-colors flex-shrink-0"
            title="Cancel and exit to dashboard"
            aria-label="Exit Exam"
          >
            <LogOut className="w-4 h-4 text-slate-500" />
            <span className="hidden sm:inline text-xs font-bold">Exit</span>
          </button>

          {/* Center (Time & Language): Monospace Timer + Compact Pill Switcher */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 justify-center flex-1 min-w-0">
            {/* Timer Component (Monospace, bold digits) */}
            <Timer />

            {/* Language Toggle: Compact pill (BN/EN on mobile, বাংলা/ENG on sm+) */}
            <button
              type="button"
              data-testid="bilingual-toggle-btn"
              onClick={() => setLanguage(language === "en" ? "bn" : "en")}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 border border-slate-200 hover:border-slate-300 px-2 sm:px-2.5 py-1 rounded-full transition-colors h-9 flex-shrink-0"
              title="Toggle Question Language (English / বাংলা)"
              aria-label="Toggle Question Language"
            >
              <Languages className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
              <span className="text-[11px] sm:text-xs">
                {language === "en" ? (
                  <>
                    <span className="sm:hidden font-semibold">BN</span>
                    <span className="hidden sm:inline font-bengali">বাংলা</span>
                  </>
                ) : (
                  <>
                    <span className="sm:hidden font-semibold">EN</span>
                    <span className="hidden sm:inline">ENG</span>
                  </>
                )}
              </span>
            </button>
          </div>

          {/* Right (Primary Action): Compact Submit / Finish Button */}
          <Button
            data-testid="submit-exam-btn"
            size="sm"
            variant="danger"
            onClick={() => setSubmitModalOpen(true)}
            className="px-3 py-1.5 text-sm sm:px-4 sm:py-2 font-bold shadow-2xs rounded-md sm:rounded-lg flex-shrink-0 h-9 flex items-center justify-center"
          >
            {isPractice ? "Finish" : "Submit"}
          </Button>
        </div>

        {/* 2. Contextual Sub-Header (The Info Row) */}
        <div className="w-full flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs text-slate-500">
          {/* Left: Exam Title (Hidden on mobile <640px, visible on sm+) */}
          <div className="hidden sm:flex items-center min-w-0 flex-1 mr-3">
            <h1 className="text-xs sm:text-sm font-bold text-slate-800 truncate" title={title}>
              {title}
            </h1>
          </div>

          {/* Right/Distributed: Mode Badge & Autosave Indicator */}
          <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
            {/* Mode Badge (Exam vs Practice) */}
            <span
              data-testid="live-mode-badge"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-semibold flex-shrink-0 ${
                isPractice
                  ? "bg-emerald-50 text-brand-accent border border-emerald-200"
                  : "bg-brand-primary-light text-brand-primary border border-brand-primary/20 shadow-2xs"
              }`}
            >
              {isPractice ? (
                <>
                  <Sparkles className="w-2.5 h-2.5 text-brand-accent" />
                  <span>Practice</span>
                </>
              ) : (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-primary animate-pulse" />
                  <span>Exam Mode</span>
                </>
              )}
            </span>

            {/* Autosave & Offline sync indicator */}
            <div className="flex items-center text-xs text-slate-500 flex-shrink-0" data-testid="sync-status-badge">
              {!isOnline || syncStatus === "OFFLINE_QUEUED" ? (
                <span
                  data-testid="sync-status-offline"
                  className="inline-flex items-center text-amber-700 font-medium bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 text-[11px] sm:text-xs"
                >
                  <WifiOff className="w-3 h-3 mr-1 text-amber-600 flex-shrink-0" />
                  <span>Offline{queuedCount > 0 ? `: Saving locally (${queuedCount})` : ": Saving locally"}</span>
                </span>
              ) : syncStatus === "SYNCING" ? (
                <span
                  data-testid="sync-status-syncing"
                  className="inline-flex items-center text-blue-600 font-medium text-[11px] sm:text-xs animate-pulse"
                >
                  <RefreshCw className="w-3 h-3 mr-1 animate-spin text-blue-500 flex-shrink-0" />
                  <span>Syncing...</span>
                </span>
              ) : syncStatus === "SAVING" ? (
                <span
                  data-testid="sync-status-saving"
                  className="inline-flex items-center text-blue-600 font-medium text-[11px] sm:text-xs"
                >
                  <Cloud className="w-3 h-3 mr-1 animate-pulse text-blue-500 flex-shrink-0" />
                  <span>Saving...</span>
                </span>
              ) : (
                <span
                  data-testid="sync-status-online"
                  className="inline-flex items-center text-emerald-700 font-medium text-[11px] sm:text-xs"
                >
                  <Check className="w-3 h-3 mr-1 text-emerald-600 flex-shrink-0" />
                  <span><span className="hidden sm:inline">Online · </span>Autosaved</span>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
