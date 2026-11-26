"use client";

import React from "react";
import Link from "next/link";
import {
  Briefcase,
  Target,
  ShieldCheck,
  Award,
  BookOpen,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

export interface TargetExaminationsSectionProps {
  className?: string;
  selectedTarget?: string;
  onSelectTarget?: (target: string) => void;
}

export const EXAM_CATEGORIES = [
  {
    id: "wbpsc-clerkship",
    label: "WBPSC Clerkship",
    labelBn: "WBPSC ক্লার্কশিপ",
    icon: Briefcase,
    badgeBg: "bg-amber-100 text-amber-800 border-amber-200",
  },
  {
    id: "wbcs",
    label: "WBCS Prelims",
    labelBn: "WBCS প্রিলিমস",
    icon: Target,
    badgeBg: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  {
    id: "wb-police",
    label: "WB Police",
    labelBn: "WB পুলিশ",
    icon: ShieldCheck,
    badgeBg: "bg-blue-100 text-blue-800 border-blue-200",
  },
  {
    id: "ssc-preliminary",
    label: "SSC Preliminary",
    labelBn: "SSC প্রিলিমিনারি",
    icon: Award,
    badgeBg: "bg-purple-100 text-purple-800 border-purple-200",
  },
  {
    id: "wbpsc-misc",
    label: "WBPSC Miscellaneous",
    labelBn: "WBPSC মিসলেনিয়াস",
    icon: BookOpen,
    badgeBg: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
];

export const TargetExaminationsSection: React.FC<TargetExaminationsSectionProps> = ({
  className = "",
  selectedTarget = "All",
  onSelectTarget,
}) => {
  const { pickLang } = useLanguage();
  const renderPill = (
    cat: (typeof EXAM_CATEGORIES)[0],
    keySuffix: string,
    isDuplicate = false
  ) => {
    const Icon = cat.icon;
    const isSelected = selectedTarget === cat.label || selectedTarget === cat.id;
    const displayLabel = pickLang(cat.label, cat.labelBn);

    const content = (
      <>
        <div
          className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform ${cat.badgeBg}`}
        >
          <Icon className="w-3.5 h-3.5" />
        </div>
        <span className="text-xs sm:text-sm font-semibold text-slate-800 group-hover:text-slate-900 whitespace-nowrap">
          {displayLabel}
        </span>
      </>
    );

    const pillClasses = `flex items-center gap-2 active:scale-[0.98] border px-3.5 py-2 rounded-xl transition-all duration-150 shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary shadow-2xs cursor-pointer ${
      isSelected
        ? "bg-indigo-50/90 border-indigo-500 ring-2 ring-indigo-500/20 text-indigo-900"
        : "bg-white hover:bg-slate-100 border-slate-200 hover:border-slate-300"
    }`;

    if (onSelectTarget) {
      return (
        <button
          key={`${cat.id}-${keySuffix}`}
          type="button"
          tabIndex={isDuplicate ? -1 : 0}
          aria-hidden={isDuplicate}
          onClick={() => onSelectTarget(isSelected ? "All" : cat.label)}
          className={pillClasses}
          title={`Filter tests for ${cat.label}`}
        >
          {content}
        </button>
      );
    }

    return (
      <Link
        key={`${cat.id}-${keySuffix}`}
        href={`/exams?target=${encodeURIComponent(cat.label)}`}
        tabIndex={isDuplicate ? -1 : 0}
        aria-hidden={isDuplicate}
        className={pillClasses}
        title={`Explore ${cat.label} tests`}
      >
        {content}
      </Link>
    );
  };

  return (
    <section
      aria-label="Target Examinations"
      className={`group marquee-container relative rounded-2xl bg-slate-50 border border-slate-200 p-2 sm:p-2.5 shadow-xs select-none overflow-hidden ${className}`}
    >
      {/* Subtle left-edge gradient fade mask */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 bottom-0 w-8 sm:w-10 bg-gradient-to-r from-slate-50 via-slate-50/80 to-transparent z-10"
      />

      {/* Marquee Track Container (Supports normal horizontal scroll for reduced-motion) */}
      <div className="flex items-center justify-start overflow-x-auto px-4 no-scrollbar [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-0.5">
        <div className="flex items-center gap-2.5 w-max animate-marquee-rtl group-hover:[animation-play-state:paused] focus-within:[animation-play-state:paused] active:[animation-play-state:paused]">
          {/* Primary set of exam filter pills */}
          <div className="flex items-center gap-2.5 shrink-0">
            {EXAM_CATEGORIES.map((cat) => renderPill(cat, "primary", false))}
          </div>

          {/* Duplicate set for seamless continuous right-to-left loop */}
          <div aria-hidden="true" className="flex items-center gap-2.5 shrink-0">
            {EXAM_CATEGORIES.map((cat) => renderPill(cat, "loop", true))}
          </div>
        </div>
      </div>

      {/* Subtle right-edge gradient fade mask */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 sm:w-10 bg-gradient-to-l from-slate-50 via-slate-50/80 to-transparent z-10"
      />
    </section>
  );
};

export default TargetExaminationsSection;
