"use client";

import React, { useCallback, useEffect, useState } from "react";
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
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { DashboardSummary, ExamListItem, MajorSubject } from "@/types";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ExamCard } from "@/components/exam/ExamCard";
import { SubjectFilter } from "@/components/dashboard/SubjectFilter";
import { HeroBanner } from "@/components/dashboard/HeroBanner";
import { TargetExaminationsSection } from "@/components/dashboard/TargetExaminationsSection";

// Helper to format remaining time
function formatRemaining(expiresAt: string): string {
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

  // ── Subject & Chapter Taxonomy Filter State ────────────────────────────────
  const [selectedSubject, setSelectedSubject] = useState<string>("All");
  const [selectedChapter, setSelectedChapter] = useState<string>("All");
  const [availableChapters, setAvailableChapters] = useState<string[]>([]);

  // Check login on client
  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsLoggedIn(!!localStorage.getItem("auth_token"));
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

  // Handler when user selects a Subject
  const handleSelectSubject = (subjectKey: string) => {
    setSelectedSubject(subjectKey);
    setSelectedChapter("All"); // Reset chapter to All when switching subject
  };

  // Handler when user selects a Chapter
  const handleSelectChapter = (chapter: string) => {
    setSelectedChapter(chapter);
  };

  return (
    <div className="space-y-4 sm:space-y-6 pb-28 pt-4 px-4 sm:px-6 md:px-8 w-full max-w-3xl mx-auto">
      {/* ── 1. Main Hero Section (Introduction & Primary Actions) ────────── */}
      <HeroBanner isLoggedIn={isLoggedIn} onLogout={handleLogout} />

      {/* ── 2. Independent Target Examinations Section (Continuous Coverage) ── */}
      <TargetExaminationsSection />

      {/* ── Resume In-Progress Mock Card ───────────────────────────────────── */}
      {isLoggedIn && summary?.in_progress && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-3 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5 flex-1 min-w-0">
              <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider flex items-center gap-1">
                <PlayCircle className="w-3.5 h-3.5" /> Continue Active Test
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
                {formatRemaining(summary.in_progress.expires_at)}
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

      {/* ── Mock Test Credits Widget (Dynamic 20-Credit System) ──────────── */}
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
                    {Number(summary?.mock_credits ?? 20)}
                  </strong>{" "}
                  / 20 Mocks Left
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
                  Math.max(5, (Number(summary?.mock_credits ?? 20) / 20) * 100)
                )}%`,
              }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium mt-1.5">
            <span>1 Test = 1 Credit</span>
            <span>{Math.max(0, 20 - Number(summary?.mock_credits ?? 20))} Used</span>
          </div>
        </div>
      )}

      {/* ── Taxonomy Filter: 4 Major Subjects (Math | English | Reasoning | GK) ── */}
      <SubjectFilter
        selectedSubject={selectedSubject}
        selectedChapter={selectedChapter}
        availableChapters={availableChapters}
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
                : "Featured Mock Tests"}
            </h2>
            <p className="text-[11px] md:text-xs text-slate-500">
              {exams.length} test{exams.length === 1 ? "" : "s"} found for your preparation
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
        ) : exams.length === 0 ? (
          <Card className="p-6 text-center space-y-2 bg-white">
            <p className="text-sm font-bold text-slate-800">No mock tests found</p>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              No exams currently match {selectedSubject} {selectedChapter !== "All" ? `> ${selectedChapter}` : ""}.
              Try selecting another subject or reset the filter.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleSelectSubject("All")}
              className="text-xs font-bold min-h-[36px] mt-1"
            >
              Show All Tests
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 auto-rows-fr items-stretch" data-testid="exams-list-container">
            {exams.map((exam) => (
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

      {/* ── Topic-wise Practice Banner ───────────────────────────────────────── */}
      <div className="bg-slate-900 rounded-2xl p-4 text-white flex items-center justify-between shadow-xs">
        <div className="space-y-1">
          <span className="text-amber-400 text-xs font-bold uppercase tracking-wider flex items-center">
            <Sparkles className="w-3 h-3 mr-1" /> Quick Practice
          </span>
          <h3 className="text-sm font-bold">Topic-Wise Tests</h3>
          <p className="text-xs text-slate-400">
            Math, English, Reasoning &amp; General Studies
          </p>
        </div>
        <Link href="/exams?type=TOPIC_PRACTICE">
          <Button
            variant="secondary"
            size="sm"
            className="text-xs font-bold whitespace-nowrap min-h-[44px]"
          >
            Practice
          </Button>
        </Link>
      </div>
    </div>
  );
};
