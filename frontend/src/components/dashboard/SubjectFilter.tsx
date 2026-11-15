import React from "react";
import {
  Filter,
  RotateCcw,
  BookOpen,
  Calculator,
  Languages,
  BrainCircuit,
  Globe,
  Layers,
  LucideIcon,
} from "lucide-react";

export interface SubjectItem {
  key: string;
  label: string;
  bengali: string;
  icon: LucideIcon;
}

export const MAJOR_SUBJECTS: SubjectItem[] = [
  { key: "All", label: "All Subjects", bengali: "সকল বিষয়", icon: Layers },
  { key: "Math", label: "Math", bengali: "গণিত", icon: Calculator },
  { key: "English", label: "English", bengali: "ইংরেজি", icon: Languages },
  { key: "Reasoning", label: "Reasoning", bengali: "রিজনিং", icon: BrainCircuit },
  { key: "GK", label: "GK", bengali: "সাধারণ জ্ঞান", icon: Globe },
];

export interface SubjectFilterProps {
  selectedSubject: string;
  selectedChapter: string;
  availableChapters: string[];
  onSelectSubject: (subjectKey: string) => void;
  onSelectChapter: (chapter: string) => void;
  className?: string;
}

export const SubjectFilter: React.FC<SubjectFilterProps> = ({
  selectedSubject,
  selectedChapter,
  availableChapters,
  onSelectSubject,
  onSelectChapter,
  className = "",
}) => {
  return (
    <section
      aria-label="Subject Filter"
      className={`space-y-6 ${className}`}
    >
      {/* ── Section Header with Reset Action (24px to Grid via space-y-6) ── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-lg bg-brand-primary-light text-brand-primary flex items-center justify-center shrink-0">
            <Filter className="w-4 h-4" />
          </span>
          <h2 className="text-xs sm:text-sm font-bold text-slate-800 uppercase tracking-wider">
            Subject Filter
          </h2>
        </div>
        {selectedSubject !== "All" && (
          <button
            type="button"
            data-testid="reset-filter-btn"
            onClick={() => onSelectSubject("All")}
            className="inline-flex items-center gap-1.5 text-xs text-brand-primary hover:text-brand-primary-dark font-semibold px-3 py-1 rounded-full hover:bg-brand-primary-light/50 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to All</span>
          </button>
        )}
      </div>

      {/* ── Symmetrical Subject Cards Grid (8px Spacing System & Equal Sizing) ─ */}
      <div
        data-testid="subject-filters-group"
        className="grid grid-cols-2 sm:grid-cols-5 gap-4 auto-rows-fr w-full"
      >
        {MAJOR_SUBJECTS.map((subj) => {
          const isSelected = selectedSubject.toLowerCase() === subj.key.toLowerCase();
          const Icon = subj.icon;

          return (
            <button
              key={subj.key}
              type="button"
              data-testid={`subject-filter-${subj.key.toLowerCase()}`}
              onClick={() => onSelectSubject(subj.key)}
              className={`w-full h-full p-4 rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer select-none transition-all duration-150 group border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 active:scale-[0.98] ${
                isSelected
                  ? "bg-brand-primary text-white border-brand-primary shadow-sm hover:bg-brand-primary-dark hover:border-brand-primary-dark"
                  : "bg-brand-surface-card text-slate-700 border-slate-200 hover:border-brand-primary/40 hover:bg-slate-50/80 shadow-2xs"
              }`}
            >
              {/* Shared Normalized Icon Container: 40px × 40px */}
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                  isSelected
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-600 group-hover:bg-brand-primary-light group-hover:text-brand-primary"
                }`}
              >
                <Icon className="w-6 h-6 shrink-0 object-contain" />
              </div>

              {/* Icon-to-label gap: 8px (mt-2) */}
              <div className="mt-2 flex flex-col items-center justify-center min-w-0">
                <span
                  className={`text-sm sm:text-base font-bold tracking-tight text-center leading-snug ${
                    isSelected ? "text-white" : "text-slate-900"
                  }`}
                >
                  {subj.label}
                </span>
                <span
                  className={`text-xs font-normal font-bengali text-center leading-tight mt-0.5 ${
                    isSelected ? "text-white/80" : "text-slate-500"
                  }`}
                >
                  {subj.bengali}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* ── Chapter-Wise Sub-Filters (Secondary Row) ─────────────────────── */}
      {selectedSubject !== "All" && (
        <div
          data-testid="chapter-filter-container"
          className="space-y-3 pt-2 animate-in fade-in slide-in-from-top-1 duration-200"
        >
          <div className="flex items-center justify-between text-xs px-0.5">
            <span className="font-bold text-slate-700 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-brand-primary" />
              <span>{selectedSubject} Chapters</span>
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              {availableChapters.length} topics available
            </span>
          </div>

          <div className="overflow-hidden -mx-1 px-1">
            <div className="flex flex-row overflow-x-auto gap-2.5 py-1 snap-x snap-mandatory [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
              {/* All Chapters Pill */}
              <button
                type="button"
                data-testid="chapter-pill-all"
                onClick={() => onSelectChapter("All")}
                className={`h-[40px] px-5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap snap-start flex-shrink-0 flex items-center justify-center transition-all duration-150 cursor-pointer ${
                  selectedChapter === "All"
                    ? "bg-brand-primary-light text-brand-primary-dark border border-brand-primary/30 font-bold shadow-xs"
                    : "bg-brand-surface-card text-slate-600 border border-slate-200 hover:border-slate-300 hover:bg-slate-50 shadow-2xs"
                }`}
              >
                All {selectedSubject} Chapters
              </button>

              {/* Dynamic Chapter Pills */}
              {availableChapters.map((chap) => {
                const isSelected = selectedChapter.toLowerCase() === chap.toLowerCase();
                return (
                  <button
                    key={chap}
                    type="button"
                    data-testid={`chapter-pill-${chap.toLowerCase().replace(/[^a-z0-9]/g, "-")}`}
                    onClick={() => onSelectChapter(chap)}
                    className={`h-[40px] px-5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap snap-start flex-shrink-0 flex items-center justify-center transition-all duration-150 cursor-pointer ${
                      isSelected
                        ? "bg-brand-primary-light text-brand-primary-dark border border-brand-primary/30 font-bold shadow-xs"
                        : "bg-brand-surface-card text-slate-600 border border-slate-200 hover:border-slate-300 hover:bg-slate-50 shadow-2xs"
                    }`}
                  >
                    {chap}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
