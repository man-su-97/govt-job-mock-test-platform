"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle,
  XCircle,
  MinusCircle,
  Clock,
  Award,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Sparkles,
  Trophy,
  UserCheck,
  Languages,
} from "lucide-react";
import { AttemptResultDetail } from "@/types";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormattedQuestionText } from "@/components/ui/FormattedQuestionText";
import { apiClient } from "@/lib/api-client";

interface ResultViewProps {
  result: AttemptResultDetail;
  isGuest?: boolean;
}

export const ResultView: React.FC<ResultViewProps> = ({ result, isGuest = false }) => {
  const router = useRouter();
  const [filter, setFilter] = useState<"ALL" | "INCORRECT" | "CORRECT" | "UNATTEMPTED">("ALL");
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);
  const [lang, setLang] = useState<"bn" | "en">("bn");

  // Claim guest modal state
  const [isClaimModalOpen, setIsClaimModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"SIGNUP" | "LOGIN">("SIGNUP");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimSuccess, setClaimSuccess] = useState(false);

  const filteredQuestions = result.questions.filter((q) => {
    if (filter === "CORRECT") return q.is_correct_selection === true;
    if (filter === "INCORRECT") return q.is_correct_selection === false;
    if (filter === "UNATTEMPTED") return q.user_selected_option_id === null;
    return true;
  });

  const minutesTaken = Math.floor(result.time_taken_seconds / 60);
  const secondsTaken = result.time_taken_seconds % 60;

  // Handle conversion: register/login and claim attempt
  const handleClaimAttempt = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsClaiming(true);
    setClaimError(null);

    try {
      if (authMode === "SIGNUP") {
        await apiClient.signup(email, password, fullName || "WB Aspirant");
      } else {
        await apiClient.login(email, password);
      }

      // Read saved payload from sessionStorage
      let payloadData = {
        exam_id: result.exam_id,
        time_taken_seconds: result.time_taken_seconds,
        answers: result.questions.map((q) => ({
          question_id: q.question_id,
          selected_option_id: q.user_selected_option_id,
        })),
      };

      if (typeof window !== "undefined") {
        const stored = sessionStorage.getItem(`wb_guest_payload_${result.attempt_id}`);
        if (stored) {
          try {
            payloadData = JSON.parse(stored);
          } catch {}
        }
      }

      await apiClient.claimGuestAttempt(payloadData);
      setClaimSuccess(true);
      setTimeout(() => {
        router.push("/profile");
      }, 1500);
    } catch (err: any) {
      setClaimError(err.message || "Failed to link attempt. Please check your credentials.");
      setIsClaiming(false);
    }
  };

  return (
    <div className="space-y-6 pb-24 pt-4 px-4 sm:px-6 md:px-8 w-full max-w-3xl mx-auto">
      {/* ── Top Header ────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Link href="/dashboard" className="p-1 -ml-1 text-slate-600 hover:text-slate-900 touch-target">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-base font-extrabold text-slate-900">Scorecard &amp; Analysis</h1>
            <p className="text-xs text-slate-500 truncate max-w-[220px]">
              {result.exam_title_en}
            </p>
          </div>
        </div>

        {/* Language switch */}
        <button
          onClick={() => setLang(lang === "en" ? "bn" : "en")}
          className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 bg-white border border-slate-200 px-2.5 py-1 rounded-md shadow-2xs min-h-[44px]"
        >
          <Languages className="w-3.5 h-3.5 text-slate-500" />
          <span>{lang === "en" ? "বাংলা" : "ENG"}</span>
        </button>
      </div>

      {/* ── Guest Conversion Hook Banner ─────────────────────────────────── */}
      {isGuest && (
        <div className="bg-gradient-to-r from-amber-500 to-amber-600 text-white rounded-2xl p-4 shadow-sm space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-100 flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5" /> Practice Drill Completed
              </span>
              <h2 className="text-sm font-extrabold text-white">
                Save Score &amp; Mistakes to My Profile
              </h2>
              <p className="text-xs text-amber-100 leading-snug">
                Track your All-Bengal rank, bookmark wrong answers to your Mistakes Notebook, and view progress over time.
              </p>
            </div>
            <Sparkles className="w-8 h-8 text-amber-200 flex-shrink-0" />
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsClaimModalOpen(true)}
            className="w-full text-xs font-extrabold bg-white text-amber-900 hover:bg-amber-50 border-white min-h-[42px] shadow-2xs"
          >
            Save Attempt to My Profile →
          </Button>
        </div>
      )}

      {/* ── Main Score Banner ─────────────────────────────────────────────── */}
      <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl p-5 text-white shadow-md space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-400 font-medium uppercase tracking-wider">
              Total Score
            </span>
            <div className="flex items-baseline space-x-1.5 pt-0.5">
              <span className="text-3xl font-extrabold text-emerald-400">
                {result.score}
              </span>
              <span className="text-sm text-slate-400">
                / {result.total_marks}
              </span>
            </div>
          </div>
          <div className="text-right">
            <span className="text-[11px] text-slate-400 font-medium uppercase tracking-wider">
              Accuracy
            </span>
            <div className="text-2xl font-bold text-teal-300 pt-0.5">
              {result.accuracy_percentage}%
            </div>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-700/60 text-center text-xs">
          <div className="bg-slate-800/80 p-2 rounded-lg">
            <span className="block font-bold text-emerald-400">{result.correct_count}</span>
            <span className="text-[10px] text-slate-400">Correct</span>
          </div>
          <div className="bg-slate-800/80 p-2 rounded-lg">
            <span className="block font-bold text-red-400">{result.incorrect_count}</span>
            <span className="text-[10px] text-slate-400">Wrong</span>
          </div>
          <div className="bg-slate-800/80 p-2 rounded-lg">
            <span className="block font-bold text-slate-300">{result.unattempted_count}</span>
            <span className="text-[10px] text-slate-400">Skipped</span>
          </div>
          <div className="bg-slate-800/80 p-2 rounded-lg">
            <span className="block font-bold text-amber-300">
              {minutesTaken}m {secondsTaken}s
            </span>
            <span className="text-[10px] text-slate-400">Time Taken</span>
          </div>
        </div>
      </div>

      {/* ── Quick Action Row ──────────────────────────────────────────────── */}
      <div className="flex items-center gap-2">
        <Link href={`/exam/${result.exam_id}`} className="flex-1">
          <Button
            variant="outline"
            size="sm"
            className="w-full text-xs font-bold min-h-[42px] flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retake Drill</span>
          </Button>
        </Link>
        <Link href="/dashboard" className="flex-1">
          <Button
            variant="secondary"
            size="sm"
            className="w-full text-xs font-bold min-h-[42px]"
          >
            Dashboard
          </Button>
        </Link>
      </div>

      {/* ── Review Filters ────────────────────────────────────────────────── */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Question Solutions &amp; Derivations</h2>
          <span className="text-xs text-slate-500">
            {filteredQuestions.length} of {result.questions.length} questions
          </span>
        </div>

        <div className="flex space-x-1.5 overflow-x-auto no-scrollbar pb-1">
          {(["ALL", "INCORRECT", "CORRECT", "UNATTEMPTED"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors min-h-[36px] ${
                filter === tab
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              {tab.charAt(0) + tab.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {/* ── Question Details List with Formulas ───────────────────────────── */}
      <div className="space-y-3">
        {filteredQuestions.map((q, idx) => {
          const isExpanded = expandedIndex === idx;
          const statusIcon =
            q.is_correct_selection === true ? (
              <CheckCircle className="w-4 h-4 text-emerald-600" />
            ) : q.is_correct_selection === false ? (
              <XCircle className="w-4 h-4 text-red-600" />
            ) : (
              <MinusCircle className="w-4 h-4 text-slate-400" />
            );

          return (
            <Card key={q.question_id} className="p-4 space-y-3 shadow-2xs">
              <div
                className="flex items-start justify-between cursor-pointer"
                onClick={() => setExpandedIndex(isExpanded ? null : idx)}
              >
                <div className="flex items-center space-x-2">
                  {statusIcon}
                  <span className="text-xs font-bold text-slate-900">
                    Question {q.order_index}
                  </span>
                </div>
                {isExpanded ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </div>

              {/* Statement */}
              <div
                className={`text-sm text-slate-900 font-semibold ${
                  lang === "bn" ? "font-bengali leading-[1.68]" : "leading-relaxed"
                }`}
              >
                <FormattedQuestionText
                  text={lang === "bn" && q.statement_bn ? q.statement_bn : q.statement_en}
                />
              </div>

              {/* Options */}
              <div className="space-y-2 pt-1">
                {q.options.map((opt) => {
                  const isUserSelection = q.user_selected_option_id === opt.id;
                  const isCorrect = opt.is_correct;

                  let borderStyle = "border-slate-200 bg-white text-slate-800";
                  let badge = null;

                  if (isCorrect) {
                    borderStyle = "border-emerald-500 bg-emerald-50 text-emerald-950 font-bold";
                    badge = (
                      <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded ml-auto">
                        Correct Answer
                      </span>
                    );
                  } else if (isUserSelection && !isCorrect) {
                    borderStyle = "border-red-400 bg-red-50 text-red-950 font-bold";
                    badge = (
                      <span className="text-[10px] font-bold text-red-800 bg-red-100 px-1.5 py-0.5 rounded ml-auto">
                        Your Choice
                      </span>
                    );
                  }

                  return (
                    <div
                      key={opt.id}
                      className={`p-2.5 rounded-xl border text-xs flex items-center space-x-2.5 ${borderStyle}`}
                    >
                      <span className="font-extrabold w-5 text-center">{opt.option_key}.</span>
                      <span className="flex-1 font-medium">
                        <FormattedQuestionText
                          text={lang === "bn" && opt.text_bn ? opt.text_bn : opt.text_en}
                        />
                      </span>
                      {badge}
                    </div>
                  );
                })}
              </div>

              {/* Step-by-Step Derivation & Explanation */}
              {isExpanded && (q.explanation_en || q.explanation_bn) && (
                <div className="mt-3 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1.5 animate-in fade-in duration-150">
                  <span className="font-bold text-slate-800 block">
                    {lang === "bn" ? "ধাপে ধাপে সমাধান (Step-by-Step Explanation):" : "Step-by-Step Explanation:"}
                  </span>
                  <div className="text-slate-700 whitespace-pre-line leading-relaxed font-medium">
                    <FormattedQuestionText
                      text={lang === "bn" && q.explanation_bn ? q.explanation_bn : q.explanation_en}
                    />
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* ── Guest Claim Modal ─────────────────────────────────────────────── */}
      {isClaimModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center space-x-2">
                <UserCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="text-sm font-extrabold text-slate-900">
                  {authMode === "SIGNUP" ? "Create Free Aspirant Account" : "Sign In to Record Score"}
                </h3>
              </div>
              <button
                onClick={() => setIsClaimModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold p-1"
              >
                ✕
              </button>
            </div>

            {claimSuccess ? (
              <div className="text-center py-4 space-y-2">
                <CheckCircle className="w-10 h-10 text-emerald-600 mx-auto animate-bounce" />
                <h4 className="text-sm font-bold text-slate-900">Drill Saved Successfully!</h4>
                <p className="text-xs text-slate-500">
                  Redirecting to your student profile &amp; leaderboard...
                </p>
              </div>
            ) : (
              <form onSubmit={handleClaimAttempt} className="space-y-3">
                <p className="text-xs text-slate-500">
                  Save your {result.score} score, unlock your All-Bengal ranking, and store questions in your Mistakes Notebook.
                </p>

                {authMode === "SIGNUP" && (
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Sourav Mondal"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="aspirant@wbpsc.in"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="At least 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                {claimError && (
                  <p className="text-xs text-red-600 bg-red-50 p-2 rounded border border-red-200">
                    {claimError}
                  </p>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  isLoading={isClaiming}
                  className="w-full text-xs font-extrabold min-h-[44px] bg-emerald-600 hover:bg-emerald-700 shadow-sm"
                >
                  {authMode === "SIGNUP" ? "Register & Save to Profile" : "Sign In & Save to Profile"}
                </Button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => setAuthMode(authMode === "SIGNUP" ? "LOGIN" : "SIGNUP")}
                    className="text-xs font-bold text-primary-600 hover:text-primary-800"
                  >
                    {authMode === "SIGNUP"
                      ? "Already have an account? Sign In"
                      : "New aspirant? Create account"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export { ScorecardView } from "./ScorecardView";

