"use client";

import React from "react";
import Link from "next/link";
import {
  Target,
  ShieldCheck,
  Briefcase,
  Award,
} from "lucide-react";

interface TargetExaminationsSectionProps {
  className?: string;
}

const EXAM_CATEGORIES = [
  {
    id: "wbcs",
    label: "WBCS Prelims",
    icon: Target,
    badgeBg: "bg-emerald-500/20 border-emerald-400/30 text-emerald-300",
  },
  {
    id: "wb-police",
    label: "WB Police",
    icon: ShieldCheck,
    badgeBg: "bg-blue-500/20 border-blue-400/30 text-blue-300",
  },
  {
    id: "wbpsc-clerkship",
    label: "WBPSC Clerkship",
    icon: Briefcase,
    badgeBg: "bg-amber-500/20 border-amber-400/30 text-amber-300",
  },
  {
    id: "ssc-preliminary",
    label: "SSC Preliminary",
    icon: Award,
    badgeBg: "bg-purple-500/20 border-purple-400/30 text-purple-300",
  },
];

export const TargetExaminationsSection: React.FC<TargetExaminationsSectionProps> = ({
  className = "",
}) => {
  return (
    <section
      aria-label="Target Examinations"
      className={`relative rounded-app overflow-hidden bg-gradient-to-br from-slate-900 via-brand-primary-dark/75 to-slate-900 border border-brand-primary/30 p-2.5 sm:p-3 shadow-soft text-white select-none ${className}`}
    >
      {/* Subtle ambient lighting */}
      <div className="absolute top-0 right-0 -mr-16 -mt-16 w-60 h-60 rounded-full bg-brand-primary/15 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 -mb-16 w-52 h-52 rounded-full bg-brand-accent/10 blur-3xl pointer-events-none" />

      {/* ── Seamless Horizontal Examination Marquee ─────────────────────── */}
      <div className="marquee-container relative z-10 overflow-hidden py-1 -mx-1 sm:-mx-2 px-1 sm:px-2 marquee-edge-fade">
        <div className="animate-marquee-infinite flex items-center gap-3 w-max">
          {/* Set 1: Original Track */}
          {EXAM_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            return (
              <Link
                key={`track-1-${cat.id}`}
                href="/exams"
                className="flex items-center gap-2.5 bg-white/5 hover:bg-white/10 active:scale-[0.98] border border-white/10 hover:border-white/25 px-3.5 py-2.5 rounded-xl transition-all duration-150 shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent/50"
              >
                <div
                  className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform ${cat.badgeBg}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs sm:text-sm font-semibold text-white/90 group-hover:text-white whitespace-nowrap">
                  {cat.label}
                </span>
              </Link>
            );
          })}

          {/* Set 2: Duplicate Track for Seamless Infinite Loop */}
          {EXAM_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            return (
              <Link
                key={`track-2-${cat.id}`}
                href="/exams"
                aria-hidden="true"
                tabIndex={-1}
                className="flex items-center gap-2.5 bg-white/5 hover:bg-white/10 active:scale-[0.98] border border-white/10 hover:border-white/25 px-3.5 py-2.5 rounded-xl transition-all duration-150 shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent/50"
              >
                <div
                  className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform ${cat.badgeBg}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs sm:text-sm font-semibold text-white/90 group-hover:text-white whitespace-nowrap">
                  {cat.label}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
};
