"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Coins,
  Target,
  Zap,
  Award,
  TrendingUp,
  Clock,
  ArrowRight,
  LogOut,
  ChevronRight,
  Sparkles,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Trophy,
  Shield,
  Layers,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  AdvancedStudentAnalytics,
  LeaderboardResponse,
  StudentMistakeItem,
  TestHistoryItem,
  UserProfile,
} from "@/types";

export const StudentProfileView: React.FC = () => {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  // Data states
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [analytics, setAnalytics] = useState<AdvancedStudentAnalytics | null>(null);
  const [history, setHistory] = useState<TestHistoryItem[]>([]);
  const [mistakes, setMistakes] = useState<StudentMistakeItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(null);
  const [activeTab, setActiveTab] = useState<"ANALYTICS" | "MISTAKES" | "LEADERBOARD">("ANALYTICS");
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);

  useEffect(() => {
    async function loadData() {
      const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
      if (!token) {
        setIsLoggedIn(false);
        setIsLoading(false);
        return;
      }

      setIsLoggedIn(true);
      setIsLoading(true);

      try {
        const [meRes, advRes, histRes, mistRes, lbRes] = await Promise.allSettled([
          apiClient.getMe(),
          apiClient.getMyAdvancedAnalytics(),
          apiClient.getMyHistory(),
          apiClient.getMyMistakes(),
          apiClient.getLeaderboard(),
        ]);

        if (meRes.status === "fulfilled" && meRes.value) {
          setUserProfile(meRes.value);
        }
        if (advRes.status === "fulfilled" && advRes.value) {
          setAnalytics(advRes.value);
        }
        if (histRes.status === "fulfilled" && Array.isArray(histRes.value)) {
          setHistory(histRes.value);
        }
        if (mistRes.status === "fulfilled" && Array.isArray(mistRes.value)) {
          setMistakes(mistRes.value);
        }
        if (lbRes.status === "fulfilled" && lbRes.value) {
          setLeaderboard(lbRes.value);
        }
      } catch (err) {
        console.error("Failed to load student profile analytics:", err);
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, []);

  const handleLogout = () => {
    apiClient.logout();
    setIsLoggedIn(false);
    setUserProfile(null);
    router.push("/login");
  };

  // Safe metrics fallbacks
  const mockCredits = Number(analytics?.mock_credits ?? userProfile?.mock_credits ?? 20);
  const totalCredits = Number(analytics?.total_credits ?? 20);
  const overallAccuracy = Number(analytics?.overall_accuracy ?? 0);
  const avgSpeed = Number(analytics?.speed?.avg_seconds_per_question ?? 42);
  const testsCompleted = Number(analytics?.total_tests_completed ?? history.length ?? 0);
  const totalMocksAvailable = 25;

  // Fallback syllabus topic benchmarks if student hasn't taken tests yet
  const displayTopics =
    analytics?.topic_accuracy && analytics.topic_accuracy.length > 0
      ? analytics.topic_accuracy
      : [
          { topic: "Arithmetic & Math", subject: "Mathematics", correct: 0, total: 0, accuracy: 0 },
          { topic: "Indian Polity & Constitution", subject: "Polity", correct: 0, total: 0, accuracy: 0 },
          { topic: "Modern Indian History & INM", subject: "History", correct: 0, total: 0, accuracy: 0 },
          { topic: "General Science & Tech", subject: "Science", correct: 0, total: 0, accuracy: 0 },
          { topic: "English Grammar & Vocab", subject: "English", correct: 0, total: 0, accuracy: 0 },
        ];

  // Recent 5 mock evaluations
  const recentTrends =
    analytics?.trends && analytics.trends.length > 0
      ? analytics.trends.slice(-5).reverse()
      : history.slice(0, 5).map((h) => ({
          attempt_id: h.attempt_id,
          exam_title: h.exam_title_en,
          date: h.submitted_at
            ? new Date(h.submitted_at).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
              })
            : "Recent",
          score: h.score ?? 0,
          total_marks: h.total_marks ?? 100,
          percentage:
            h.score !== null && h.total_marks > 0
              ? Math.round((h.score / h.total_marks) * 100)
              : 0,
        }));

  // Not Logged In State
  if (!isLoading && !isLoggedIn) {
    return (
      <div className="bg-brand-surface-base min-h-screen flex items-center justify-center p-4">
        <div className="bg-white rounded-app shadow-soft max-w-md w-full p-8 text-center space-y-6 border border-slate-100">
          <div className="w-16 h-16 bg-brand-primary-light text-brand-primary rounded-2xl mx-auto flex items-center justify-center shadow-xs">
            <Coins className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Aspirant Student Profile
            </h1>
            <p className="text-sm text-slate-500 leading-relaxed">
              Sign in to claim your <strong>20 Free Mock Credits</strong>, track topic mastery, speed
              efficiency, and review verified AI step-by-step solutions.
            </p>
          </div>
          <div className="space-y-3 pt-2">
            <Link href="/login?redirect=/profile" className="block">
              <button className="w-full py-3.5 px-4 bg-brand-primary hover:bg-brand-primary-dark text-white font-bold rounded-xl shadow-soft transition-all active:scale-[0.99] text-sm">
                Sign In to Your Account
              </button>
            </Link>
            <Link href="/signup?redirect=/profile" className="block">
              <button className="w-full py-3.5 px-4 bg-brand-surface-base hover:bg-slate-100 text-slate-800 font-bold rounded-xl border border-slate-200 transition-all text-sm">
                Create Free Account (20 Credits)
              </button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-brand-surface-base min-h-screen pb-24 text-slate-800 antialiased overflow-x-hidden">
      <div className="w-full max-w-3xl mx-auto px-4 md:px-6 overflow-hidden pt-8 space-y-8">
        {/* ── 1. Page Header & Profile Section ────────────────────────────── */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 w-full">
          {/* Greeting Profile Card */}
          <div className="flex-1 min-w-0 flex items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-brand-primary-light text-brand-primary font-black text-2xl sm:text-3xl flex items-center justify-center shadow-soft border-2 border-brand-primary/20 shrink-0 select-none">
              {(userProfile?.full_name || userProfile?.email || "A").charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-brand-accent bg-brand-accent/10 border border-brand-accent/20 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  WB Aspirant
                </span>
                {leaderboard?.my_rank && (
                  <span className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <Trophy className="w-3 h-3 text-amber-500" />
                    Bengal Rank #{leaderboard.my_rank}
                  </span>
                )}
              </div>
              <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight mt-1 truncate md:whitespace-normal md:overflow-visible">
                Welcome back, {userProfile?.full_name?.split(" ")[0] || "Aspirant"}!
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 font-medium truncate">
                {userProfile?.email}
              </p>
            </div>

            <button
              onClick={handleLogout}
              className="ml-auto p-2.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
              title="Sign Out"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>

          {/* The Credit Wallet Card (Right Side) */}
          <div className="shrink-0 w-full md:w-auto md:min-w-[320px] max-w-full bg-gradient-to-r from-amber-500 via-amber-500 to-orange-400 text-white rounded-app shadow-soft p-5 relative overflow-hidden transition-all hover:shadow-md">
            {/* Ambient Background Accent */}
            <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-white/10 rounded-full blur-xl pointer-events-none" />

            <div className="flex items-start justify-between gap-3 relative z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0 shadow-inner">
                  <Coins className="w-5 h-5 text-white" />
                </div>
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-100 block">
                    Mock Credit Wallet
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl sm:text-3xl font-black text-white leading-none">
                      {mockCredits}
                    </span>
                    <span className="text-xs font-bold text-amber-100">
                      / {totalCredits} Credits
                    </span>
                  </div>
                </div>
              </div>

              {/* Upgrade / Get More Ghost Button */}
              <button
                onClick={() => setIsUpgradeModalOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-xs border border-white/30 text-xs font-bold text-white transition-all active:scale-95 flex items-center gap-1 shadow-xs"
              >
                <span>Get More</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Wallet Progress Strip */}
            <div className="space-y-1.5 mt-4 relative z-10">
              <div className="w-full bg-black/15 rounded-full h-2 overflow-hidden p-0.5">
                <div
                  className="bg-white h-full rounded-full transition-all duration-500 shadow-xs"
                  style={{
                    width: `${Math.min(100, Math.max(5, (mockCredits / totalCredits) * 100))}%`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-medium text-amber-100">
                <span>1 Test = 1 Credit</span>
                <span>{totalCredits - mockCredits} Used</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Sub Navigation Tabs (Bulletproof Horizontal Scroll) ──────────── */}
        <div className="flex overflow-x-auto gap-2 pb-3 w-full [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] border-b border-slate-200/80">
          <button
            onClick={() => setActiveTab("ANALYTICS")}
            className={`flex items-center gap-2 px-4 py-2 rounded-full font-semibold text-sm shrink-0 whitespace-nowrap transition-colors min-h-[44px] ${
              activeTab === "ANALYTICS"
                ? "bg-brand-primary text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Performance Analytics</span>
          </button>

          <button
            onClick={() => setActiveTab("MISTAKES")}
            className={`flex items-center gap-2 px-4 py-2 rounded-full font-semibold text-sm shrink-0 whitespace-nowrap transition-colors min-h-[44px] ${
              activeTab === "MISTAKES"
                ? "bg-brand-primary text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            }`}
          >
            <XCircle className="w-4 h-4 text-rose-500" />
            <span>Mistakes Notebook ({mistakes.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("LEADERBOARD")}
            className={`flex items-center gap-2 px-4 py-2 rounded-full font-semibold text-sm shrink-0 whitespace-nowrap transition-colors min-h-[44px] ${
              activeTab === "LEADERBOARD"
                ? "bg-brand-primary text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            }`}
          >
            <Trophy className="w-4 h-4 text-amber-500" />
            <span>All-Bengal Leaderboard</span>
          </button>
        </div>

        {/* ── TAB 1: PERFORMANCE ANALYTICS (MAIN VIEW) ────────────────────── */}
        {activeTab === "ANALYTICS" && (
          <div className="space-y-8 animate-in fade-in duration-200">
            {/* ── 2. Analytics Grid (The High-Level Metrics) ────────────────── */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mt-8">
              {/* Card 1: Overall Accuracy */}
              <div className="bg-white rounded-app shadow-soft p-5 border border-slate-100 flex flex-col justify-between space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Overall Accuracy
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-brand-primary-light text-brand-primary flex items-center justify-center">
                    <Target className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-3xl sm:text-4xl font-extrabold text-brand-primary tracking-tight">
                    {Number(overallAccuracy || 0).toFixed(1)}%
                  </div>
                  <p className="text-xs text-slate-500 font-medium mt-1">
                    Across all attempted mock exam questions
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <Sparkles className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                  <span>Target benchmark for Prelims: ≥ 75%</span>
                </div>
              </div>

              {/* Card 2: Speed */}
              <div className="bg-white rounded-app shadow-soft p-5 border border-slate-100 flex flex-col justify-between space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Time Efficiency (Speed)
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <Zap className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight flex items-baseline gap-1.5">
                    <span>{avgSpeed}</span>
                    <span className="text-base sm:text-lg font-bold text-slate-400">
                      sec / question
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium mt-1">
                    Average pace measured during official mocks
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-100">
                  {avgSpeed <= 45 ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-accent bg-brand-accent/10 px-2 py-0.5 rounded-full">
                      <TrendingUp className="w-3 h-3" />
                      Faster than average (≤ 45s optimal)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                      <Clock className="w-3 h-3" />
                      Pacing focus: Aim for ≤ 45s
                    </span>
                  )}
                </div>
              </div>

              {/* Card 3: Tests Attempted */}
              <div className="bg-white rounded-app shadow-soft p-5 border border-slate-100 flex flex-col justify-between space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Tests Attempted
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Award className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <div className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight flex items-baseline gap-1.5">
                    <span>{testsCompleted}</span>
                    <span className="text-base sm:text-lg font-bold text-slate-400">
                      / {totalMocksAvailable} Completed
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium mt-1">
                    Evaluated full mock test sessions
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <Coins className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>{mockCredits} credits ready for upcoming drills</span>
                </div>
              </div>
            </div>

            {/* ── 3. Topic-Wise Mastery (Custom Tailwind Progress Bars) ──────── */}
            <div className="bg-white rounded-app shadow-soft p-6 sm:p-7 border border-slate-100 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                    <Target className="w-5 h-5 text-brand-primary" />
                    <span>Topic-Wise Mastery</span>
                  </h2>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Performance breakdown across syllabus subjects &amp; chapters
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-400 self-start sm:self-auto">
                  {displayTopics.length} Core Topics
                </span>
              </div>

              <div className="space-y-4 pt-1">
                {displayTopics.map((item, idx) => {
                  const acc = Math.round(Number(item.accuracy || 0));
                  const isMastered = acc >= 70;
                  const isNeedsPractice = acc < 50 && item.total > 0;

                  return (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl border border-slate-100 bg-brand-surface-base/60 space-y-2 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {item.topic}
                          </span>
                          {item.subject && (
                            <span className="text-[10px] font-bold text-slate-500 bg-slate-200/80 px-2 py-0.5 rounded-md uppercase tracking-wider">
                              {item.subject}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 ml-auto">
                          {isMastered && (
                            <span className="text-[10px] font-bold text-brand-accent bg-brand-accent/10 border border-brand-accent/20 px-2 py-0.5 rounded-full">
                              Mastered
                            </span>
                          )}
                          {isNeedsPractice && (
                            <span className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                              Needs Practice
                            </span>
                          )}
                          <span className="text-sm font-extrabold text-slate-900 min-w-[40px] text-right">
                            {acc}%
                          </span>
                        </div>
                      </div>

                      {/* Custom Tailwind Progress Bar */}
                      <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                        <div
                          className="bg-brand-primary h-2.5 rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.min(100, Math.max(item.total > 0 ? 4 : 0, acc))}%`,
                          }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium pt-0.5">
                        <span>
                          {item.total > 0
                            ? `${item.correct} of ${item.total} questions answered correctly`
                            : "Take a mock test to evaluate this topic"}
                        </span>
                        <span className="text-slate-400">Target: ≥ 70%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ── 4. Recent Test History (Trend List) ────────────────────────── */}
            <div className="bg-white rounded-app shadow-soft p-6 sm:p-7 border border-slate-100 space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                    <Clock className="w-5 h-5 text-brand-primary" />
                    <span>Recent Activity</span>
                  </h2>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Your last 5 mock test evaluations and scorecards
                  </p>
                </div>

                <Link
                  href="/exams"
                  className="text-xs font-bold text-brand-primary hover:text-brand-primary-dark flex items-center gap-1 transition-colors"
                >
                  <span>Browse Catalog</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {recentTrends.length === 0 ? (
                <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-xl space-y-2 border border-slate-100">
                  <p className="font-bold text-sm text-slate-700">No mock tests attempted yet</p>
                  <p className="text-xs text-slate-500">
                    Start your first official drill using your 20 free credits to generate performance trends.
                  </p>
                  <div className="pt-2">
                    <Link href="/exams">
                      <button className="px-4 py-2 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-xs">
                        Start First Mock Test
                      </button>
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {recentTrends.map((test, index) => {
                    const isHigh = test.percentage >= 70;
                    const isMedium = test.percentage >= 50 && test.percentage < 70;

                    return (
                      <div
                        key={test.attempt_id || index}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-4 rounded-xl hover:bg-slate-50/80 border border-slate-100 transition-colors gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <h3 className="font-bold text-slate-900 text-sm sm:text-base leading-tight">
                            {test.exam_title}
                          </h3>
                          <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
                            <span>{test.date}</span>
                            <span>•</span>
                            <span>Official Mock Evaluation</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-0 border-slate-100">
                          <div className="text-left sm:text-right">
                            <span className="font-extrabold text-slate-900 text-sm sm:text-base block">
                              {test.score} / {test.total_marks}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-400 block">
                              {test.percentage}% Score
                            </span>
                          </div>

                          {/* Status Badge */}
                          {isHigh ? (
                            <span className="bg-brand-accent/10 text-brand-accent border border-brand-accent/20 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap">
                              Excellent (≥70%)
                            </span>
                          ) : isMedium ? (
                            <span className="bg-brand-highlight/10 text-brand-highlight border border-brand-highlight/20 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap">
                              Average (50-69%)
                            </span>
                          ) : (
                            <span className="bg-rose-50 text-rose-700 border border-rose-200 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap">
                              Needs Review (&lt;50%)
                            </span>
                          )}

                          {test.attempt_id && (
                            <Link
                              href={`/exam/${test.attempt_id}/result`}
                              className="p-1.5 text-slate-400 hover:text-brand-primary rounded-lg transition-colors"
                              title="View full scorecard and step-by-step solutions"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </Link>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── TAB 2: MISTAKES NOTEBOOK ────────────────────────────────────── */}
        {activeTab === "MISTAKES" && (
          <div className="bg-white rounded-app shadow-soft p-6 sm:p-7 border border-slate-100 space-y-5 animate-in fade-in duration-200">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <XCircle className="w-5 h-5 text-rose-500" />
                  <span>Personal Mistakes Notebook</span>
                </h2>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Review incorrect questions with step-by-step verified derivations
                </p>
              </div>
              <span className="text-xs font-bold text-slate-500">
                {mistakes.length} Logged Mistakes
              </span>
            </div>

            {mistakes.length === 0 ? (
              <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-xl space-y-1">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                <p className="font-bold text-slate-800 text-sm">Mistakes Notebook is Clean</p>
                <p className="text-xs text-slate-400">
                  Questions answered incorrectly in full mocks will automatically appear here with AI derivations.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {mistakes.map((m) => (
                  <div
                    key={m.question_id}
                    className="p-4 rounded-xl border border-rose-100 bg-rose-50/20 space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-500">{m.subject || "General"}</span>
                      <span className="font-semibold text-rose-600">
                        Exam: {m.exam_title}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 leading-snug">
                      {m.statement_en}
                    </p>
                    {m.statement_bn && (
                      <p className="text-xs font-bengali leading-[1.68] text-slate-700">
                        {m.statement_bn}
                      </p>
                    )}
                    <div className="flex items-center gap-4 text-xs pt-1 border-t border-slate-100">
                      <span className="text-rose-600 font-bold">
                        Your Choice: Option {m.user_selected_key || "None"}
                      </span>
                      <span className="text-emerald-700 font-bold">
                        Correct: Option {m.correct_key}
                      </span>
                    </div>
                    {m.explanation_en && (
                      <div className="bg-white p-3 rounded-lg border border-slate-200 text-xs text-slate-600 space-y-1">
                        <strong className="text-slate-900 block font-bold">Step-by-Step Derivation:</strong>
                        <p>{m.explanation_en}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── TAB 3: LEADERBOARD ──────────────────────────────────────────── */}
        {activeTab === "LEADERBOARD" && (
          <div className="bg-white rounded-app shadow-soft p-6 sm:p-7 border border-slate-100 space-y-5 animate-in fade-in duration-200">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" />
                  <span>All-Bengal WBCS Aspirants Leaderboard</span>
                </h2>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  State-wide percentile and rankings updated after each official attempt
                </p>
              </div>
              {leaderboard?.my_rank && (
                <span className="text-xs font-bold text-brand-primary bg-brand-primary-light px-3 py-1 rounded-full">
                  Your Rank #{leaderboard.my_rank}
                </span>
              )}
            </div>

            <div className="divide-y divide-slate-100">
              {leaderboard?.entries?.slice(0, 10).map((entry, idx) => (
                <div
                  key={entry.user_id}
                  className={`py-3.5 px-3 flex items-center justify-between rounded-xl transition-colors ${
                    entry.user_id === userProfile?.id
                      ? "bg-brand-primary-light/40 font-bold"
                      : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-7 h-7 rounded-lg text-xs font-black flex items-center justify-center ${
                        idx === 0
                          ? "bg-amber-400 text-amber-950 shadow-xs"
                          : idx === 1
                          ? "bg-slate-300 text-slate-800"
                          : idx === 2
                          ? "bg-amber-700 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {entry.rank}
                    </span>
                    <div>
                      <span className="text-sm font-bold text-slate-900 block">
                        {entry.full_name}
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium">
                        {entry.tests_completed} Mocks Evaluated
                      </span>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-sm font-extrabold text-brand-primary block">
                      {Number(entry.total_score || 0).toFixed(1)} Pts
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium">
                      {Number(entry.average_accuracy || 0).toFixed(0)}% Accuracy
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── Credit Upgrade Modal ────────────────────────────────────────── */}
      {isUpgradeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-app max-w-md w-full p-6 shadow-soft border border-slate-100 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                  <Coins className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Mock Test Credits
                  </h3>
                  <p className="text-xs text-slate-400 font-medium">
                    20 Free Mocks Allotted on Registration
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsUpgradeModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                ✕
              </button>
            </div>

            <div className="p-4 bg-amber-50 rounded-xl border border-amber-200/80 space-y-2 text-xs text-amber-900">
              <div className="font-extrabold flex items-center justify-between text-sm text-amber-950">
                <span>Current Balance:</span>
                <span className="text-amber-800">{mockCredits} Credits</span>
              </div>
              <p className="text-[11px] leading-relaxed text-amber-800">
                Every registered aspirant receives 20 free official full-length mock tests.
                Each mock test deduction is strictly protected by transactional pessimistic locking.
              </p>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                Upcoming Subscriptions (Coming Soon)
              </h4>
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-900">Unlimited WBCS Annual Pass</p>
                  <p className="text-[11px] text-slate-500">Unlimited mocks + instant AI derivations</p>
                </div>
                <span className="text-xs font-extrabold text-brand-primary">₹499 / Year</span>
              </div>
            </div>

            <button
              onClick={() => setIsUpgradeModalOpen(false)}
              className="w-full py-3 bg-brand-primary hover:bg-brand-primary-dark text-white text-xs font-bold rounded-xl shadow-soft transition-all"
            >
              Continue Practicing
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
