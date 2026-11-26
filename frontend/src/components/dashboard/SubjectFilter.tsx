import React, { useRef, useState, useEffect, useCallback } from "react";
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
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { translateSubject } from "@/i18n/translations";

export interface SubjectItem {
  key: string;
  label: string;
  bengali: string;
  icon: LucideIcon;
}

export const MAJOR_SUBJECTS: SubjectItem[] = [
  { key: "All", label: "All Subjects", bengali: "সব বিষয়", icon: Layers },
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
  const { lang, t } = useLanguage();
  // ── Subject Scroll & Drag State ──────────────────────────────────────────
  const subjectScrollRef = useRef<HTMLDivElement>(null);
  const [isSubjectMouseDown, setIsSubjectMouseDown] = useState(false);
  const [subjectStartX, setSubjectStartX] = useState(0);
  const [subjectScrollLeft, setSubjectScrollLeft] = useState(0);
  const [isSubjectDragging, setIsSubjectDragging] = useState(false);
  const [canScrollLeftSubject, setCanScrollLeftSubject] = useState(false);
  const [canScrollRightSubject, setCanScrollRightSubject] = useState(false);

  const checkSubjectScrollability = useCallback(() => {
    if (!subjectScrollRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = subjectScrollRef.current;
    setCanScrollLeftSubject(scrollLeft > 2);
    setCanScrollRightSubject(scrollLeft + clientWidth < scrollWidth - 2);
  }, []);

  useEffect(() => {
    checkSubjectScrollability();
    const handleResize = () => checkSubjectScrollability();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [checkSubjectScrollability]);

  useEffect(() => {
    if (!isSubjectMouseDown) return;
    const handleGlobalMouseUp = () => {
      setIsSubjectMouseDown(false);
      setTimeout(() => setIsSubjectDragging(false), 50);
      checkSubjectScrollability();
    };
    window.addEventListener("mouseup", handleGlobalMouseUp);
    return () => window.removeEventListener("mouseup", handleGlobalMouseUp);
  }, [isSubjectMouseDown, checkSubjectScrollability]);

  const handleSubjectMouseDown = (e: React.MouseEvent) => {
    if (!subjectScrollRef.current) return;
    setIsSubjectMouseDown(true);
    setIsSubjectDragging(false);
    setSubjectStartX(e.pageX - subjectScrollRef.current.offsetLeft);
    setSubjectScrollLeft(subjectScrollRef.current.scrollLeft);
  };

  const handleSubjectMouseMove = (e: React.MouseEvent) => {
    if (!isSubjectMouseDown || !subjectScrollRef.current) return;
    const x = e.pageX - subjectScrollRef.current.offsetLeft;
    const walk = (x - subjectStartX) * 1.2;
    if (Math.abs(walk) > 4) {
      setIsSubjectDragging(true);
      subjectScrollRef.current.scrollLeft = subjectScrollLeft - walk;
      checkSubjectScrollability();
    }
  };

  const handleSubjectMouseUp = () => {
    setIsSubjectMouseDown(false);
    setTimeout(() => {
      setIsSubjectDragging(false);
    }, 50);
    checkSubjectScrollability();
  };

  const handleSubjectMouseLeave = () => {
    setIsSubjectMouseDown(false);
    setTimeout(() => {
      setIsSubjectDragging(false);
    }, 50);
  };

  const handleSubjectWheel = (e: React.WheelEvent) => {
    if (!subjectScrollRef.current) return;
    if (Math.abs(e.deltaX) < Math.abs(e.deltaY)) {
      subjectScrollRef.current.scrollLeft += e.deltaY;
      checkSubjectScrollability();
    }
  };

  const scrollSubjectByAmount = (amount: number) => {
    if (!subjectScrollRef.current) return;
    subjectScrollRef.current.scrollBy({ left: amount, behavior: "smooth" });
  };

  // ── Chapter Scroll & Drag State ──────────────────────────────────────────
  const chapterScrollRef = useRef<HTMLDivElement>(null);
  const [isChapterMouseDown, setIsChapterMouseDown] = useState(false);
  const [chapterStartX, setChapterStartX] = useState(0);
  const [chapterScrollLeft, setChapterScrollLeft] = useState(0);
  const [isChapterDragging, setIsChapterDragging] = useState(false);
  const [canScrollLeftChapter, setCanScrollLeftChapter] = useState(false);
  const [canScrollRightChapter, setCanScrollRightChapter] = useState(false);

  const checkChapterScrollability = useCallback(() => {
    if (!chapterScrollRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = chapterScrollRef.current;
    setCanScrollLeftChapter(scrollLeft > 2);
    setCanScrollRightChapter(scrollLeft + clientWidth < scrollWidth - 2);
  }, []);

  useEffect(() => {
    checkChapterScrollability();
    const handleResize = () => checkChapterScrollability();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [availableChapters, checkChapterScrollability]);

  useEffect(() => {
    if (!isChapterMouseDown) return;
    const handleGlobalMouseUp = () => {
      setIsChapterMouseDown(false);
      setTimeout(() => setIsChapterDragging(false), 50);
      checkChapterScrollability();
    };
    window.addEventListener("mouseup", handleGlobalMouseUp);
    return () => window.removeEventListener("mouseup", handleGlobalMouseUp);
  }, [isChapterMouseDown, checkChapterScrollability]);

  const handleChapterMouseDown = (e: React.MouseEvent) => {
    if (!chapterScrollRef.current) return;
    setIsChapterMouseDown(true);
    setIsChapterDragging(false);
    setChapterStartX(e.pageX - chapterScrollRef.current.offsetLeft);
    setChapterScrollLeft(chapterScrollRef.current.scrollLeft);
  };

  const handleChapterMouseMove = (e: React.MouseEvent) => {
    if (!isChapterMouseDown || !chapterScrollRef.current) return;
    const x = e.pageX - chapterScrollRef.current.offsetLeft;
    const walk = (x - chapterStartX) * 1.2;
    if (Math.abs(walk) > 4) {
      setIsChapterDragging(true);
      chapterScrollRef.current.scrollLeft = chapterScrollLeft - walk;
      checkChapterScrollability();
    }
  };

  const handleChapterMouseUp = () => {
    setIsChapterMouseDown(false);
    setTimeout(() => {
      setIsChapterDragging(false);
    }, 50);
    checkChapterScrollability();
  };

  const handleChapterMouseLeave = () => {
    setIsChapterMouseDown(false);
    setTimeout(() => {
      setIsChapterDragging(false);
    }, 50);
  };

  const handleChapterWheel = (e: React.WheelEvent) => {
    if (!chapterScrollRef.current) return;
    if (Math.abs(e.deltaX) < Math.abs(e.deltaY)) {
      chapterScrollRef.current.scrollLeft += e.deltaY;
      checkChapterScrollability();
    }
  };

  const scrollChapterByAmount = (amount: number) => {
    if (!chapterScrollRef.current) return;
    chapterScrollRef.current.scrollBy({ left: amount, behavior: "smooth" });
  };

  return (
    <section
      aria-label="Subject Filter"
      className={`space-y-4 sm:space-y-6 ${className}`}
    >
      {/* ── Section Header with Reset Action & Scroll Controls ── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-lg bg-brand-primary-light text-brand-primary flex items-center justify-center shrink-0">
            <Filter className="w-4 h-4" />
          </span>
          <h2 className="text-xs sm:text-sm font-bold text-slate-800 uppercase tracking-wider">
            {t("dash.subjectFilter")}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {selectedSubject !== "All" && (
            <button
              type="button"
              data-testid="reset-filter-btn"
              onClick={() => onSelectSubject("All")}
              className="inline-flex items-center gap-1.5 text-xs text-brand-primary hover:text-brand-primary-dark font-semibold px-3 py-1 rounded-full hover:bg-brand-primary-light/50 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t("dash.resetToAll")}</span>
            </button>
          )}

          {/* Quick Scroll Chevron Controls for Subject Cards (desktop overflow only) */}
          {(canScrollLeftSubject || canScrollRightSubject) && (
            <div className="hidden md:flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollSubjectByAmount(-180)}
                disabled={!canScrollLeftSubject}
                aria-label="Scroll subjects left"
                className={`w-6 h-6 rounded-md flex items-center justify-center transition-all ${
                  canScrollLeftSubject
                    ? "bg-slate-200 hover:bg-brand-primary text-slate-700 hover:text-white cursor-pointer"
                    : "bg-slate-100 text-slate-300 cursor-not-allowed opacity-40"
                }`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => scrollSubjectByAmount(180)}
                disabled={!canScrollRightSubject}
                aria-label="Scroll subjects right"
                className={`w-6 h-6 rounded-md flex items-center justify-center transition-all ${
                  canScrollRightSubject
                    ? "bg-slate-200 hover:bg-brand-primary text-slate-700 hover:text-white cursor-pointer"
                    : "bg-slate-100 text-slate-300 cursor-not-allowed opacity-40"
                }`}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Symmetrical Subject Cards (Responsive Horizontal Scroll on Mobile, 5-col Grid on Desktop) ─ */}
      <div className="relative -mx-4 px-4 sm:mx-0 sm:px-0">
        <div
          ref={subjectScrollRef}
          onMouseDown={handleSubjectMouseDown}
          onMouseMove={handleSubjectMouseMove}
          onMouseUp={handleSubjectMouseUp}
          onMouseLeave={handleSubjectMouseLeave}
          onWheel={handleSubjectWheel}
          onScroll={checkSubjectScrollability}
          className="overflow-x-auto py-1 sm:py-0 no-scrollbar [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] touch-pan-x cursor-grab active:cursor-grabbing sm:cursor-default select-none"
        >
          <div
            data-testid="subject-filters-group"
            className="flex sm:grid sm:grid-cols-5 gap-3 sm:gap-4 w-max sm:w-full min-w-full sm:min-w-0 auto-rows-fr pr-4 sm:pr-0"
          >
            {MAJOR_SUBJECTS.map((subj) => {
              const isSelected = selectedSubject.toLowerCase() === subj.key.toLowerCase();
              const Icon = subj.icon;

              return (
                <button
                  key={subj.key}
                  type="button"
                  data-testid={`subject-filter-${subj.key.toLowerCase()}`}
                  onClick={(e) => {
                    if (isSubjectDragging) {
                      e.preventDefault();
                      return;
                    }
                    onSelectSubject(subj.key);
                  }}
                  className={`shrink-0 w-[114px] sm:w-full h-auto min-h-[120px] sm:min-h-0 sm:h-full p-3.5 sm:p-4 rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer select-none transition-all duration-150 group border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 active:scale-[0.98] ${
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

                  {/* Icon-to-label gap: 8px (mt-2) — strictly single-language */}
                  <div className="mt-2 flex flex-col items-center justify-center min-w-0">
                    <span
                      className={`text-sm sm:text-base font-bold tracking-tight text-center leading-snug whitespace-nowrap ${
                        lang === "bn" ? "font-bengali" : ""
                      } ${isSelected ? "text-white" : "text-slate-900"}`}
                    >
                      {lang === "bn" ? subj.bengali : subj.label}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Chapter-Wise Sub-Filters (Secondary Row with Drag & Chevrons) ─── */}
      {selectedSubject !== "All" && (
        <div
          data-testid="chapter-filter-container"
          className="space-y-2 pt-2 animate-in fade-in slide-in-from-top-1 duration-200"
        >
          <div className="flex items-center justify-between text-xs px-0.5">
            <span className="font-bold text-slate-700 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-brand-primary" />
              <span>
                {translateSubject(selectedSubject, lang)} {t("dash.chaptersSuffix")}
              </span>
              <span className="text-[11px] font-normal text-slate-400">
                ({availableChapters.length} {t("dash.topics")})
              </span>
            </span>

            {/* Quick Scroll Chevron Controls for Chapters (desktop overflow only) */}
            <div className="hidden md:flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollChapterByAmount(-180)}
                disabled={!canScrollLeftChapter}
                aria-label="Scroll chapters left"
                className={`w-5 h-5 rounded-md flex items-center justify-center transition-all ${
                  canScrollLeftChapter
                    ? "bg-slate-200 hover:bg-brand-primary text-slate-700 hover:text-white cursor-pointer"
                    : "bg-slate-100 text-slate-300 cursor-not-allowed opacity-40"
                }`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => scrollChapterByAmount(180)}
                disabled={!canScrollRightChapter}
                aria-label="Scroll chapters right"
                className={`w-5 h-5 rounded-md flex items-center justify-center transition-all ${
                  canScrollRightChapter
                    ? "bg-slate-200 hover:bg-brand-primary text-slate-700 hover:text-white cursor-pointer"
                    : "bg-slate-100 text-slate-300 cursor-not-allowed opacity-40"
                }`}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="overflow-hidden -mx-4 px-4 sm:mx-0 sm:px-0">
            <div
              ref={chapterScrollRef}
              onMouseDown={handleChapterMouseDown}
              onMouseMove={handleChapterMouseMove}
              onMouseUp={handleChapterMouseUp}
              onMouseLeave={handleChapterMouseLeave}
              onWheel={handleChapterWheel}
              onScroll={checkChapterScrollability}
              className="flex flex-row overflow-x-auto gap-2.5 py-1 no-scrollbar [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] touch-pan-x cursor-grab active:cursor-grabbing select-none pr-4 sm:pr-0"
            >
              {/* All Chapters Pill */}
              <button
                type="button"
                data-testid="chapter-pill-all"
                onClick={(e) => {
                  if (isChapterDragging) {
                    e.preventDefault();
                    return;
                  }
                  onSelectChapter("All");
                }}
                className={`h-[40px] px-5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap flex-shrink-0 flex items-center justify-center transition-all duration-150 cursor-pointer select-none active:scale-95 ${
                  selectedChapter === "All"
                    ? "bg-brand-primary-light text-brand-primary-dark border border-brand-primary/30 font-bold shadow-xs"
                    : "bg-brand-surface-card text-slate-600 border border-slate-200 hover:border-slate-300 hover:bg-slate-50 shadow-2xs"
                }`}
              >
                {t("dash.allPrefix")} {translateSubject(selectedSubject, lang)} {t("dash.chaptersSuffix")}
              </button>

              {/* Dynamic Chapter Pills */}
              {availableChapters.map((chap) => {
                const isSelected = selectedChapter.toLowerCase() === chap.toLowerCase();
                return (
                  <button
                    key={chap}
                    type="button"
                    data-testid={`chapter-pill-${chap.toLowerCase().replace(/[^a-z0-9]/g, "-")}`}
                    onClick={(e) => {
                      if (isChapterDragging) {
                        e.preventDefault();
                        return;
                      }
                      onSelectChapter(chap);
                    }}
                    className={`h-[40px] px-5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap flex-shrink-0 flex items-center justify-center transition-all duration-150 cursor-pointer select-none active:scale-95 ${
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
