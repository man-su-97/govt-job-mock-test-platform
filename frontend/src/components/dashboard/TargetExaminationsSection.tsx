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

interface TargetExaminationsSectionProps {
  className?: string;
}

const EXAM_CATEGORIES = [
  {
    id: "wbpsc-clerkship",
    label: "WBPSC Clerkship",
    icon: Briefcase,
    badgeBg: "bg-amber-100 text-amber-800 border-amber-200",
  },
  {
    id: "wbcs",
    label: "WBCS Prelims",
    icon: Target,
    badgeBg: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  {
    id: "wb-police",
    label: "WB Police",
    icon: ShieldCheck,
    badgeBg: "bg-blue-100 text-blue-800 border-blue-200",
  },
  {
    id: "ssc-preliminary",
    label: "SSC Preliminary",
    icon: Award,
    badgeBg: "bg-purple-100 text-purple-800 border-purple-200",
  },
  {
    id: "wbpsc-misc",
    label: "WBPSC Miscellaneous",
    icon: BookOpen,
    badgeBg: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
];

export const TargetExaminationsSection: React.FC<TargetExaminationsSectionProps> = ({
  className = "",
}) => {
  return (
    <section
      aria-label="Target Examinations"
      className={`rounded-2xl bg-slate-50 border border-slate-200 p-2 sm:p-2.5 shadow-xs select-none ${className}`}
    >
      <div className="flex items-center justify-start overflow-x-auto px-4 gap-2.5 no-scrollbar [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-0.5">
        {EXAM_CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          return (
            <Link
              key={cat.id}
              href="/exams"
              className="flex items-center gap-2 bg-white hover:bg-slate-100 active:scale-[0.98] border border-slate-200 hover:border-slate-300 px-3.5 py-2 rounded-xl transition-all duration-150 shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary shadow-2xs cursor-pointer"
            >
              <div
                className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform ${cat.badgeBg}`}
              >
                <Icon className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs sm:text-sm font-semibold text-slate-800 group-hover:text-slate-900 whitespace-nowrap">
                {cat.label}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
};
