"use client";

import React, { useCallback, useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  ChevronRight,
  Sparkles,
  PlayCircle,
  CheckCircle2,
  Timer,
  TrendingUp,
  LogIn,
  Filter,
  User as UserIcon,
  Coins,
  Radio,
  X,
  ArrowRight,
  Gift,
  Zap,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { DashboardSummary, ExamListItem, MajorSubject } from "@/types";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ExamCard } from "@/components/exam/ExamCard";
import { SubjectFilter } from "@/components/dashboard/SubjectFilter";
import { HeroBanner } from "@/components/dashboard/HeroBanner";
import { TargetExaminationsSection } from "@/components/dashboard/TargetExaminationsSection";

import { siteConfig } from "@/config/site";

// Helper to format remaining time
function formatRemaining(expiresAt?: string | null): string {
  if (!expiresAt) return "Self-Paced";
  const diff = Math.max(0, new Date(expiresAt).getTime() - Date.now());
  const totalSeconds = Math.floor(diff / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) return `${h}h ${m}m left`;
  if (m > 0) return `${m}m ${s}s left`;
  return `${s}s left`;
}

// Helper to compute next month reset date
function nextMonthReset(): string {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return next.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export const DashboardView: React.FC = () => {
  const [exams, setExams] = useState<ExamListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [isActivationDismissed, setIsActivationDismissed] = useState(false);

  // ── Subject & Chapter Taxonomy Filter State ────────────────────────────────
  const [selectedSubject, setSelectedSubject] = useState<string>("All");
  const [selectedChapter, setSelectedChapter] = useState<string>("All");
  const [selectedTargetExam, setSelectedTargetExam] = useState<string>("All");
  const [availableChapters, setAvailableChapters] = useState<string[]>([]);

  // Check login on client
  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsLoggedIn(!!localStorage.getItem("auth_token"));
      setIsActivationDismissed(!!localStorage.getItem("dismissed_activation_banner"));
    }
  }, []);

  const handleLogout = () => {
    apiClient.logout();
    setIsLoggedIn(false);
    setSummary(null);
  };

  // Load user summary if logged in
  useEffect(() => {
    if (!isLoggedIn) return;
    apiClient
      .getMyDashboardSummary()
      .then(setSummary)
      .catch(() => {});
  }, [isLoggedIn]);

  // Load available chapters whenever selectedSubject changes
  useEffect(() => {
    async function loadChapters() {
      if (selectedSubject === "All") {
        setAvailableChapters([]);
        return;
      }
      try {
        const chapters = await apiClient.getChapters(selectedSubject);
        setAvailableChapters(chapters || []);
      } catch {
        setAvailableChapters([]);
      }
    }
    loadChapters();
  }, [selectedSubject]);

  // Load exams matching filter strictly from Admin Panel / Database
  const loadExams = useCallback(async () => {
    setIsLoading(true);
    try {
      const isDefaultView = selectedSubject === "All" && selectedChapter === "All";

      let res = await apiClient.getExams({
        subject: selectedSubject !== "All" ? selectedSubject : undefined,
        chapter: selectedChapter !== "All" ? selectedChapter : undefined,
        isFeatured: isDefaultView ? true : undefined,
      });

      // Fallback: If 0 exams are flagged as featured yet on default view, fetch all live exams
      // so student front page is never empty while admin configures featured mocks
      if (isDefaultView && (!res.items || res.items.length === 0)) {
        res = await apiClient.getExams({
          subject: undefined,
          chapter: undefined,
        });
      }

      setExams(res.items || []);
    } catch (err) {
      console.warn("Failed to load exams from API:", err);
      setExams([]);
    } finally {
      setIsLoading(false);
    }
  }, [selectedSubject, selectedChapter]);

  useEffect(() => {
    loadExams();
  }, [loadExams]);

  // Filter chapters so students only see chapters with active tests (count > 0)
  const filteredAvailableChapters = useMemo(() => {
    if (availableChapters.length === 0) return [];
    if (exams.length > 0) {
      const active = availableChapters.filter((chap) =>
        exams.some((e) => {
          const ch = (e.chapter || "").toLowerCase().trim();
          const tEn = (e.title_en || "").toLowerCase();
          return ch === chap.toLowerCase().trim() || tEn.includes(chap.toLowerCase().trim());
        })
      );
      if (active.length > 0) return active;
    }
    return availableChapters;
  }, [availableChapters, exams]);

  // Curate displayed exams for the homepage:
  // When in default view ("All Subjects"), ensure multi-subject diversity (Math, Reasoning, English, GK)
  // and limit to a tight, balanced 4 cards (2x2 grid) so mobile users aren't overwhelmed by repetitive cards.
  const displayedExams = useMemo(() => {
    if (exams.length === 0) return [];

    if (selectedTargetExam !== "All") {
      const targetLower = selectedTargetExam.toLowerCase();
      const filtered = exams.filter((e) => {
        const matchSuitable = e.suitable_for?.some((s) => s.toLowerCase().includes(targetLower));
        const matchCat =
          e.categories?.some(
            (c) =>
              c.name_en?.toLowerCase().includes(targetLower) ||
              c.name_bn?.toLowerCase().includes(targetLower)
          ) || e.category?.name_en?.toLowerCase().includes(targetLower);
        const matchTitle =
          e.title_en?.toLowerCase().includes(targetLower) ||
          e.title_bn?.toLowerCase().includes(targetLower);
        return matchSuitable || matchCat || matchTitle;
      });
      return filtered.slice(0, 6);
    }

    const isDefaultView = selectedSubject === "All" && selectedChapter === "All" && selectedTargetExam === "All";
    if (!isDefaultView) {
      // When filtered by specific subject or chapter, show up to 6 cards
      return exams.slice(0, 6);
    }

    // Default view: Group by subject to round-robin select diverse subjects
    const subjectMap = new Map<string, typeof exams>();
    for (const exam of exams) {
      const subj = exam.subject || "General";
      if (!subjectMap.has(subj)) {
        subjectMap.set(subj, []);
      }
      subjectMap.get(subj)!.push(exam);
    }

    const curated: typeof exams = [];
    const subjects = Array.from(subjectMap.keys());
    let maxLen = 0;
    for (const list of Array.from(subjectMap.values())) {
      if (list.length > maxLen) maxLen = list.length;
    }

    for (let i = 0; i < maxLen && curated.length < 4; i++) {
      for (const subj of subjects) {
        const list = subjectMap.get(subj)!;
        if (i < list.length) {
          curated.push(list[i]);
          if (curated.length === 4) break;
        }
      }
    }

    return curated.length > 0 ? curated : exams.slice(0, 4);
  }, [exams, selectedSubject, selectedChapter, selectedTargetExam]);

  // Handler when user selects a Target Exam from the marquee strip
  const handleSelectTargetExam = (target: string) => {
    setSelectedTargetExam(target);
  };

  // Handler when user selects a Subject
  const handleSelectSubject = (subjectKey: string) => {
    setSelectedSubject(subjectKey);
    setSelectedChapter("All"); // Reset chapter to All when switching subject
  };

  // Handler when user selects a Chapter
  const handleSelectChapter = (chapter: string) => {
    setSelectedChapter(chapter);
  };

  const upcomingLiveTest = exams.find((e) => {
    if (!e.is_scheduled_event || !e.scheduled_end_at) return false;
    return new Date(e.scheduled_end_at) >= new Date();
  });
  const recommendedMock = exams[0] || null;

  const handleDismissActivation = () => {
    setIsActivationDismissed(true);
    if (typeof window !== "undefined") {
      localStorage.setItem("dismissed_activation_banner", "true");
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 pb-6 sm:pb-8 pt-4 px-4 sm:px-6 md:px-8 w-full max-w-3xl mx-auto">
      {/* ── 1. Main Hero Section (Introduction & Primary Actions) ────────── */}
      <HeroBanner isLoggedIn={isLoggedIn} onLogout={handleLogout} />

      {/* ── 2. Independent Target Examinations Section (Clean Running Marquee Strip) ── */}
      <TargetExaminationsSection
        selectedTarget={selectedTargetExam}
        onSelectTarget={handleSelectTargetExam}
      />

      {/* ── Launch Bonus Activation Card for Fresh Signups (0 Completed Attempts) ── */}
      {isLoggedIn && (!summary?.recent_attempts || summary.recent_attempts.length === 0) && !isActivationDismissed && (
        <div className="relative p-5 rounded-2xl bg-gradient-to-r from-brand-primary via-indigo-600 to-indigo-800 text-white shadow-soft border border-indigo-400/30 overflow-hidden animate-in fade-in duration-200">
          <div className="absolute top-0 right-0 -mr-10 -mt-10 w-40 h-40 bg-white/10 rounded-full blur-2xl pointer-events-none" />

          <button
            type="button"
            onClick={handleDismissActivation}
            className="absolute top-3.5 right-3.5 text-indigo-200 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            title="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-400 text-amber-950 shadow-2xs">
                <Gift className="w-3.5 h-3.5" />
                <span>Launch Bonus</span>
              </span>
              <span className="text-xs font-bold text-indigo-200">25 Free Mock Tests Unlocked</span>
            </div>

            <div className="space-y-1 pr-6">
              <h3 className="text-base sm:text-lg font-black tracking-tight leading-snug">
                Ready for your first official simulation?
              </h3>
              <p className="text-xs text-indigo-100 font-normal leading-relaxed max-w-xl">
                Start with a diagnostic mock test to calibrate your speed efficiency, establish your All-Bengal rank, and unlock topic mastery analytics.
              </p>
            </div>

            <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
              <Link
                href={recommendedMock ? `/exam/${recommendedMock.id}?mode=EXAM` : "/exams"}
                className="inline-flex"
              >
                <button
                  type="button"
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-brand-primary-dark font-extrabold text-xs shadow-soft transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
                >
                  <PlayCircle className="w-4 h-4 text-brand-primary" />
                  <span>Start Recommended Starter Mock</span>
                  <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>
              </Link>
              <Link href="/exams" className="text-xs text-indigo-200 hover:text-white font-semibold text-center sm:text-left py-1">
                Explore Full Catalog →
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* ── Live Event Teaser Banner (If a live event is scheduled) ───────── */}
      {upcomingLiveTest && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-rose-50 border-2 border-rose-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 border border-rose-200">
              <Radio className="w-4 h-4 animate-pulse" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-rose-700 uppercase tracking-wide text-[10px] bg-rose-200/70 px-2 py-0.5 rounded-full">
                  Upcoming Live Test
                </span>
                <span className="text-[11px] font-semibold text-emerald-700">100% Free Entry</span>
              </div>
              <p className="font-bold text-slate-900 truncate text-sm">
                {upcomingLiveTest.title_en}
              </p>
            </div>
          </div>

          <Link href="/live-tests" className="shrink-0">
            <button
              type="button"
              className="w-full sm:w-auto px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <span>View Live Arena</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </Link>
        </div>
      )}

      {/* ── Resume In-Progress Mock Card ───────────────────────────────────── */}
      {isLoggedIn && summary?.in_progress && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-3 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5 flex-1 min-w-0">
              <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider flex items-center gap-1">
                <PlayCircle className="w-3.5 h-3.5" />
                {summary.in_progress.attempt_mode === "PRACTICE" ? "Continue Practice Drill" : "Continue Active Test"}
              </span>
              <p className="text-sm font-bold text-slate-900 truncate">
                {summary.in_progress.exam_title_en}
              </p>
              {summary.in_progress.exam_title_bn && (
                <p className="text-xs text-slate-500 font-bengali truncate">
                  {summary.in_progress.exam_title_bn}
                </p>
              )}
            </div>
            <Link href={`/exam/${summary.in_progress.exam_id}`}>
              <Button
                variant="primary"
                size="sm"
                className="text-xs bg-amber-500 hover:bg-amber-600 text-white min-h-[44px] px-3.5 font-bold shadow-xs whitespace-nowrap"
              >
                Resume →
              </Button>
            </Link>
          </div>

          {/* Progress bar */}
          <div className="space-y-1 pt-0.5">
            <div className="flex justify-between text-xs text-slate-600">
              <span>
                {summary.in_progress.answered_count} / {summary.in_progress.total_questions} answered
              </span>
              <span className="flex items-center gap-1 text-amber-700 font-semibold">
                <Timer className="w-3 h-3" />
                {summary.in_progress.attempt_mode === "PRACTICE" || !summary.in_progress.expires_at
                  ? "Self-Paced Practice"
                  : formatRemaining(summary.in_progress.expires_at)}
              </span>
            </div>
            <div className="w-full bg-amber-200/80 rounded-full h-1.5">
              <div
                className="bg-brand-highlight h-1.5 rounded-full transition-all"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round(
                      (summary.in_progress.answered_count /
                        Math.max(1, summary.in_progress.total_questions)) *
                        100
                    )
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ── Mock Test Credits Widget (Dynamic 25-Credit System) ──────────── */}
      {isLoggedIn && (
        <div className="bg-brand-surface-card border border-slate-200 rounded-app p-4 shadow-soft">
          <div className="flex items-center justify-between gap-3 mb-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Coins className="w-4 h-4 text-amber-600" />
              </div>
              <div>
                <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wider block">
                  Mock Test Credits
                </span>
                <span className="text-xs text-slate-600 font-medium">
                  <strong className="text-slate-900 text-sm font-black">
                    {Number(summary?.mock_credits ?? siteConfig.pricing.free.freeTests)}
                  </strong>{" "}
                  / {siteConfig.pricing.free.freeTests} Mocks Left
                </span>
              </div>
            </div>

            <Link href="/profile">
              <span className="text-xs font-bold text-brand-primary hover:text-brand-primary-dark transition-colors flex items-center gap-1 min-h-[36px]">
                <span>Credit Wallet</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          </div>

          {/* Sleek Mini Progress Bar */}
          <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
            <div
              className="bg-gradient-to-r from-amber-500 to-orange-500 h-2 rounded-full transition-all duration-500"
              style={{
                width: `${Math.min(
                  100,
                  Math.max(
                    5,
                    (Number(summary?.mock_credits ?? siteConfig.pricing.free.freeTests) /
                      siteConfig.pricing.free.freeTests) *
                      100
                  )
                )}%`,
              }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium mt-1.5">
            <span>1 Test = 1 Credit</span>
            <span>
              {Math.max(
                0,
                siteConfig.pricing.free.freeTests -
                  Number(summary?.mock_credits ?? siteConfig.pricing.free.freeTests)
              )}{" "}
              Used
            </span>
          </div>
        </div>
      )}

      {/* ── Taxonomy Filter: 4 Major Subjects (Math | English | Reasoning | GK) ── */}
      <SubjectFilter
        selectedSubject={selectedSubject}
        selectedChapter={selectedChapter}
        availableChapters={filteredAvailableChapters}
        onSelectSubject={handleSelectSubject}
        onSelectChapter={handleSelectChapter}
      />

      {/* ── Mock Tests List Header & Symmetrical Cards Grid (8px System) ───── */}
      <div className="space-y-6">
        <div className="flex items-center justify-between pt-1">
          <div>
            <h2 className="text-sm md:text-base font-extrabold text-slate-900">
              {selectedChapter !== "All"
                ? `${selectedChapter} Tests`
                : selectedSubject !== "All"
                ? `${selectedSubject} Practice Tests`
                : selectedTargetExam !== "All"
                ? `${selectedTargetExam} Tests`
                : "Featured Mock Tests"}
            </h2>
            <p className="text-[11px] md:text-xs text-slate-500 font-medium">
              {selectedTargetExam !== "All"
                ? `Showing ${displayedExams.length} tests matching ${selectedTargetExam}`
                : selectedSubject === "All"
                ? `Showing top 4 curated tests across subjects`
                : `Showing ${displayedExams.length} tests in ${selectedSubject}`}
            </p>
          </div>
          <Link
            href="/exams"
            className="text-xs md:text-sm text-brand-primary hover:text-brand-primary-dark font-bold inline-flex items-center min-h-[36px]"
          >
            <span>View All</span>
            <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
          </Link>
        </div>

        {/* Loading Skeleton */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 auto-rows-fr">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-64 bg-slate-100 rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : displayedExams.length === 0 ? (
          <Card className="p-6 text-center space-y-2 bg-white">
            <p className="text-sm font-bold text-slate-800">No mock tests found</p>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              No exams currently match {selectedTargetExam !== "All" ? selectedTargetExam : selectedSubject}{" "}
              {selectedChapter !== "All" ? `> ${selectedChapter}` : ""}.
              Try selecting another exam or reset the filter.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                handleSelectSubject("All");
                setSelectedTargetExam("All");
              }}
              className="text-xs font-bold min-h-[36px] mt-1"
            >
              Show All Tests
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 auto-rows-fr items-stretch" data-testid="exams-list-container">
            {displayedExams.map((exam) => (
              <ExamCard key={exam.id} exam={exam} />
            ))}
          </div>
        )}
      </div>

      {/* ── Recent Performance History ─────────────────────────────────────── */}
      {isLoggedIn && (
        <div className="space-y-2 pt-2 border-t border-slate-200">
          <h2 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-slate-500" />
            Recent Performance
          </h2>

          {!summary || summary.recent_attempts.length === 0 ? (
            <Card className="p-4 text-center bg-white">
              <p className="text-xs text-slate-500">
                Complete your first mock test to see your score &amp; accuracy analysis.
              </p>
            </Card>
          ) : (
            <div className="space-y-2">
              {summary.recent_attempts.map((attempt) => {
                const scoreDisplay =
                  attempt.score !== null
                    ? `${Number(attempt.score).toFixed(2)} / ${attempt.total_marks}`
                    : "—";
                const accuracyDisplay =
                  attempt.accuracy_percentage !== null
                    ? `${Number(attempt.accuracy_percentage).toFixed(1)}%`
                    : "—";

                return (
                  <div
                    key={attempt.attempt_id}
                    className="bg-brand-surface-card border border-slate-200 rounded-app p-3 flex items-center gap-3 shadow-soft"
                  >
                    {attempt.status === "SUBMITTED" ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                    ) : (
                      <Timer className="w-5 h-5 text-amber-500 flex-shrink-0" />
                    )}

                    <div className="flex-1 min-w-0 space-y-0.5">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {attempt.exam_title_en}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Score: <strong className="text-slate-800">{scoreDisplay}</strong>
                        <span className="mx-1.5 text-slate-300">·</span>
                        {accuracyDisplay} accuracy
                      </p>
                    </div>

                    <Link
                      href={`/exam/${attempt.exam_id}/result?attempt=${attempt.attempt_id}`}
                      className="text-xs font-bold text-primary-600 hover:text-primary-800 whitespace-nowrap flex items-center gap-0.5 min-h-[44px] px-1"
                    >
                      View <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── High-Converting 25 Free Mock Tests CTA Banner (or Live Arena for Aspirants) ── */}
      {!isLoggedIn ? (
        <div className="bg-gradient-to-r from-brand-primary via-indigo-600 to-indigo-800 rounded-2xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-soft border border-indigo-400/30">
          <div className="space-y-1.5 max-w-lg">
            <span className="text-amber-300 text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5" /> Launch Offer · 100% Free
            </span>
            <h3 className="text-base sm:text-lg font-black tracking-tight leading-snug">
              Start Your WBPSC &amp; WBCS Prep — Get 25 Free Mock Tests on Sign Up
            </h3>
            <p className="text-xs text-indigo-100 font-normal leading-relaxed">
              Instant access to official TCS-iON pattern full mocks, instant solutions, and All-Bengal rank prediction. No credit card required.
            </p>
          </div>
          <Link href="/signup" className="shrink-0">
            <Button
              variant="secondary"
              size="sm"
              className="w-full sm:w-auto text-xs font-black bg-white hover:bg-slate-100 text-brand-primary min-h-[44px] px-5 py-2.5 rounded-xl shadow-soft whitespace-nowrap cursor-pointer active:scale-[0.98]"
            >
              Claim 25 Free Mocks →
            </Button>
          </Link>
        </div>
      ) : (
        <div className="bg-slate-900 rounded-2xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-soft border border-slate-800">
          <div className="space-y-1.5 max-w-lg">
            <span className="text-rose-400 text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 animate-pulse" /> Live Competition
            </span>
            <h3 className="text-base sm:text-lg font-black tracking-tight leading-snug">
              All-Bengal Live Mock Arena
            </h3>
            <p className="text-xs text-slate-400 font-normal leading-relaxed">
              Compete with thousands of West Bengal aspirants under real exam pressure with live leaderboards and percentile analysis.
            </p>
          </div>
          <Link href="/live-tests" className="shrink-0">
            <Button
              variant="secondary"
              size="sm"
              className="w-full sm:w-auto text-xs font-black bg-rose-600 hover:bg-rose-700 text-white min-h-[44px] px-5 py-2.5 rounded-xl shadow-soft whitespace-nowrap cursor-pointer active:scale-[0.98]"
            >
              Enter Live Arena →
            </Button>
          </Link>
        </div>
      )}
    </div>
  );
};
