import React from "react";
import Link from "next/link";
import {
  Trophy,
  User as UserIcon,
  FileText,
  LogIn,
} from "lucide-react";

interface HeroBannerProps {
  isLoggedIn: boolean;
  onLogout?: () => void;
  className?: string;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  isLoggedIn,
  className = "",
}) => {
  return (
    <div
      className={`relative p-6 sm:p-8 md:p-10 rounded-app overflow-hidden bg-gradient-to-br from-brand-primary-dark via-slate-900 to-brand-primary-dark border border-brand-primary/30 shadow-soft text-white select-none ${className}`}
    >
      {/* Subtle ambient lighting effects */}
      <div className="absolute top-0 right-0 -mr-20 -mt-20 w-80 h-80 rounded-full bg-brand-primary/20 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 -mb-20 w-72 h-72 rounded-full bg-brand-accent/15 blur-3xl pointer-events-none" />

      {/* Main Hero Container */}
      <div className="relative z-10 flex flex-col gap-6 sm:gap-8">
        {/* ── 1. Eyebrow Badge & Metadata (12px / 600 & 500) ─────────────────── */}
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold leading-none tracking-wide text-brand-primary-light bg-brand-primary-dark/80 border border-brand-primary/40 rounded-full shadow-2xs backdrop-blur-xs">
            <Trophy className="w-3.5 h-3.5 text-brand-highlight shrink-0" />
            <span>West Bengal Govt. Exam Portal</span>
          </span>

          <span className="hidden sm:inline-flex items-center text-xs font-medium leading-none tracking-wider text-slate-400 uppercase">
            TCS-iON Standard • Bilingual Mocks
          </span>
        </div>

        {/* ── 2. Headline & Supporting Description (1.25 Major Third Scale) ──── */}
        <div className="space-y-3 sm:space-y-4">
          {/* Fluid H1: 32px (mobile) to 48px (desktop), 1.12 line-height, -0.02em tracking */}
          <h1 className="text-[clamp(2rem,calc(1.5rem+2.5vw),3rem)] font-bold leading-[1.12] tracking-[-0.02em] text-white max-w-2xl">
            Master WBCS, WB Police &amp; PSC Exams
            <span className="sr-only"> - West Bengal Mock Test Platform</span>
          </h1>

          {/* Supporting Description: 15–16px, 400 weight, 1.5 line-height, 54ch width */}
          <p className="text-[15px] sm:text-base font-normal leading-[1.5] tracking-[-0.01em] text-slate-300 max-w-[54ch]">
            Experience TCS-iON standard interface. Bilingual full-length mocks, chapter-wise drills, and instant step-by-step analytics for all state competitive exams.
          </p>
        </div>

        {/* ── 3. CTA Action Group: Primary (My Profile) > Secondary (Explore Mocks) ─ */}
        <div className="pt-1">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4">
            {isLoggedIn ? (
              <>
                {/* Primary CTA — Solid Brand Primary with High Contrast White Text */}
                <Link
                  href="/profile"
                  className="bg-brand-primary hover:bg-brand-primary-dark active:bg-brand-primary-dark active:scale-[0.98] text-white text-sm font-bold leading-5 min-h-[44px] px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-xs transition-colors duration-150 w-full sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 whitespace-nowrap"
                >
                  <UserIcon className="w-4 h-4 text-white shrink-0" />
                  <span>My Profile</span>
                </Link>

                {/* Secondary CTA — Subdued Translucent Outlined */}
                <Link
                  href="/exams"
                  className="bg-white/5 hover:bg-white/10 active:scale-[0.98] text-slate-200 hover:text-white border border-white/20 hover:border-white/30 text-sm font-semibold leading-5 min-h-[44px] px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 backdrop-blur-xs transition-colors duration-150 w-full sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 whitespace-nowrap"
                >
                  <FileText className="w-4 h-4 text-slate-300 shrink-0" />
                  <span>Explore Mock Tests</span>
                </Link>
              </>
            ) : (
              <>
                {/* Primary CTA — Solid Brand Primary with High Contrast White Text */}
                <Link
                  href="/login"
                  className="bg-brand-primary hover:bg-brand-primary-dark active:bg-brand-primary-dark active:scale-[0.98] text-white text-sm font-bold leading-5 min-h-[44px] px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-xs transition-colors duration-150 w-full sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4 text-white shrink-0" />
                  <span>Sign In</span>
                </Link>

                {/* Secondary CTA — Subdued Translucent Outlined */}
                <Link
                  href="/exams"
                  className="bg-white/5 hover:bg-white/10 active:scale-[0.98] text-slate-200 hover:text-white border border-white/20 hover:border-white/30 text-sm font-semibold leading-5 min-h-[44px] px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 backdrop-blur-xs transition-colors duration-150 w-full sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 whitespace-nowrap"
                >
                  <FileText className="w-4 h-4 text-slate-300 shrink-0" />
                  <span>Explore Mock Tests</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
