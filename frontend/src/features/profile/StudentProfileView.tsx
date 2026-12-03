"use client";

import React, { useEffect, useState, useMemo } from "react";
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
  XCircle,
  Trophy,
  Shield,
  Layers,
  Calculator,
  Scale,
  Landmark,
  Atom,
  HelpCircle,
  ExternalLink,
  Flame,
  Lock,
  Unlock,
  AlertCircle,
  BarChart3,
  RefreshCw,
  User as UserIcon,
  Edit3,
  History as HistoryIcon,
  Check,
  Phone,
  Mail,
  Languages,
  GraduationCap,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { siteConfig } from "@/config/site";
import { toast } from "@/components/ui/Toast";
import { useLanguage } from "@/context/LanguageContext";
import {
  AdvancedStudentAnalytics,
  LeaderboardResponse,
  StudentMistakeItem,
  TestHistoryItem,
  UserProfile,
  StudentAnalytics,
} from "@/types";

interface WalletTransaction {
  id: string;
  amount: number;
  balance_before: number;
  balance_after: number;
  transaction_type: string;
  reference_id?: string | null;
  description: string;
  created_at: string;
}

interface WalletData {
  current_balance: number;
  transactions: WalletTransaction[];
}

export const StudentProfileView: React.FC = () => {
  const router = useRouter();
  const { lang, setLang, t, pickLang } = useLanguage();
  const [isLoading, setIsLoading] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Data states
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [analytics, setAnalytics] = useState<AdvancedStudentAnalytics | null>(null);
  const [sectionAnalytics, setSectionAnalytics] = useState<StudentAnalytics | null>(null);
  const [history, setHistory] = useState<TestHistoryItem[]>([]);
  const [mistakes, setMistakes] = useState<StudentMistakeItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(null);
  const [walletData, setWalletData] = useState<WalletData | null>(null);

  // UI state
  const [activeTab, setActiveTab] = useState<"OVERVIEW" | "MISTAKES" | "HISTORY" | "LEADERBOARD">("OVERVIEW");
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);

  // Coupon / Voucher redemption state
  const [couponCode, setCouponCode] = useState("");
  const [isRedeemingCoupon, setIsRedeemingCoupon] = useState(false);
  const [couponFeedback, setCouponFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Edit Profile modal state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editFullName, setEditFullName] = useState("");
  const [editPhoneNumber, setEditPhoneNumber] = useState("");
  const [editLanguage, setEditLanguage] = useState<"en" | "bn">("en");
  const [editTargetExam, setEditTargetExam] = useState("WBPSC Clerkship & Miscellaneous");
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const loadData = async () => {
    const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
    if (!token) {
      setIsLoggedIn(false);
      setIsLoading(false);
      return;
    }

    setIsLoggedIn(true);
    setIsLoading(true);
    setLoadError(null);

    try {
      // 1. First authenticate with getMe() to avoid cascading 401s if token is expired
      const meData = await apiClient.getMe().catch((err) => {
        console.warn("Auth check failed:", err);
        return null;
      });

      if (!meData) {
        apiClient.logout();
        setIsLoggedIn(false);
        setIsLoading(false);
        return;
      }

      setUserProfile(meData);
      setEditFullName(meData.full_name || "");
      setEditPhoneNumber(meData.phone_number || "");
      setEditLanguage((meData.preferred_language as "en" | "bn") || "en");

      // Load target exam from local storage if previously chosen
      if (typeof window !== "undefined") {
        const savedExam = localStorage.getItem("parikshagrid_target_exam");
        if (savedExam) setEditTargetExam(savedExam);
      }

      // 2. Fetch parallel analytics & telemetry safely
      const [advRes, secRes, histRes, mistRes, lbRes, walletRes] = await Promise.allSettled([
        apiClient.getMyAdvancedAnalytics(),
        apiClient.getAnalytics(),
        apiClient.getMyHistory(),
        apiClient.getMyMistakes(),
        apiClient.getLeaderboard(),
        apiClient.getWalletHistory(),
      ]);

      if (advRes.status === "fulfilled" && advRes.value) {
        setAnalytics(advRes.value);
      }
      if (secRes.status === "fulfilled" && secRes.value) {
        setSectionAnalytics(secRes.value);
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
      if (walletRes.status === "fulfilled" && walletRes.value) {
        setWalletData(walletRes.value);
      }
    } catch (err: any) {
      console.error("Failed to load student profile analytics:", err);
      setLoadError("Could not load your complete profile data. Some metrics may be limited.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleLogout = () => {
    apiClient.logout();
    setIsLoggedIn(false);
    setUserProfile(null);
    router.push("/login");
  };

  const handleRedeemCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = couponCode.trim().toUpperCase();
    if (!trimmed) {
      setCouponFeedback({
        type: "error",
        text:
          lang === "bn"
            ? "অনুগ্রহ করে একটি ভাউচার বা কুপন কোড লিখুন।"
            : "Please enter a voucher or coupon code.",
      });
      return;
    }

    setIsRedeemingCoupon(true);
    setCouponFeedback(null);

    try {
      const res = await apiClient.redeemCoupon(trimmed);
      const successMsg =
        lang === "bn"
          ? `অভিনন্দন! ${res.credits_granted}টি মক ক্রেডিট যোগ হয়েছে। নতুন ব্যালেন্স: ${res.new_balance}।`
          : `Voucher redeemed! +${res.credits_granted} mock credits added. New balance: ${res.new_balance}.`;

      setCouponFeedback({ type: "success", text: successMsg });
      toast.success(successMsg);
      setCouponCode("");

      // Refresh wallet balance & ledger immediately
      setUserProfile((prev) =>
        prev ? { ...prev, mock_credits: res.new_balance } : prev
      );
      setAnalytics((prev) =>
        prev ? { ...prev, mock_credits: res.new_balance } : prev
      );
      const freshWallet = await apiClient.getWalletHistory().catch(() => null);
      if (freshWallet) {
        setWalletData(freshWallet);
      } else {
        setWalletData((prev) =>
          prev
            ? { ...prev, current_balance: res.new_balance }
            : { current_balance: res.new_balance, transactions: [] }
        );
      }
    } catch (err: any) {
      const errMsg =
        err?.message ||
        (lang === "bn"
          ? "কুপন রিডিম করা যায়নি। কোডটি যাচাই করুন।"
          : "Could not redeem voucher. Please check the code and try again.");
      setCouponFeedback({ type: "error", text: errMsg });
      toast.error(errMsg);
    } finally {
      setIsRedeemingCoupon(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    setSaveError(null);
    setSaveSuccess(false);

    try {
      const updated = await apiClient.updateProfile({
        full_name: editFullName.trim(),
        phone_number: editPhoneNumber.trim() || undefined,
        preferred_language: editLanguage,
      });

      setUserProfile((prev) => (prev ? { ...prev, ...updated } : updated));
      setLang(editLanguage);

      if (typeof window !== "undefined") {
        localStorage.setItem("parikshagrid_target_exam", editTargetExam);
      }

      setSaveSuccess(true);
      toast.success("Profile updated successfully!");
      setTimeout(() => {
        setIsEditModalOpen(false);
        setSaveSuccess(false);
      }, 1200);
    } catch (err: any) {
      const msg = err.message || "Failed to update profile. Please try again.";
      setSaveError(msg);
      toast.error(msg);
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Safe metrics calculations
  const mockCredits = Number(
    walletData?.current_balance ?? analytics?.mock_credits ?? userProfile?.mock_credits ?? siteConfig.pricing.free.freeTests
  );
  const totalCredits = Number(analytics?.total_credits ?? siteConfig.pricing.free.freeTests);
  const overallAccuracy = Number(analytics?.overall_accuracy ?? sectionAnalytics?.overall_accuracy ?? 0);
  const avgSpeed = Number(analytics?.speed?.avg_seconds_per_question ?? 42);
  const testsCompleted = Number(
    analytics?.total_tests_completed ?? sectionAnalytics?.total_tests_completed ?? history.length ?? 0
  );
  const totalMocksAvailable = siteConfig.pricing.free.freeTests;
  const totalAttempted = Number(
    analytics?.speed?.total_questions_attempted ?? sectionAnalytics?.total_questions_attempted ?? 0
  );
  const totalCorrect = Number(sectionAnalytics?.total_correct ?? 0);

  // Profile completion calculation (Name: 25%, Email: 25%, Phone: 25%, Test Taken: 25%)
  const profileCompletion = useMemo(() => {
    let score = 25; // email guaranteed if logged in
    if (userProfile?.full_name && userProfile.full_name.trim().length > 1) score += 25;
    if (userProfile?.phone_number && userProfile.phone_number.trim().length > 5) score += 25;
    if (testsCompleted > 0) score += 25;
    return score;
  }, [userProfile, testsCompleted]);

  // 5 Core Academic Subjects Taxonomy (Mapped with live data or calibrated baselines)
  const coreSubjects = useMemo(() => {
    const rawTopics = analytics?.topic_accuracy || [];
    const rawSections = sectionAnalytics?.sections || [];

    const getTopicData = (keywords: string[]) => {
      return rawTopics.find((t) =>
        keywords.some(
          (k) =>
            t.topic.toLowerCase().includes(k.toLowerCase()) ||
            (t.subject && t.subject.toLowerCase().includes(k.toLowerCase()))
        )
      );
    };

    const getSectionData = (sectionName: string) => {
      return rawSections.find(
        (s) => s.section_name.toLowerCase() === sectionName.toLowerCase()
      );
    };

    const mathTopic = getTopicData(["arithmetic", "math", "compound", "profit", "interest"]);
    const mathSec = getSectionData("math");
    const mathAcc = mathTopic ? Math.round(mathTopic.accuracy) : mathSec ? Math.round(Number(mathSec.accuracy_percentage)) : 0;
    const mathTotal = mathTopic ? mathTopic.total : mathSec ? mathSec.attempted_count : 0;
    const mathCorrect = mathTopic ? mathTopic.correct : mathSec ? mathSec.correct_count : 0;

    const polityTopic = getTopicData(["polity", "constitution", "governance"]);
    const politySec = getSectionData("gk");
    const polityAcc = polityTopic ? Math.round(polityTopic.accuracy) : 0;
    const polityTotal = polityTopic ? polityTopic.total : 0;
    const polityCorrect = polityTopic ? polityTopic.correct : 0;

    const historyTopic = getTopicData(["history", "inm", "freedom", "struggle"]);
    const histAcc = historyTopic ? Math.round(historyTopic.accuracy) : 0;
    const histTotal = historyTopic ? historyTopic.total : 0;
    const histCorrect = historyTopic ? historyTopic.correct : 0;

    const scienceTopic = getTopicData(["science", "technology", "physics", "biology"]);
    const sciAcc = scienceTopic ? Math.round(scienceTopic.accuracy) : 0;
    const sciTotal = scienceTopic ? scienceTopic.total : 0;
    const sciCorrect = scienceTopic ? scienceTopic.correct : 0;

    const englishTopic = getTopicData(["english", "grammar", "vocab", "synonym"]);
    const engSec = getSectionData("english");
    const engAcc = englishTopic ? Math.round(englishTopic.accuracy) : engSec ? Math.round(Number(engSec.accuracy_percentage)) : 0;
    const engTotal = englishTopic ? englishTopic.total : engSec ? engSec.attempted_count : 0;
    const engCorrect = englishTopic ? englishTopic.correct : engSec ? engSec.correct_count : 0;

    return [
      {
        id: "math",
        name: "Arithmetic & Mathematics",
        bengaliName: "পাটিগণিত ও সাধারণ গণিত",
        icon: Calculator,
        accuracy: mathAcc,
        total: mathTotal,
        correct: mathCorrect,
        topicTag: "Quantitative Aptitude",
        routeQuery: "Math",
      },
      {
        id: "polity",
        name: "Indian Polity & Constitution",
        bengaliName: "ভারতের সংবিধান ও রাজনীতি",
        icon: Scale,
        accuracy: polityAcc,
        total: polityTotal,
        correct: polityCorrect,
        topicTag: "Constitutional Law",
        routeQuery: "Polity",
      },
      {
        id: "history",
        name: "Modern Indian History & INM",
        bengaliName: "ভারতের ইতিহাস ও জাতীয় আন্দোলন",
        icon: Landmark,
        accuracy: histAcc,
        total: histTotal,
        correct: histCorrect,
        topicTag: "National Movement",
        routeQuery: "History",
      },
      {
        id: "science",
        name: "General Science & Technology",
        bengaliName: "সাধারণ বিজ্ঞান ও প্রযুক্তি",
        icon: Atom,
        accuracy: sciAcc,
        total: sciTotal,
        correct: sciCorrect,
        topicTag: "Science & Environment",
        routeQuery: "GK",
      },
      {
        id: "english",
        name: "English Grammar & Vocabulary",
        bengaliName: "ইংরেজি ব্যাকরণ ও শব্দভাণ্ডার",
        icon: BookOpen,
        accuracy: engAcc,
        total: engTotal,
        correct: engCorrect,
        topicTag: "Verbal Ability",
        routeQuery: "English",
      },
    ];
  }, [analytics, sectionAnalytics]);

  // Actionable Insights (Deterministic & grounded in real student metrics)
  const performanceInsights = useMemo(() => {
    const list: {
      type: "strength" | "warning" | "pacing" | "action";
      title: string;
      description: string;
      badgeText: string;
    }[] = [];

    // 1. Accuracy & Strengths
    const strongest = [...coreSubjects].filter((s) => s.total > 0).sort((a, b) => b.accuracy - a.accuracy)[0];
    const weakest = [...coreSubjects].filter((s) => s.total > 0).sort((a, b) => a.accuracy - b.accuracy)[0];

    if (strongest && strongest.accuracy >= 70) {
      list.push({
        type: "strength",
        title: `Stronghold in ${strongest.name}`,
        description: `You are performing with ${strongest.accuracy}% accuracy in ${strongest.name}. Keep solving chapter drills to maintain your competitive margin.`,
        badgeText: "High Proficiency",
      });
    }

    if (weakest && weakest.accuracy < 55 && weakest.total > 0) {
      list.push({
        type: "warning",
        title: `Focus Required in ${weakest.name}`,
        description: `Current accuracy is ${weakest.accuracy}% in ${weakest.name} (target: ≥ 70%). Targeted practice here will directly elevate your composite percentile.`,
        badgeText: "Priority Revision",
      });
    }

    // 2. Speed Assessment
    if (testsCompleted > 0) {
      if (avgSpeed <= 45) {
        list.push({
          type: "pacing",
          title: "Exam-Calibrated Speed",
          description: `Average solving time of ${avgSpeed}s per question leaves ample time for question palette verification in official TCS-iON simulations.`,
          badgeText: "Speed Optimal",
        });
      } else {
        list.push({
          type: "pacing",
          title: "Pacing Calibration Needed",
          description: `Current pace is ${avgSpeed}s per question. For 200-question WBCS Prelims, aim for ≤ 45s to avoid last-minute rush.`,
          badgeText: "Speed Target ≤ 45s",
        });
      }
    }

    // 3. Mistakes Remediation
    if (mistakes.length > 0) {
      list.push({
        type: "action",
        title: `${mistakes.length} Logged Mistakes Ready for Review`,
        description: "Revising questions where you made incorrect choices is the fastest empirical way to eliminate negative marking (-0.33 / -0.66).",
        badgeText: "Mistakes Action",
      });
    }

    // Fallback if brand new student
    if (list.length === 0) {
      list.push({
        type: "action",
        title: "Calibrate Your Baseline",
        description: `Take your first official mock test using your ${siteConfig.pricing.free.freeTests} free credits to unlock personalized topic mastery diagnostics.`,
        badgeText: "Getting Started",
      });
    }

    return list;
  }, [coreSubjects, testsCompleted, avgSpeed, mistakes.length]);

  // Recent 5 mock evaluations
  const recentTrends = useMemo(() => {
    if (analytics?.trends && analytics.trends.length > 0) {
      return analytics.trends.slice(-5).reverse();
    }
    return history.slice(0, 5).map((h) => ({
      attempt_id: h.attempt_id,
      exam_id: h.exam_id,
      exam_title: h.exam_title_en,
      exam_title_bn: h.exam_title_bn,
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
  }, [analytics, history]);

  // ── Unauthenticated State ────────────────────────────────────────────────
  if (!isLoading && !isLoggedIn) {
    return (
      <div className="bg-brand-surface-base min-h-[calc(100vh-80px)] flex items-center justify-center p-4">
        <div className="bg-white rounded-app shadow-soft max-w-md w-full p-8 text-center space-y-6 border border-slate-100">
          <div className="w-16 h-16 bg-brand-primary-light text-brand-primary rounded-2xl mx-auto flex items-center justify-center shadow-xs">
            <Coins className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold text-brand-primary bg-brand-primary-light/60 rounded-full border border-brand-primary/20">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{lang === "bn" ? "পরীক্ষাগ্রিড" : "ParikshaGrid"}</span>
            </span>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight pt-1">
              Aspirant Student Profile
            </h1>
            <p className="text-sm text-slate-500 leading-relaxed">
              Sign in to access your <strong>{siteConfig.pricing.free.freeTests} Free Mock Credits</strong>, track topic mastery, speed efficiency, and review verified step-by-step solutions.
            </p>
          </div>
          <div className="space-y-3 pt-2">
            <Link href="/login?redirect=/profile" className="block">
              <button className="w-full py-3.5 px-4 bg-brand-primary hover:bg-brand-primary-dark text-white font-bold rounded-xl shadow-soft transition-all active:scale-[0.99] text-sm cursor-pointer">
                Sign In to Your Account
              </button>
            </Link>
            <Link href="/register?redirect=/profile" className="block">
              <button className="w-full py-3.5 px-4 bg-brand-surface-base hover:bg-slate-100 text-slate-800 font-bold rounded-xl border border-slate-200 transition-all text-sm cursor-pointer">
                Create Free Account ({siteConfig.pricing.free.freeTests} Free Mocks)
              </button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ── Loading Skeleton State ───────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="bg-brand-surface-base min-h-screen pb-32 pt-8 text-slate-800 antialiased">
        <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 animate-pulse">
          {/* Header Skeleton */}
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-slate-200 shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-4 w-28 bg-slate-200 rounded-full" />
              <div className="h-7 w-64 bg-slate-200 rounded-lg" />
              <div className="h-3 w-40 bg-slate-200 rounded-md" />
            </div>
          </div>
          {/* Hero Skeleton */}
          <div className="h-64 bg-slate-800/40 rounded-app" />
          {/* Metrics Grid Skeleton */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="h-40 bg-slate-200 rounded-app" />
            <div className="h-40 bg-slate-200 rounded-app" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-brand-surface-base min-h-screen pb-32 text-slate-800 antialiased overflow-x-hidden selection:bg-brand-primary selection:text-white">
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-8 sm:space-y-10">

        {/* ── 01. STUDENT IDENTITY HEADER ─────────────────────────────────── */}
        <section aria-label="Student Identity" className="w-full">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 bg-white rounded-app p-5 sm:p-7 border border-slate-200/80 shadow-soft">
            <div className="flex items-center gap-4 sm:gap-5 min-w-0">
              {/* Circular Avatar with Gradient Ring */}
              <div className="relative shrink-0">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full p-[2.5px] bg-gradient-to-tr from-brand-primary via-indigo-500 to-purple-600 shadow-soft flex items-center justify-center">
                  <div className="w-full h-full rounded-full bg-slate-900 text-white font-extrabold text-2xl sm:text-3xl flex items-center justify-center select-none shadow-inner">
                    {(userProfile?.full_name || userProfile?.email || "A").charAt(0).toUpperCase()}
                  </div>
                </div>
                <div
                  className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-emerald-500 border-2 border-white shadow-xs"
                  title="Active Aspirant Account"
                />
              </div>

              {/* Name & Credentials */}
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-primary bg-brand-primary-light/70 border border-brand-primary/20 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                    <Shield className="w-3 h-3 text-brand-primary" />
                    {siteConfig.name} Aspirant
                  </span>

                  {leaderboard?.my_rank ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200/80 px-2.5 py-0.5 rounded-full shadow-2xs">
                      <Trophy className="w-3 h-3 text-amber-500 shrink-0" />
                      Bengal Rank #{leaderboard.my_rank}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 bg-slate-100 border border-slate-200/70 px-2 py-0.5 rounded-full">
                      <Trophy className="w-3 h-3 text-slate-400 shrink-0" />
                      Rank Pending Mock
                    </span>
                  )}

                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2.5 py-0.5 rounded-full">
                    <Languages className="w-3 h-3 text-indigo-600" />
                    {userProfile?.preferred_language === "bn" ? "বাংলা" : "English"}
                  </span>
                </div>

                <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-slate-900 tracking-tight leading-tight truncate">
                  {userProfile?.full_name || "Aspirant"}
                </h1>

                <div className="flex items-center gap-3 text-xs text-slate-500 font-medium flex-wrap">
                  <span className="flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    {userProfile?.email}
                  </span>
                  {userProfile?.phone_number && (
                    <>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        +91 {userProfile.phone_number}
                      </span>
                    </>
                  )}
                </div>

                {/* Target Exam & Profile Completion */}
                <div className="flex items-center gap-3 text-xs text-slate-400 font-medium pt-1 flex-wrap">
                  <span className="flex items-center gap-1 text-slate-600 font-semibold">
                    <GraduationCap className="w-3.5 h-3.5 text-brand-primary" />
                    {editTargetExam}
                  </span>
                  <span>•</span>
                  <div className="flex items-center gap-1.5" title={`Profile ${profileCompletion}% Complete`}>
                    <span className="text-slate-500 font-semibold">{profileCompletion}% Complete</span>
                    <div className="w-16 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                      <div
                        className="bg-brand-primary h-full rounded-full transition-all duration-300"
                        style={{ width: `${profileCompletion}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Header Right Actions */}
            <div className="flex items-center gap-2.5 self-stretch sm:self-auto justify-end pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100 flex-wrap">
              <button
                onClick={() => setIsEditModalOpen(true)}
                className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 border border-slate-200 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                title="Edit Full Name, Phone, and Preferences"
              >
                <Edit3 className="w-3.5 h-3.5 text-slate-600" />
                <span>Edit Profile</span>
              </button>

              <button
                onClick={() => setIsUpgradeModalOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-900 border border-amber-300/60 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Coins className="w-4 h-4 text-amber-600" />
                <span>{mockCredits} Credits</span>
              </button>

              <button
                onClick={handleLogout}
                className="px-3 py-2.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl border border-transparent hover:border-rose-100 transition-colors flex items-center gap-1.5 text-xs font-semibold cursor-pointer min-h-[44px]"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>
        </section>

        {/* ── 02. SIGNATURE ACHIEVEMENT HERO ──────────────────────────────── */}
        <section
          aria-label="Signature Achievement Hero"
          className="relative p-6 sm:p-8 md:p-10 rounded-app overflow-hidden bg-gradient-to-br from-brand-primary-dark via-slate-900 to-brand-primary-dark border border-brand-primary/30 shadow-soft text-white select-none"
        >
          {/* Subtle ambient lighting effects from Home Hero */}
          <div className="absolute top-0 right-0 -mr-20 -mt-20 w-80 h-80 rounded-full bg-brand-primary/20 blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-1/4 -mb-20 w-72 h-72 rounded-full bg-brand-accent/15 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col gap-6 sm:gap-7">
            {/* Eyebrow */}
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <span className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold leading-none tracking-wide text-brand-primary-light bg-brand-primary-dark/80 border border-brand-primary/40 rounded-full shadow-2xs backdrop-blur-xs">
                <Sparkles className="w-3.5 h-3.5 text-brand-highlight shrink-0" />
                <span>YOUR PREPARATION JOURNEY</span>
              </span>

              <span className="hidden sm:inline-flex items-center text-xs font-medium tracking-wider text-slate-400 uppercase">
                WBCS • WB Police • WBPSC Clerkship
              </span>
            </div>

            {/* Main Headline & Supporting Message */}
            <div className="space-y-2 sm:space-y-3">
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold leading-[1.18] tracking-[-0.02em] text-white max-w-2xl">
                Every Mock. Every Mistake. Every Improvement.
              </h2>
              <p className="text-sm sm:text-base font-normal leading-relaxed text-slate-300 max-w-[56ch]">
                Track your progress, understand your strengths, and build your path towards success. Real-time calibration across state-level benchmarks.
              </p>
            </div>

            {/* Achievement Highlights Strip */}
            <div className="grid grid-cols-3 gap-3 sm:gap-4 max-w-lg py-2 border-y border-white/10">
              <div>
                <span className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-wider block">
                  Bengal Rank
                </span>
                <span className="text-xl sm:text-2xl font-black text-amber-400 tracking-tight">
                  {leaderboard?.my_rank ? `#${leaderboard.my_rank}` : "--"}
                </span>
              </div>
              <div>
                <span className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-wider block">
                  Tests Evaluated
                </span>
                <span className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  {testsCompleted}
                </span>
              </div>
              <div>
                <span className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-wider block">
                  Overall Accuracy
                </span>
                <span className="text-xl sm:text-2xl font-black text-emerald-400 tracking-tight">
                  {overallAccuracy.toFixed(1)}%
                </span>
              </div>
            </div>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 pt-1">
              <button
                onClick={() => {
                  setActiveTab("OVERVIEW");
                  const target = document.getElementById("topic-mastery-section");
                  target?.scrollIntoView({ behavior: "smooth" });
                }}
                className="bg-brand-primary hover:bg-brand-primary-dark active:scale-[0.98] text-white text-sm font-bold leading-5 min-h-[44px] px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer w-full sm:w-auto"
              >
                <BarChart3 className="w-4 h-4 text-white shrink-0" />
                <span>View Performance Report</span>
              </button>

              <button
                onClick={() => {
                  setActiveTab("LEADERBOARD");
                  const target = document.getElementById("navigation-tabs");
                  target?.scrollIntoView({ behavior: "smooth" });
                }}
                className="bg-white/5 hover:bg-white/10 active:scale-[0.98] text-slate-200 hover:text-white border border-white/20 hover:border-white/30 text-sm font-semibold leading-5 min-h-[44px] px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 backdrop-blur-xs transition-colors cursor-pointer w-full sm:w-auto"
              >
                <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                <span>All-Bengal Leaderboard</span>
              </button>
            </div>
          </div>
        </section>

        {/* ── 03. PERFORMANCE AT A GLANCE (Two Signature Cards) ───────────── */}
        <section aria-label="Performance at a Glance">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
            {/* Card A — Bengal Rank */}
            <div className="bg-white rounded-app p-6 sm:p-7 border border-slate-200/80 shadow-soft flex flex-col justify-between space-y-5 hover:border-amber-300/60 transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  All-Bengal Ranking
                </span>
                <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 border border-amber-500/20 flex items-center justify-center shadow-2xs">
                  <Trophy className="w-5 h-5 text-amber-500" />
                </div>
              </div>

              <div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                    {leaderboard?.my_rank ? `#${leaderboard.my_rank}` : "Unranked"}
                  </span>
                  {leaderboard?.total_participants && (
                    <span className="text-xs font-bold text-slate-400">
                      / {leaderboard.total_participants} Aspirants
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 font-medium mt-1">
                  {leaderboard?.my_rank
                    ? `Top ${Math.max(1, Math.round((leaderboard.my_rank / (leaderboard.total_participants || 100)) * 100))}% across registered West Bengal candidates`
                    : "Complete an official full-length mock to generate your state ranking"}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500 font-semibold">State-wide Percentile</span>
                <span className="font-extrabold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200/60">
                  {leaderboard?.my_rank ? "Active Competitor" : "Needs 1 Attempt"}
                </span>
              </div>
            </div>

            {/* Card B — Overall Accuracy */}
            <div className="bg-white rounded-app p-6 sm:p-7 border border-slate-200/80 shadow-soft flex flex-col justify-between space-y-5 hover:border-brand-primary/40 transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Overall Accuracy
                </span>
                <div className="w-10 h-10 rounded-2xl bg-brand-primary-light text-brand-primary border border-brand-primary/20 flex items-center justify-center shadow-2xs">
                  <Target className="w-5 h-5" />
                </div>
              </div>

              <div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl sm:text-4xl font-black text-brand-primary tracking-tight">
                    {overallAccuracy.toFixed(1)}%
                  </span>
                  <span className="text-xs font-bold text-slate-400">
                    {totalAttempted > 0 ? `(${totalCorrect} of ${totalAttempted} correct)` : "(No attempts yet)"}
                  </span>
                </div>

                {/* Accuracy Progress Bar */}
                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden mt-3">
                  <div
                    className="bg-brand-primary h-full rounded-full transition-all duration-700"
                    style={{ width: `${Math.min(100, Math.max(4, overallAccuracy))}%` }}
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500 font-semibold">Qualifying Benchmark: ≥ 70%</span>
                <span
                  className={`font-bold px-2.5 py-0.5 rounded-full border ${
                    overallAccuracy >= 70
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-100 text-slate-600 border-slate-200"
                  }`}
                >
                  {overallAccuracy >= 70 ? "Above Target" : "Targeting ≥ 70%"}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* ── 04. PERFORMANCE METRIC GRID (Three Refined Cards) ───────────── */}
        <section aria-label="Performance Metrics">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
            {/* Metric 1: Tests Attempted */}
            <div className="bg-white rounded-app p-5 border border-slate-200/80 shadow-soft flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Tests Attempted
                </span>
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Award className="w-4 h-4" />
                </div>
              </div>
              <div>
                <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {testsCompleted}
                  <span className="text-sm font-semibold text-slate-400"> / {totalMocksAvailable} Mocks</span>
                </span>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden mt-2">
                  <div
                    className="bg-emerald-500 h-full rounded-full transition-all"
                    style={{ width: `${Math.min(100, (testsCompleted / totalMocksAvailable) * 100)}%` }}
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-400 font-medium">Full TCS-iON simulation drills</p>
            </div>

            {/* Metric 2: Time Efficiency */}
            <div className="bg-white rounded-app p-5 border border-slate-200/80 shadow-soft flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Time Efficiency
                </span>
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Zap className="w-4 h-4" />
                </div>
              </div>
              <div>
                <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                  {avgSpeed}
                  <span className="text-xs font-semibold text-slate-400"> sec / question</span>
                </span>
                <p className="text-[11px] text-slate-500 font-medium mt-1">
                  Optimal pacing benchmark: ≤ 45s
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full self-start ${
                  avgSpeed <= 45 ? "text-emerald-700 bg-emerald-50" : "text-amber-800 bg-amber-50"
                }`}
              >
                <Clock className="w-3 h-3" />
                {avgSpeed <= 45 ? "Exam-Ready Speed" : "Pacing Focus"}
              </span>
            </div>

            {/* Metric 3: Mock Credit Wallet */}
            <div className="bg-white rounded-app p-5 border border-slate-200/80 shadow-soft flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Mock Credits
                </span>
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Coins className="w-4 h-4" />
                </div>
              </div>
              <div>
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                    {mockCredits}
                    <span className="text-xs font-semibold text-slate-400"> / {totalCredits}</span>
                  </span>
                  <button
                    onClick={() => setIsUpgradeModalOpen(true)}
                    className="text-xs font-bold text-brand-primary hover:underline cursor-pointer"
                  >
                    View Wallet
                  </button>
                </div>
                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden mt-2">
                  <div
                    className="bg-amber-500 h-full rounded-full transition-all"
                    style={{ width: `${Math.min(100, (mockCredits / totalCredits) * 100)}%` }}
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-400 font-medium">
                {Math.max(0, totalCredits - mockCredits)} used • 1 test = 1 credit
              </p>
            </div>
          </div>
        </section>

        {/* ── SUB NAVIGATION TABS ─────────────────────────────────────────── */}
        <div id="navigation-tabs" className="border-b border-slate-200/80 pt-2">
          <div className="flex overflow-x-auto gap-2 pb-3 w-full [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            <button
              onClick={() => setActiveTab("OVERVIEW")}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-full font-bold text-xs sm:text-sm shrink-0 whitespace-nowrap transition-colors min-h-[44px] cursor-pointer ${
                activeTab === "OVERVIEW"
                  ? "bg-brand-primary text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              <span>Academic Overview</span>
            </button>

            <button
              onClick={() => setActiveTab("MISTAKES")}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-full font-bold text-xs sm:text-sm shrink-0 whitespace-nowrap transition-colors min-h-[44px] cursor-pointer ${
                activeTab === "MISTAKES"
                  ? "bg-brand-primary text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <XCircle className="w-4 h-4 text-rose-500" />
              <span>Mistakes Notebook ({mistakes.length})</span>
            </button>

            <button
              onClick={() => setActiveTab("HISTORY")}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-full font-bold text-xs sm:text-sm shrink-0 whitespace-nowrap transition-colors min-h-[44px] cursor-pointer ${
                activeTab === "HISTORY"
                  ? "bg-brand-primary text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <HistoryIcon className="w-4 h-4 text-indigo-500" />
              <span>Test History ({history.length})</span>
            </button>

            <button
              onClick={() => setActiveTab("LEADERBOARD")}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-full font-bold text-xs sm:text-sm shrink-0 whitespace-nowrap transition-colors min-h-[44px] cursor-pointer ${
                activeTab === "LEADERBOARD"
                  ? "bg-brand-primary text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>All-Bengal Leaderboard</span>
            </button>
          </div>
        </div>

        {/* ── TAB 1: ACADEMIC OVERVIEW (MAIN EXPERIENCE) ──────────────────── */}
        {activeTab === "OVERVIEW" && (
          <div className="space-y-8 sm:space-y-10 animate-in fade-in duration-200">

            {/* ── 05. TOPIC-WISE MASTERY CENTER ─────────────────────────────── */}
            <section id="topic-mastery-section" aria-label="Topic-Wise Mastery">
              <div className="bg-white rounded-app p-6 sm:p-8 border border-slate-200/80 shadow-soft space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                      <Target className="w-5 h-5 text-brand-primary" />
                      <span>Topic-Wise Mastery Center</span>
                    </h2>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Empirical calibration across the 5 core syllabus subjects for West Bengal exams
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-slate-400">
                    Target Benchmark: ≥ 70% Accuracy
                  </span>
                </div>

                <div className="space-y-4 pt-1">
                  {coreSubjects.map((subj) => {
                    const SubjectIcon = subj.icon;
                    const isEvaluated = subj.total > 0;
                    const isMastered = isEvaluated && subj.accuracy >= 70;
                    const isNeedsFocus = isEvaluated && subj.accuracy < 50;
                    const isInProgress = isEvaluated && subj.accuracy >= 50 && subj.accuracy < 70;

                    return (
                      <div
                        key={subj.id}
                        className="p-4 sm:p-5 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition-colors space-y-3"
                      >
                        <div className="flex items-center justify-between gap-3 flex-wrap">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 text-brand-primary flex items-center justify-center shrink-0 shadow-2xs">
                              <SubjectIcon className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`text-sm font-bold text-slate-900 ${lang === "bn" ? "font-bengali" : ""}`}>
                                  {pickLang(subj.name, subj.bengaliName)}
                                </span>
                              </div>
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                                {subj.topicTag}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 ml-auto">
                            {isMastered && (
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                                Mastered
                              </span>
                            )}
                            {isInProgress && (
                              <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                                In Progress
                              </span>
                            )}
                            {isNeedsFocus && (
                              <span className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-full">
                                Needs Practice
                              </span>
                            )}
                            {!isEvaluated && (
                              <span className="text-[10px] font-medium text-slate-400 bg-slate-100 px-2.5 py-0.5 rounded-full">
                                Not Evaluated
                              </span>
                            )}

                            <span className="text-sm font-black text-slate-900 min-w-[42px] text-right">
                              {isEvaluated ? `${subj.accuracy}%` : "--"}
                            </span>
                          </div>
                        </div>

                        {/* Progress Bar with Benchmark Marker */}
                        <div className="relative w-full bg-slate-200/80 h-2.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ${
                              isMastered ? "bg-emerald-500" : isNeedsFocus ? "bg-rose-500" : "bg-brand-primary"
                            }`}
                            style={{
                              width: `${isEvaluated ? Math.min(100, Math.max(5, subj.accuracy)) : 0}%`,
                            }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-xs text-slate-500 font-medium pt-0.5">
                          <span>
                            {isEvaluated
                              ? `${subj.correct} of ${subj.total} questions answered correctly`
                              : "No test data yet for this syllabus unit"}
                          </span>

                          <Link
                            href={`/exams?type=TOPIC_PRACTICE`}
                            className="text-xs font-bold text-brand-primary hover:text-brand-primary-dark inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>Practice Drills</span>
                            <ArrowRight className="w-3 h-3" />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* ── 06. PERSONALIZED PERFORMANCE INSIGHTS ─────────────────────── */}
            <section aria-label="Personalized Performance Insights">
              <div className="bg-white rounded-app p-6 sm:p-8 border border-slate-200/80 shadow-soft space-y-6">
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-brand-primary" />
                    <span>Your Performance Insights</span>
                  </h2>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Data-driven guidance derived directly from your official mock test submissions
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {performanceInsights.map((insight, idx) => (
                    <div
                      key={idx}
                      className="p-4 sm:p-5 rounded-2xl border border-slate-100 bg-slate-50/60 hover:bg-slate-50 transition-all flex flex-col justify-between space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 leading-snug">
                          {insight.title}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 border ${
                            insight.type === "strength"
                              ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                              : insight.type === "warning"
                              ? "text-rose-700 bg-rose-50 border-rose-200"
                              : insight.type === "pacing"
                              ? "text-indigo-700 bg-indigo-50 border-indigo-200"
                              : "text-amber-700 bg-amber-50 border-amber-200"
                          }`}
                        >
                          {insight.badgeText}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 leading-relaxed font-normal">
                        {insight.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* ── 07. RECENT MOCK TEST ACTIVITY ─────────────────────────────── */}
            <section aria-label="Recent Mock Activity">
              <div className="bg-white rounded-app p-6 sm:p-8 border border-slate-200/80 shadow-soft space-y-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                      <Clock className="w-5 h-5 text-brand-primary" />
                      <span>Recent Mock Test Activity</span>
                    </h2>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Your latest evaluated full mock tests and official scorecards
                    </p>
                  </div>

                  <Link
                    href="/exams"
                    className="text-xs font-bold text-brand-primary hover:text-brand-primary-dark flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <span>View All Catalog</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {recentTrends.length === 0 ? (
                  <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-2xl space-y-2 border border-slate-100">
                    <p className="font-bold text-sm text-slate-700">No mock tests attempted yet</p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Start your first official drill using your {siteConfig.pricing.free.freeTests} free credits to generate your performance trends and state percentile.
                    </p>
                    <div className="pt-2">
                      <Link href="/exams">
                        <button className="px-5 py-2.5 bg-brand-primary hover:bg-brand-primary-dark text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer">
                          Start First Mock Test
                        </button>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {recentTrends.map((test, index) => {
                      const isHigh = test.percentage >= 70;
                      const isMedium = test.percentage >= 50 && test.percentage < 70;

                      return (
                        <div
                          key={test.attempt_id || index}
                          className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50/80 px-2 rounded-xl transition-colors"
                        >
                          <div className="min-w-0 space-y-1">
                            <h3 className="font-bold text-slate-900 text-sm sm:text-base leading-snug">
                              {test.exam_title}
                            </h3>
                            <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
                              <span>{test.date}</span>
                              <span>•</span>
                              <span>TCS-iON Verified Evaluation</span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pt-2 sm:pt-0 border-t sm:border-0 border-slate-100">
                            <div className="text-left sm:text-right">
                              <span className="font-black text-slate-900 text-sm sm:text-base block">
                                {test.score} / {test.total_marks}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-400 block">
                                {test.percentage}% Score
                              </span>
                            </div>

                            {/* Performance Status Badge */}
                            {isHigh ? (
                              <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap">
                                Excellent (≥70%)
                              </span>
                            ) : isMedium ? (
                              <span className="bg-amber-50 text-amber-800 border border-amber-200 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap">
                                Good (50-69%)
                              </span>
                            ) : (
                              <span className="bg-rose-50 text-rose-700 border border-rose-200 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap">
                                Needs Review (&lt;50%)
                              </span>
                            )}

                            {test.attempt_id && (
                              <Link
                                href={`/exam/${test.exam_id || test.attempt_id}/result?attempt_id=${test.attempt_id}`}
                                className="p-2 text-slate-400 hover:text-brand-primary hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                title="View detailed scorecard and explanations"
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
            </section>

            {/* ── 08. MISTAKES NOTEBOOK FEATURE CARD ────────────────────────── */}
            <section aria-label="Mistakes Notebook">
              <div className="bg-white rounded-app p-6 sm:p-8 border border-slate-200/80 shadow-soft flex flex-col md:flex-row md:items-center justify-between gap-6 hover:border-rose-300/60 transition-all">
                <div className="space-y-2 max-w-xl">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-full">
                    <XCircle className="w-3.5 h-3.5 text-rose-600" />
                    <span>Personal Remediation</span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                    Learn From Your Mistakes
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 leading-relaxed font-normal">
                    Your mistakes are opportunities to improve. Review every question you answered incorrectly with step-by-step verified explanations.
                  </p>
                  <div className="flex items-center gap-4 text-xs font-semibold text-slate-600 pt-1">
                    <span>• {mistakes.length} Logged Mistakes</span>
                    <span>• Negative Mark Prevention</span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setActiveTab("MISTAKES");
                    const target = document.getElementById("navigation-tabs");
                    target?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="px-6 py-3 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold rounded-xl shadow-xs transition-colors shrink-0 flex items-center justify-center gap-2 cursor-pointer w-full md:w-auto"
                >
                  <span>Open Mistakes Notebook</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </section>

            {/* ── 09. ACHIEVEMENTS & MILESTONES ─────────────────────────────── */}
            <section aria-label="Achievements">
              <div className="bg-white rounded-app p-6 sm:p-8 border border-slate-200/80 shadow-soft space-y-6">
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                    <Award className="w-5 h-5 text-amber-500" />
                    <span>Aspirant Milestones &amp; Achievements</span>
                  </h2>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    State milestones unlocked through disciplined mock practice and accuracy targets
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {/* Milestone 1 */}
                  <div
                    className={`p-4 rounded-2xl border transition-all ${
                      testsCompleted >= 1
                        ? "bg-amber-50/50 border-amber-200/80 text-amber-950"
                        : "bg-slate-50/50 border-slate-200/60 text-slate-400"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-2xs">
                        <Flame className={`w-4 h-4 ${testsCompleted >= 1 ? "text-amber-500" : "text-slate-400"}`} />
                      </div>
                      {testsCompleted >= 1 ? (
                        <span className="text-[10px] font-extrabold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                          Unlocked
                        </span>
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </div>
                    <h4 className="text-xs font-bold mt-2 text-slate-900">First Step</h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">Complete your first full mock test.</p>
                  </div>

                  {/* Milestone 2 */}
                  <div
                    className={`p-4 rounded-2xl border transition-all ${
                      testsCompleted >= 1 && avgSpeed <= 45
                        ? "bg-amber-50/50 border-amber-200/80 text-amber-950"
                        : "bg-slate-50/50 border-slate-200/60 text-slate-400"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-2xs">
                        <Zap className={`w-4 h-4 ${testsCompleted >= 1 && avgSpeed <= 45 ? "text-amber-500" : "text-slate-400"}`} />
                      </div>
                      {testsCompleted >= 1 && avgSpeed <= 45 ? (
                        <span className="text-[10px] font-extrabold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                          Unlocked
                        </span>
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </div>
                    <h4 className="text-xs font-bold mt-2 text-slate-900">Speed Demon</h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">Maintain an average solving speed under 45s.</p>
                  </div>

                  {/* Milestone 3 */}
                  <div
                    className={`p-4 rounded-2xl border transition-all ${
                      testsCompleted >= 1 && overallAccuracy >= 70
                        ? "bg-amber-50/50 border-amber-200/80 text-amber-950"
                        : "bg-slate-50/50 border-slate-200/60 text-slate-400"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-2xs">
                        <Target className={`w-4 h-4 ${testsCompleted >= 1 && overallAccuracy >= 70 ? "text-amber-500" : "text-slate-400"}`} />
                      </div>
                      {testsCompleted >= 1 && overallAccuracy >= 70 ? (
                        <span className="text-[10px] font-extrabold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                          Unlocked
                        </span>
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </div>
                    <h4 className="text-xs font-bold mt-2 text-slate-900">Sharpshooter</h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">Attain overall accuracy of 70% or higher.</p>
                  </div>

                  {/* Milestone 4 */}
                  <div
                    className={`p-4 rounded-2xl border transition-all ${
                      testsCompleted >= 3
                        ? "bg-amber-50/50 border-amber-200/80 text-amber-950"
                        : "bg-slate-50/50 border-slate-200/60 text-slate-400"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-2xs">
                        <Trophy className={`w-4 h-4 ${testsCompleted >= 3 ? "text-amber-500" : "text-slate-400"}`} />
                      </div>
                      {testsCompleted >= 3 ? (
                        <span className="text-[10px] font-extrabold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                          Unlocked
                        </span>
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </div>
                    <h4 className="text-xs font-bold mt-2 text-slate-900">Disciplined Aspirant</h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">Complete at least 3 full-length mock examinations.</p>
                  </div>

                  {/* Milestone 5 */}
                  <div
                    className={`p-4 rounded-2xl border transition-all ${
                      totalAttempted >= 50
                        ? "bg-amber-50/50 border-amber-200/80 text-amber-950"
                        : "bg-slate-50/50 border-slate-200/60 text-slate-400"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-2xs">
                        <Layers className={`w-4 h-4 ${totalAttempted >= 50 ? "text-amber-500" : "text-slate-400"}`} />
                      </div>
                      {totalAttempted >= 50 ? (
                        <span className="text-[10px] font-extrabold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                          Unlocked
                        </span>
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </div>
                    <h4 className="text-xs font-bold mt-2 text-slate-900">Century Club</h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">Solve over 50 competitive exam practice questions.</p>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ── TAB 2: MISTAKES NOTEBOOK ────────────────────────────────────── */}
        {activeTab === "MISTAKES" && (
          <div className="bg-white rounded-app shadow-soft p-6 sm:p-8 border border-slate-200/80 space-y-6 animate-in fade-in duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
                  <XCircle className="w-5 h-5 text-rose-500" />
                  <span>Personal Mistakes Notebook</span>
                </h2>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Review incorrect questions with step-by-step verified derivations to eliminate negative marks
                </p>
              </div>
              <span className="text-xs font-bold text-slate-500">
                {mistakes.length} Logged Mistakes
              </span>
            </div>

            {mistakes.length === 0 ? (
              <div className="p-12 text-center text-slate-500 bg-slate-50 rounded-2xl space-y-2 border border-slate-100">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                <p className="font-bold text-slate-800 text-base">Mistakes Notebook is Clean</p>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Questions answered incorrectly in official mocks automatically log here with complete derivations.
                </p>
                <div className="pt-2">
                  <Link href="/exams">
                    <button className="px-5 py-2.5 bg-brand-primary hover:bg-brand-primary-dark text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer">
                      Practice Mock Tests
                    </button>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {mistakes.map((m, idx) => (
                  <div
                    key={m.question_id || idx}
                    className="p-5 rounded-2xl border border-rose-100 bg-rose-50/20 space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-500 uppercase tracking-wider">{m.subject || "General Studies"}</span>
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

                    <div className="flex items-center gap-4 text-xs pt-2 border-t border-rose-100/80">
                      <span className="text-rose-600 font-bold">
                        Your Choice: Option {m.user_selected_key || "None"}
                      </span>
                      <span className="text-emerald-700 font-bold">
                        Correct: Option {m.correct_key}
                      </span>
                    </div>

                    {m.explanation_en && (
                      <div className="bg-white p-3.5 rounded-xl border border-slate-200 text-xs text-slate-700 space-y-1 mt-2">
                        <strong className="text-slate-900 block font-bold">Verified Step-by-Step Derivation:</strong>
                        <p className="leading-relaxed whitespace-pre-line">{m.explanation_en}</p>
                        {m.explanation_bn && (
                          <p className="font-bengali leading-[1.68] text-slate-600 pt-1 border-t border-slate-100 mt-1">
                            {m.explanation_bn}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── TAB 3: TEST HISTORY (CHRONOLOGICAL SCORECARDS) ─────────────── */}
        {activeTab === "HISTORY" && (
          <div className="bg-white rounded-app shadow-soft p-6 sm:p-8 border border-slate-200/80 space-y-6 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
                  <HistoryIcon className="w-5 h-5 text-indigo-600" />
                  <span>Exam Attempt History &amp; Scorecards</span>
                </h2>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Complete chronological history of your official mock tests and sectional drills
                </p>
              </div>
              <span className="text-xs font-bold text-slate-500">
                {history.length} Completed Attempts
              </span>
            </div>

            {history.length === 0 ? (
              <div className="p-12 text-center text-slate-500 bg-slate-50 rounded-2xl space-y-3 border border-slate-100">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                  <HistoryIcon className="w-6 h-6" />
                </div>
                <p className="font-bold text-slate-800 text-base">No Mock Tests Attempted Yet</p>
                <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                  Your completed full-length tests and sectional drills will appear here with score breakdowns, percentiles, and verified step-by-step solution keys.
                </p>
                <div className="pt-2">
                  <Link href="/exams">
                    <button className="px-5 py-2.5 bg-brand-primary hover:bg-brand-primary-dark text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer">
                      Browse Exam Catalog
                    </button>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {history.map((item, idx) => {
                  const percentage =
                    item.score !== null && item.total_marks > 0
                      ? Math.round((item.score / item.total_marks) * 100)
                      : 0;
                  const isHigh = percentage >= 70;
                  const isMedium = percentage >= 50 && percentage < 70;

                  return (
                    <div
                      key={item.attempt_id || idx}
                      className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/80 px-2 rounded-xl transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-md uppercase">
                            {item.status || "MOCK EXAM"}
                          </span>
                          <span className="text-xs text-slate-400 font-medium">
                            {item.submitted_at
                              ? new Date(item.submitted_at).toLocaleDateString("en-IN", {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : "Recently Completed"}
                          </span>
                        </div>

                        <h3 className={`font-bold text-slate-900 text-base leading-snug ${lang === "bn" ? "font-bengali" : ""}`}>
                          {pickLang(item.exam_title_en, item.exam_title_bn)}
                        </h3>
                      </div>

                      <div className="flex items-center justify-between md:justify-end gap-4 shrink-0 pt-2 md:pt-0 border-t md:border-0 border-slate-100">
                        <div className="text-left md:text-right">
                          <span className="font-black text-slate-900 text-base block">
                            {item.score ?? 0} / {item.total_marks}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-400 block">
                            {percentage}% Aggregate
                          </span>
                        </div>

                        {/* Status Badge */}
                        {isHigh ? (
                          <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap">
                            Excellent (≥70%)
                          </span>
                        ) : isMedium ? (
                          <span className="bg-amber-50 text-amber-800 border border-amber-200 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap">
                            Good (50-69%)
                          </span>
                        ) : (
                          <span className="bg-rose-50 text-rose-700 border border-rose-200 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap">
                            Needs Review (&lt;50%)
                          </span>
                        )}

                        <Link
                          href={`/exam/${item.exam_id}/result?attempt_id=${item.attempt_id}`}
                          className="px-3.5 py-2 bg-brand-surface-base hover:bg-brand-primary-light text-brand-primary border border-slate-200 hover:border-brand-primary/30 text-xs font-bold rounded-xl transition-all inline-flex items-center gap-1.5 shadow-2xs"
                        >
                          <span>Scorecard</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── TAB 4: LEADERBOARD ──────────────────────────────────────────── */}
        {activeTab === "LEADERBOARD" && (
          <div className="bg-white rounded-app shadow-soft p-6 sm:p-8 border border-slate-200/80 space-y-6 animate-in fade-in duration-200">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" />
                  <span>All-Bengal WBCS Aspirants Leaderboard</span>
                </h2>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  State-wide percentile and rankings updated dynamically after each official attempt
                </p>
              </div>
              {leaderboard?.my_rank && (
                <span className="text-xs font-bold text-brand-primary bg-brand-primary-light/80 border border-brand-primary/20 px-3 py-1 rounded-full self-start sm:self-auto">
                  Your Position: #{leaderboard.my_rank}
                </span>
              )}
            </div>

            <div className="divide-y divide-slate-100">
              {leaderboard?.entries?.slice(0, 15).map((entry, idx) => {
                const isUser = entry.user_id === userProfile?.id || entry.is_current_user;

                return (
                  <div
                    key={entry.user_id || idx}
                    className={`py-3.5 px-3 flex items-center justify-between rounded-xl transition-colors ${
                      isUser
                        ? "bg-brand-primary-light/50 border border-brand-primary/30 font-bold"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg text-xs font-black flex items-center justify-center shrink-0 ${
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
                      <div className="min-w-0">
                        <span className="text-sm font-bold text-slate-900 block truncate">
                          {entry.full_name} {isUser && "(You)"}
                        </span>
                        <span className="text-[11px] text-slate-400 font-medium block">
                          {entry.tests_completed} Mocks Evaluated • {entry.batch_name || "General Batch"}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-sm font-extrabold text-brand-primary block">
                        {Number(entry.total_score || 0).toFixed(1)} Pts
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium block">
                        {Number(entry.average_accuracy || 0).toFixed(0)}% Accuracy
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

      </div>

      {/* ── EDIT PROFILE MODAL ───────────────────────────────────────────── */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-app max-w-md w-full p-6 shadow-soft border border-slate-100 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-brand-primary-light text-brand-primary flex items-center justify-center">
                  <UserIcon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Edit Aspirant Profile
                  </h3>
                  <p className="text-xs text-slate-400 font-medium">
                    Update personal details &amp; exam preferences
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {saveSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Profile updated successfully!</span>
              </div>
            )}

            {saveError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{saveError}</span>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  placeholder="e.g. Subhasish Roy"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Phone Number
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-xs font-bold text-slate-400">
                    +91
                  </span>
                  <input
                    type="tel"
                    value={editPhoneNumber}
                    onChange={(e) => setEditPhoneNumber(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    placeholder="10-digit mobile number"
                    className="w-full pl-12 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Used for exam admit card updates and OTP alerts.</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  {t("auth.preferredLang")}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditLanguage("en")}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      editLanguage === "en"
                        ? "bg-brand-primary text-white border-brand-primary shadow-xs"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditLanguage("bn")}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold font-bengali transition-all cursor-pointer ${
                      editLanguage === "bn"
                        ? "bg-brand-primary text-white border-brand-primary shadow-xs"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    বাংলা
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Primary Target Exam
                </label>
                <select
                  value={editTargetExam}
                  onChange={(e) => setEditTargetExam(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all cursor-pointer"
                >
                  <option value="WBPSC Clerkship & Miscellaneous">WBPSC Clerkship &amp; Miscellaneous</option>
                  <option value="WBCS Executive (Prelims & Mains)">WBCS Executive (Prelims &amp; Mains)</option>
                  <option value="WB Police Constable & SI">WB Police Constable &amp; SI (WBPRB)</option>
                  <option value="WBPSC Food SI">WBPSC Food SI (Sub-Inspector)</option>
                  <option value="General WBPSC Exams">General WBPSC State Services</option>
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-5 py-2.5 bg-brand-primary hover:bg-brand-primary-dark disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-soft transition-all cursor-pointer flex items-center gap-1.5"
                >
                  {isSavingProfile ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Changes</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Credit Upgrade & Wallet Ledger Modal ────────────────────────── */}
      {isUpgradeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-app max-w-md w-full p-6 shadow-soft border border-slate-100 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                  <Coins className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Mock Test Credits &amp; Wallet
                  </h3>
                  <p className="text-xs text-slate-400 font-medium">
                    {siteConfig.name} • {siteConfig.pricing.free.freeTests} Free Mocks Allotted on Registration
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsUpgradeModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Current Balance Card */}
            <div className="p-4 bg-amber-50 rounded-xl border border-amber-200/80 space-y-2 text-xs text-amber-900">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Current Plan</span>
                <span className="text-[10px] font-extrabold bg-amber-200/80 text-amber-900 px-2 py-0.5 rounded-full">
                  Free Starter
                </span>
              </div>
              <div className="font-extrabold flex items-center justify-between text-base text-amber-950">
                <span>Available Balance:</span>
                <span className="text-amber-800 font-black">{mockCredits} / {siteConfig.pricing.free.freeTests} Credits</span>
              </div>
              <p className="text-[11px] leading-relaxed text-amber-800">
                Every registered aspirant receives {siteConfig.pricing.free.freeTests} free official mock tests.
                Each mock test deduction is strictly protected by transactional pessimistic locking.
              </p>
            </div>

            {/* Redeem Voucher / Coupon Box (Single-Language EN / BN) */}
            <form
              onSubmit={handleRedeemCoupon}
              data-testid="coupon-redeem-form"
              className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
            >
              <label
                htmlFor="profile-coupon-input"
                className={`text-xs font-extrabold text-slate-900 block ${
                  lang === "bn" ? "font-bengali" : ""
                }`}
              >
                {lang === "bn"
                  ? "প্রোমো কোড বা ভাউচার রিডিম করুন"
                  : "Redeem Promo or Voucher Code"}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="profile-coupon-input"
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder={lang === "bn" ? "যেমন: WBCS50" : "e.g. WBCS50"}
                  maxLength={32}
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/15"
                />
                <button
                  type="submit"
                  disabled={isRedeemingCoupon}
                  data-testid="coupon-redeem-submit"
                  className={`px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer shrink-0 min-h-[36px] ${
                    lang === "bn" ? "font-bengali" : ""
                  }`}
                >
                  {isRedeemingCoupon
                    ? lang === "bn"
                      ? "যাচাই হচ্ছে..."
                      : "Applying..."
                    : lang === "bn"
                    ? "রিডিম করুন"
                    : "Apply"}
                </button>
              </div>
              {couponFeedback && (
                <p
                  role="status"
                  className={`text-[11px] font-semibold leading-snug px-2.5 py-1.5 rounded-lg border ${
                    couponFeedback.type === "success"
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-rose-50 text-rose-700 border-rose-200"
                  } ${lang === "bn" ? "font-bengali" : ""}`}
                >
                  {couponFeedback.text}
                </p>
              )}
            </form>

            {/* Wallet Transaction Ledger */}
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                Recent Wallet Ledger
              </h4>
              {walletData?.transactions && walletData.transactions.length > 0 ? (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs">
                  {walletData.transactions.slice(0, 5).map((tx) => (
                    <div key={tx.id} className="p-2.5 flex items-center justify-between hover:bg-slate-50">
                      <div>
                        <p className="font-bold text-slate-800 leading-snug">{tx.description || tx.transaction_type}</p>
                        <p className="text-[10px] text-slate-400">
                          {new Date(tx.created_at).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                      <span
                        className={`font-black text-xs px-2 py-0.5 rounded-full ${
                          tx.amount > 0
                            ? "text-emerald-700 bg-emerald-50"
                            : "text-rose-700 bg-rose-50"
                        }`}
                      >
                        {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs text-slate-500">
                  <p className="font-semibold text-slate-700">Signup Bonus Credited</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {siteConfig.pricing.free.freeTests} free mock credits were credited to your account upon registration.
                  </p>
                </div>
              )}
            </div>

            {/* Upgrade Plans */}
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                  Subscription Plans
                </h4>
                <Link
                  href="/pricing"
                  className="text-xs font-bold text-brand-primary hover:text-brand-primary-dark transition-colors"
                >
                  View All Plans →
                </Link>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-900">{siteConfig.pricing.monthly.name}</p>
                  <p className="text-[11px] text-slate-500">Unlimited mocks across all WB exams</p>
                </div>
                <span className="text-xs font-extrabold text-brand-primary">
                  {siteConfig.pricing.monthly.priceFormatted} / Month
                </span>
              </div>

              <div className="p-3.5 rounded-xl border border-brand-primary/30 bg-brand-primary/5 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-bold text-slate-900">{siteConfig.pricing.annual.name}</p>
                    <span className="text-[9px] font-black bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded-md">Save ₹200</span>
                  </div>
                  <p className="text-[11px] text-slate-500">12 months unlimited access · Effective ₹33/mo</p>
                </div>
                <span className="text-xs font-extrabold text-brand-primary">
                  {siteConfig.pricing.annual.priceFormatted} / Year
                </span>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <Link href="/pricing" className="block">
                <button className="w-full py-3 bg-brand-primary hover:bg-brand-primary-dark text-white text-xs font-bold rounded-xl shadow-soft transition-all cursor-pointer">
                  Upgrade on Pricing Page
                </button>
              </Link>
              <button
                onClick={() => setIsUpgradeModalOpen(false)}
                className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
