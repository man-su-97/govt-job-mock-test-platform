"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  User,
  Award,
  BookOpen,
  CheckCircle2,
  XCircle,
  TrendingUp,
  AlertTriangle,
  Clock,
  ArrowRight,
  Shield,
  LogOut,
  Target,
  Trophy,
  Medal,
  ChevronRight,
  Coins,
  Zap,
  Gauge,
  Sparkles,
  BarChart3,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import {
  AdvancedStudentAnalytics,
  LeaderboardEntry,
  LeaderboardResponse,
  StudentAnalytics,
  StudentMistakeItem,
  TestHistoryItem,
  UserProfile,
} from "@/types";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

type ProfileTab = "ANALYTICS" | "MISTAKES" | "HISTORY" | "LEADERBOARD";

export const ProfileView: React.FC = () => {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ProfileTab>("ANALYTICS");
  const [isLoading, setIsLoading] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  // Data states
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [analytics, setAnalytics] = useState<StudentAnalytics | null>(null);
  const [advAnalytics, setAdvAnalytics] = useState<AdvancedStudentAnalytics | null>(null);
  const [history, setHistory] = useState<TestHistoryItem[]>([]);
  const [mistakes, setMistakes] = useState<StudentMistakeItem[]>([]);
  const [mistakeFilter, setMistakeFilter] = useState<string>("All");
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(null);

  // Check login and fetch data
  useEffect(() => {
    async function loadProfileData() {
      const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
      if (!token) {
        setIsLoggedIn(false);
        setIsLoading(false);
        return;
      }

      setIsLoggedIn(true);
      setIsLoading(true);

      try {
        const [me, ana, hist, mists, lb, adv] = await Promise.allSettled([
          apiClient.getMe(),
          apiClient.getAnalytics(),
          apiClient.getMyHistory(),
          apiClient.getMyMistakes(),
          apiClient.getLeaderboard(),
          apiClient.getMyAdvancedAnalytics(),
        ]);

        setUserProfile(me.status === "fulfilled" && me.value ? me.value : null);
        setAnalytics(ana.status === "fulfilled" && ana.value ? ana.value : null);
        setAdvAnalytics(adv.status === "fulfilled" && adv.value ? adv.value : null);
        setHistory(hist.status === "fulfilled" && Array.isArray(hist.value) ? hist.value : []);
        setMistakes(mists.status === "fulfilled" && Array.isArray(mists.value) ? mists.value : []);
        setLeaderboard(lb.status === "fulfilled" && lb.value ? lb.value : null);
      } catch (err) {
        console.error("Failed to load profile data", err);
        setUserProfile(null);
        setAnalytics(null);
        setAdvAnalytics(null);
        setHistory([]);
        setMistakes([]);
        setLeaderboard(null);
      } finally {
        setIsLoading(false);
      }
    }

    loadProfileData();
  }, []);

  const handleLogout = () => {
    apiClient.logout();
    setIsLoggedIn(false);
    setUserProfile(null);
    router.push("/login");
  };

  // Filtered mistakes
  const filteredMistakes = mistakes.filter((m) => {
    if (mistakeFilter === "All") return true;
    return (m.subject || "").toLowerCase() === mistakeFilter.toLowerCase();
  });

  // Not logged in view
  if (!isLoading && !isLoggedIn) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50">
        <Card className="max-w-sm w-full p-6 text-center space-y-4 bg-white shadow-md">
          <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-2xl mx-auto flex items-center justify-center border border-emerald-200">
            <User className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-slate-900">Sign In to View Profile</h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Track your test history, review past mistakes, inspect your weak &amp; strong sections, and check your rank on the All-Bengal Leaderboard.
            </p>
          </div>
          <div className="space-y-2 pt-2">
            <Link href="/login?redirect=/profile" className="block">
              <Button variant="primary" size="sm" className="w-full text-xs min-h-[44px] font-bold">
                Sign In with Existing Account
              </Button>
            </Link>
            <Link href="/signup?redirect=/profile" className="block">
              <Button variant="secondary" size="sm" className="w-full text-xs min-h-[44px] font-bold">
                Create Free Aspirant Account
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-28 pt-4 px-4 sm:px-6 md:px-8 w-full max-w-3xl mx-auto">
      {/* ── Student Header Card ────────────────────────────────────────────── */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white rounded-2xl p-4 md:p-6 shadow-md space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3 md:space-x-4">
            <div className="w-12 h-12 md:w-14 md:h-14 rounded-xl bg-emerald-600 text-white font-extrabold flex items-center justify-center text-lg md:text-xl shadow-sm border border-emerald-400/40 flex-shrink-0">
              {(userProfile?.full_name || userProfile?.email || "A").charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h1 className="text-base md:text-lg font-extrabold text-white truncate">
                {userProfile?.full_name || "Aspirant"}
              </h1>
              <p className="text-xs md:text-sm text-slate-400 truncate">{userProfile?.email}</p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-800/80 rounded-xl transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
            title="Sign Out"
          >
            <LogOut className="w-4 h-4 md:w-5 md:h-5" />
          </button>
        </div>

        {/* Badges / Batch info */}
        <div className="flex items-center space-x-2 pt-1 border-t border-slate-700/60 text-xs md:text-sm flex-wrap gap-y-1">
          <span className="inline-flex items-center gap-1 text-[11px] md:text-xs font-semibold text-emerald-300 bg-emerald-950/60 border border-emerald-800/80 px-2.5 py-0.5 rounded-full">
            <Shield className="w-3 h-3 md:w-3.5 md:h-3.5 text-emerald-400" />
            WB Aspirant Member
          </span>
          {leaderboard?.my_rank && (
            <span className="inline-flex items-center gap-1 text-[11px] md:text-xs font-bold text-amber-300 bg-amber-950/60 border border-amber-800/80 px-2.5 py-0.5 rounded-full">
              <Trophy className="w-3 h-3 md:w-3.5 md:h-3.5 text-amber-400" />
              Bengal Rank #{leaderboard.my_rank}
            </span>
          )}
        </div>
      </div>

      {/* ── Mock Test Credits Economy Card (20 Free Mocks on Signup) ─────── */}
      <div className="bg-gradient-to-br from-indigo-900 via-indigo-800 to-violet-900 text-white rounded-2xl p-4 sm:p-5 shadow-soft border border-indigo-700/50 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-black shadow-sm shrink-0">
              <Coins className="w-5 h-5 text-amber-900" />
            </div>
            <div>
              <span className="text-[10px] sm:text-xs font-bold text-amber-300 uppercase tracking-wider block">
                Mock Test Balance
              </span>
              <h2 className="text-base sm:text-lg font-black text-white leading-tight">
                {advAnalytics?.mock_credits ?? userProfile?.mock_credits ?? 20} / {advAnalytics?.total_credits ?? 20} Credits Available
              </h2>
            </div>
          </div>
          <span className="text-[11px] sm:text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 whitespace-nowrap">
            1 Test = 1 Credit
          </span>
        </div>

        {/* Credit Progress Bar */}
        <div className="space-y-1.5 pt-0.5">
          <div className="w-full bg-white/10 rounded-full h-2.5 overflow-hidden">
            <div
              className="bg-gradient-to-r from-amber-400 via-emerald-400 to-teal-300 h-2.5 rounded-full transition-all duration-500"
              style={{
                width: `${Math.min(100, Math.max(5, (((advAnalytics?.mock_credits ?? userProfile?.mock_credits ?? 20) / 20) * 100)))}%`,
              }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] sm:text-xs text-indigo-200">
            <span>20 Free Mocks Allotted upon Signup</span>
            <span className="font-semibold text-white">
              {20 - (advAnalytics?.mock_credits ?? userProfile?.mock_credits ?? 20)} Used
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-indigo-200/80 pt-1 border-t border-indigo-700/40">
          <span>💡 Full official mock tests cost 1 credit. Practice mode with AI solutions is unlimited.</span>
        </div>
      </div>

      {/* ── Sub-Navigation Tabs ────────────────────────────────────────────── */}
      <div className="flex space-x-1.5 bg-slate-200/80 p-1.5 rounded-xl overflow-x-auto no-scrollbar">
        <button
          onClick={() => setActiveTab("ANALYTICS")}
          className={`flex-1 py-2.5 px-3 text-xs md:text-sm font-bold rounded-lg transition-all min-h-[44px] flex items-center justify-center space-x-1.5 whitespace-nowrap ${
            activeTab === "ANALYTICS"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5 md:w-4 md:h-4" />
          <span>Analytics</span>
        </button>

        <button
          onClick={() => setActiveTab("MISTAKES")}
          className={`flex-1 py-2.5 px-3 text-xs md:text-sm font-bold rounded-lg transition-all min-h-[44px] flex items-center justify-center space-x-1.5 whitespace-nowrap ${
            activeTab === "MISTAKES"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <XCircle className="w-3.5 h-3.5 md:w-4 md:h-4 text-red-500" />
          <span>Mistakes ({mistakes.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("HISTORY")}
          className={`flex-1 py-2.5 px-3 text-xs md:text-sm font-bold rounded-lg transition-all min-h-[44px] flex items-center justify-center space-x-1.5 whitespace-nowrap ${
            activeTab === "HISTORY"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 md:w-4 md:h-4" />
          <span>History ({history.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("LEADERBOARD")}
          className={`flex-1 py-2.5 px-3 text-xs md:text-sm font-bold rounded-lg transition-all min-h-[44px] flex items-center justify-center space-x-1.5 whitespace-nowrap ${
            activeTab === "LEADERBOARD"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Trophy className="w-3.5 h-3.5 md:w-4 md:h-4 text-amber-500" />
          <span>Ranks</span>
        </button>
      </div>

      {/* ── TAB 1: WEAK & STRONG SECTION ANALYTICS ──────────────────────────── */}
      {activeTab === "ANALYTICS" && (
        <div className="space-y-5">
          {/* Quick Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 text-center text-xs md:text-sm">
            <Card className="p-3.5 bg-white">
              <span className="text-[10px] md:text-xs text-slate-400 font-bold uppercase block">Tests</span>
              <strong className="text-lg md:text-xl text-slate-900 block pt-0.5">
                {advAnalytics?.total_tests_completed ?? analytics?.total_tests_completed ?? 0}
              </strong>
              <span className="text-[10px] text-slate-500">Completed</span>
            </Card>

            <Card className="p-3.5 bg-white">
              <span className="text-[10px] md:text-xs text-slate-400 font-bold uppercase block">Questions</span>
              <strong className="text-lg md:text-xl text-slate-900 block pt-0.5">
                {analytics?.total_questions_attempted ?? 0}
              </strong>
              <span className="text-[10px] text-slate-500">Attempted</span>
            </Card>

            <Card className="p-3.5 bg-white">
              <span className="text-[10px] md:text-xs text-slate-400 font-bold uppercase block">Accuracy</span>
              <strong className="text-lg md:text-xl text-emerald-600 block pt-0.5">
                {advAnalytics
                  ? `${advAnalytics.overall_accuracy.toFixed(1)}%`
                  : analytics
                  ? `${Number(analytics.overall_accuracy).toFixed(1)}%`
                  : "0%"}
              </strong>
              <span className="text-[10px] text-slate-500">Overall</span>
            </Card>

            <Card className="p-3.5 bg-white">
              <span className="text-[10px] md:text-xs text-slate-400 font-bold uppercase block">Avg Speed</span>
              <strong className="text-lg md:text-xl text-indigo-600 block pt-0.5">
                {advAnalytics ? `${advAnalytics.speed.avg_seconds_per_question}s` : "42s"}
              </strong>
              <span className="text-[10px] text-slate-500">Per Question</span>
            </Card>
          </div>

          {/* Weak & Strong Callout Box */}
          {analytics && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4 text-xs md:text-sm">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 md:p-4 space-y-1.5">
                <span className="text-[10px] md:text-xs font-bold text-emerald-700 uppercase tracking-wider flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 md:w-4 md:h-4 text-emerald-600" /> Strong Sections
                </span>
                {analytics.strong_sections.length > 0 ? (
                  <p className="text-xs md:text-sm font-bold text-emerald-900">
                    {analytics.strong_sections.join(", ")}
                  </p>
                ) : (
                  <p className="text-[11px] md:text-xs text-emerald-700">None yet (&gt;= 70% needed)</p>
                )}
              </div>

              <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 md:p-4 space-y-1.5">
                <span className="text-[10px] md:text-xs font-bold text-red-700 uppercase tracking-wider flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 md:w-4 md:h-4 text-red-600" /> Focus Needed
                </span>
                {analytics.weak_sections.length > 0 ? (
                  <p className="text-xs md:text-sm font-bold text-red-900">
                    {analytics.weak_sections.join(", ")}
                  </p>
                ) : (
                  <p className="text-[11px] md:text-xs text-slate-500">No critical weak spots</p>
                )}
              </div>
            </div>
          )}

          {/* Section-Wise Breakdown Card */}
          <div className="space-y-3">
            <h2 className="text-sm md:text-base font-bold text-slate-900 flex items-center justify-between">
              <span>Section-wise Breakdown</span>
              <span className="text-xs md:text-sm font-normal text-slate-500">Math · English · Reasoning · GK</span>
            </h2>

            {!analytics || analytics.sections.length === 0 ? (
              <Card className="p-6 text-center text-xs md:text-sm text-slate-500 bg-white">
                Attempt your first mock test to unlock section performance breakdown.
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {analytics.sections.map((sec) => {
                  const accNum = Number(sec.accuracy_percentage);
                  const isStrong = sec.status === "STRONG";
                  const isWeak = sec.status === "WEAK";
                  const notAttempted = sec.status === "NOT_ATTEMPTED";

                  return (
                    <Card key={sec.section_name} className="p-3.5 bg-white space-y-2 shadow-2xs">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <span className="text-sm font-extrabold text-slate-900">
                            {sec.section_name}
                          </span>
                          {isStrong && (
                            <Badge variant="success" size="sm" className="font-bold">
                              Strong ({accNum.toFixed(0)}%)
                            </Badge>
                          )}
                          {isWeak && (
                            <Badge variant="danger" size="sm" className="font-bold">
                              Weak ({accNum.toFixed(0)}%)
                            </Badge>
                          )}
                          {notAttempted && (
                            <Badge variant="neutral" size="sm">
                              Not Attempted
                            </Badge>
                          )}
                          {!isStrong && !isWeak && !notAttempted && (
                            <Badge variant="info" size="sm" className="font-bold">
                              Average ({accNum.toFixed(0)}%)
                            </Badge>
                          )}
                        </div>

                        <span className="text-xs font-bold text-slate-700">
                          {sec.correct_count} / {sec.attempted_count} correct
                        </span>
                      </div>

                      {/* Accuracy bar */}
                      <div className="space-y-1">
                        <div className="w-full bg-slate-100 rounded-full h-2">
                          <div
                            className={`h-2 rounded-full transition-all ${
                              isStrong
                                ? "bg-emerald-500"
                                : isWeak
                                ? "bg-red-500"
                                : "bg-blue-500"
                            }`}
                            style={{ width: `${Math.min(100, accNum)}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-400">
                          <span>{sec.incorrect_count} wrong answers</span>
                          <span>Target: &gt;=75%</span>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* ── Topic & Chapter Granular Mastery Matrix ── */}
          {advAnalytics && advAnalytics.topic_accuracy && advAnalytics.topic_accuracy.length > 0 && (
            <div className="space-y-3 pt-2">
              <h2 className="text-sm md:text-base font-bold text-slate-900 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Target className="w-4 h-4 text-brand-primary" />
                  <span>Topic &amp; Chapter Mastery</span>
                </span>
                <span className="text-xs font-normal text-slate-500">
                  {advAnalytics.topic_accuracy.length} topics tracked
                </span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {advAnalytics.topic_accuracy.map((top) => {
                  const isHigh = top.accuracy >= 70;
                  const isLow = top.accuracy < 50;

                  return (
                    <div
                      key={top.topic}
                      className="p-3 bg-white border border-slate-200/80 rounded-xl space-y-2 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                            {top.topic}
                          </h3>
                          {top.subject && (
                            <span className="text-[10px] text-slate-400 font-semibold block">
                              {top.subject}
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                            isHigh
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : isLow
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : "bg-indigo-50 text-indigo-700 border border-indigo-200"
                          }`}
                        >
                          {top.accuracy.toFixed(0)}%
                        </span>
                      </div>

                      {/* Progress Bar */}
                      <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-1.5 rounded-full transition-all ${
                            isHigh
                              ? "bg-emerald-500"
                              : isLow
                              ? "bg-rose-500"
                              : "bg-indigo-500"
                          }`}
                          style={{ width: `${Math.min(100, Math.max(3, top.accuracy))}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                        <span>{top.correct} / {top.total} correct</span>
                        <span>{isHigh ? "Mastered" : isLow ? "Needs Practice" : "In Progress"}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Recent Score Trends Timeseries (Last 5 Mocks) ── */}
          {advAnalytics && advAnalytics.trends && advAnalytics.trends.length > 0 && (
            <div className="space-y-3 pt-2">
              <h2 className="text-sm md:text-base font-bold text-slate-900 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-emerald-600" />
                  <span>Recent Mock Score Trend</span>
                </span>
                <span className="text-xs font-normal text-slate-500">Last 5 Attempts</span>
              </h2>

              <div className="space-y-2">
                {advAnalytics.trends.map((item, idx) => (
                  <div
                    key={item.attempt_id}
                    className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-3 shadow-2xs"
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
                        #{idx + 1}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-xs sm:text-sm font-bold text-slate-800 truncate">
                          {item.exam_title}
                        </h4>
                        <span className="text-[10px] text-slate-400">{item.date}</span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-xs sm:text-sm font-black text-slate-900 block">
                        {item.score.toFixed(1)} / {item.total_marks.toFixed(0)}
                      </span>
                      <span className="text-[10px] font-bold text-emerald-600">
                        {item.percentage.toFixed(1)}% Marks
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: MISTAKES NOTEBOOK ────────────────────────────────────────── */}
      {activeTab === "MISTAKES" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Mistakes Notebook</h2>
              <p className="text-[11px] text-slate-500">
                Review questions you answered wrong to avoid repeating errors.
              </p>
            </div>
            <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full border border-red-200">
              {filteredMistakes.length} mistakes
            </span>
          </div>

          {/* Subject Filter Pills */}
          <div className="flex space-x-1.5 overflow-x-auto no-scrollbar pb-1">
            {["All", "Math", "English", "Reasoning", "GK"].map((s) => (
              <button
                key={s}
                onClick={() => setMistakeFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors min-h-[36px] ${
                  mistakeFilter.toLowerCase() === s.toLowerCase()
                    ? "bg-slate-900 text-white"
                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {filteredMistakes.length === 0 ? (
            <Card className="p-8 text-center bg-white space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <p className="text-sm font-bold text-slate-900">Zero Mistakes Recorded!</p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                {mistakeFilter !== "All"
                  ? `No incorrect answers found under ${mistakeFilter}. Great job!`
                  : "You haven't made any mistakes yet, or haven't attempted a test."}
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredMistakes.map((m, idx) => (
                <Card key={idx} className="p-4 bg-white space-y-3 border-red-100 shadow-2xs">
                  {/* Subject and exam title */}
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                      {m.subject || "General"} · {m.chapter || "Test"}
                    </span>
                    <span className="text-slate-400 truncate max-w-[140px]">{m.exam_title}</span>
                  </div>

                  {/* Statement */}
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-slate-900 leading-snug">
                      {m.statement_en}
                    </p>
                    {m.statement_bn && (
                      <p className="text-xs text-slate-600 font-bengali leading-[1.68]">
                        {m.statement_bn}
                      </p>
                    )}
                  </div>

                  {/* Comparison: Your Wrong Answer vs Correct Answer */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-red-50 border border-red-200 rounded-lg p-2.5 space-y-0.5">
                      <span className="text-[10px] font-bold text-red-600 uppercase flex items-center gap-1">
                        <XCircle className="w-3 h-3" /> Your Choice
                      </span>
                      <p className="font-bold text-red-900">
                        {m.user_selected_key}. {m.user_selected_text_en}
                      </p>
                    </div>

                    <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 space-y-0.5">
                      <span className="text-[10px] font-bold text-emerald-700 uppercase flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Correct Key
                      </span>
                      <p className="font-bold text-emerald-900">
                        {m.correct_key}. {m.correct_text_en}
                      </p>
                    </div>
                  </div>

                  {/* Explanation */}
                  {(m.explanation_en || m.explanation_bn) && (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-[11px] text-slate-700 space-y-0.5">
                      <strong className="block text-slate-900">Solution Explanation:</strong>
                      {m.explanation_en && <p>{m.explanation_en}</p>}
                      {m.explanation_bn && <p className="font-bengali text-slate-600 leading-[1.68]">{m.explanation_bn}</p>}
                    </div>
                  )}

                  <div className="pt-1">
                    <Link
                      href={`/exam/${m.exam_id}/result?attempt=${m.attempt_id}`}
                      className="text-xs font-bold text-primary-600 hover:text-primary-800 inline-flex items-center gap-1"
                    >
                      <span>View in Full Scorecard</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: TEST HISTORY ────────────────────────────────────────────── */}
      {activeTab === "HISTORY" && (
        <div className="space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Previous Test Results</h2>
            <p className="text-[11px] text-slate-500">
              Chronological log of all examinations attempted.
            </p>
          </div>

          {history.length === 0 ? (
            <Card className="p-8 text-center bg-white space-y-2">
              <BookOpen className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-800">No Tests Attempted Yet</p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Explore the Mock Catalog to take your first WBCS or Police mock test.
              </p>
              <Link href="/exams" className="inline-block pt-1">
                <Button variant="primary" size="sm" className="text-xs font-bold">
                  Browse Exam Catalog
                </Button>
              </Link>
            </Card>
          ) : (
            <div className="space-y-3">
              {history.map((test) => {
                const score = test.score !== null ? Number(test.score).toFixed(2) : "0.00";
                const acc =
                  test.accuracy_percentage !== null
                    ? `${Number(test.accuracy_percentage).toFixed(1)}%`
                    : "0%";

                return (
                  <Card key={test.attempt_id} className="p-4 bg-white space-y-3 shadow-2xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        {test.subject && (
                          <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full inline-block mb-1">
                            {test.subject} {test.chapter ? `· ${test.chapter}` : ""}
                          </span>
                        )}
                        <h3 className="text-sm font-bold text-slate-900 leading-snug">
                          {test.exam_title_en}
                        </h3>
                        {test.exam_title_bn && (
                          <p className="text-xs text-slate-500 font-bengali leading-[1.68]">
                            {test.exam_title_bn}
                          </p>
                        )}
                      </div>

                      <Badge
                        variant={test.status === "SUBMITTED" ? "success" : "warning"}
                        size="sm"
                        className="font-bold flex-shrink-0"
                      >
                        {test.status}
                      </Badge>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-4 gap-2 bg-slate-50 p-2.5 rounded-xl text-center text-xs border border-slate-100">
                      <div>
                        <span className="text-[10px] text-slate-400 block font-semibold">Score</span>
                        <strong className="text-slate-900 font-bold">{score}</strong>
                        <span className="text-[9px] text-slate-400 block">/ {test.total_marks}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block font-semibold">Accuracy</span>
                        <strong className="text-emerald-600 font-bold">{acc}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block font-semibold">Correct</span>
                        <strong className="text-emerald-700 font-bold">{test.correct_count}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block font-semibold">Wrong</span>
                        <strong className="text-red-600 font-bold">{test.incorrect_count}</strong>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 text-xs">
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {test.submitted_at
                          ? new Date(test.submitted_at).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "In Progress"}
                      </span>

                      <Link href={`/exam/${test.exam_id}/result?attempt=${test.attempt_id}`}>
                        <Button variant="outline" size="sm" className="text-xs font-bold min-h-[36px]">
                          Review Solutions →
                        </Button>
                      </Link>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 4: ALL-BENGAL LEADERBOARD ──────────────────────────────────── */}
      {activeTab === "LEADERBOARD" && (
        <div className="space-y-3">
          {/* Rank highlight banner */}
          <div className="bg-gradient-to-r from-amber-500 to-amber-600 text-white rounded-2xl p-4 shadow-sm flex items-center justify-between">
            <div className="space-y-0.5">
              <span className="text-[11px] font-bold text-amber-100 uppercase tracking-wider block">
                All-Bengal Aspirant Standings
              </span>
              <h2 className="text-base font-extrabold">
                {leaderboard?.my_rank
                  ? `Your Rank: #${leaderboard.my_rank}`
                  : "Complete a mock test to get ranked"}
              </h2>
              <p className="text-xs text-amber-100">
                Among {leaderboard?.total_participants || 0} registered candidates
              </p>
            </div>
            <Trophy className="w-10 h-10 text-amber-200 flex-shrink-0" />
          </div>

          {/* Leaderboard Table / Cards */}
          <div className="space-y-2">
            {!leaderboard || leaderboard.entries.length === 0 ? (
              <Card className="p-6 text-center text-xs text-slate-500 bg-white">
                Leaderboard data is currently updating.
              </Card>
            ) : (
              leaderboard.entries.map((entry) => {
                const isUser = entry.is_current_user;
                const isTop3 = entry.rank <= 3;

                return (
                  <div
                    key={entry.user_id}
                    className={`rounded-xl p-3 flex items-center gap-3 transition-all ${
                      isUser
                        ? "bg-emerald-50 border-2 border-emerald-400 shadow-xs"
                        : "bg-white border border-slate-200"
                    }`}
                  >
                    {/* Rank medal or number */}
                    <div className="w-8 flex-shrink-0 text-center font-extrabold text-sm">
                      {entry.rank === 1 ? (
                        <span className="text-xl" title="1st Place">🥇</span>
                      ) : entry.rank === 2 ? (
                        <span className="text-xl" title="2nd Place">🥈</span>
                      ) : entry.rank === 3 ? (
                        <span className="text-xl" title="3rd Place">🥉</span>
                      ) : (
                        <span className="text-slate-500">#{entry.rank}</span>
                      )}
                    </div>

                    {/* Candidate Info */}
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center space-x-1.5">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {entry.full_name}
                        </span>
                        {isUser && (
                          <span className="bg-emerald-600 text-white text-[9px] font-extrabold px-1.5 py-0.2 rounded">
                            YOU
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 truncate">{entry.batch_name}</p>
                    </div>

                    {/* Performance */}
                    <div className="text-right flex-shrink-0 space-y-0.5">
                      <span className="text-xs font-extrabold text-slate-900 block">
                        {Number(entry.total_score).toFixed(1)} pts
                      </span>
                      <span className="text-[10px] text-emerald-600 font-semibold block">
                        {Number(entry.average_accuracy).toFixed(0)}% acc · {entry.tests_completed} tests
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export { StudentProfileView } from "./StudentProfileView";
