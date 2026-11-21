"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/api-client";
import { AttemptResultDetail } from "@/types";
import { ScorecardView } from "@/features/results/ScorecardView";
import { Button } from "@/components/ui/Button";

const isValidUUID = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

function ExamResultContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const examId = params.id as string;
  const attemptId = searchParams.get("attempt_id") || "";
  const isGuestParam = searchParams.get("is_guest") === "true";

  const [result, setResult] = useState<AttemptResultDetail | null>(null);
  const [isGuest, setIsGuest] = useState(isGuestParam);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadResult() {
      // 1. Check if guest result exists in sessionStorage
      if (typeof window !== "undefined" && attemptId) {
        const storedGuestResult = sessionStorage.getItem(`wb_guest_result_${attemptId}`);
        if (storedGuestResult) {
          try {
            const parsed = JSON.parse(storedGuestResult);
            setResult(parsed);
            setIsGuest(true);
            setIsLoading(false);
            return;
          } catch {}
        }
      }

      // 2. If authenticated and has a valid UUID attempt_id, fetch from backend
      if (!isGuestParam && attemptId && isValidUUID(attemptId)) {
        try {
          const data = await apiClient.getAttemptResult(attemptId);
          setResult(data);
          setIsGuest(false);
          setIsLoading(false);
          return;
        } catch (err) {
          console.warn("Backend getAttemptResult failed:", err);
        }
      }

      // 3. No dummy data injection: leave result as null
      setResult(null);
      setIsLoading(false);
    }
    loadResult();
  }, [examId, attemptId, isGuestParam]);

  if (isLoading) {
    return (
      <div className="w-full max-w-3xl mx-auto p-4 sm:p-6 md:p-8 space-y-6 animate-pulse">
        {/* Header Skeleton */}
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-5 w-48 bg-slate-200 rounded-md" />
            <div className="h-3 w-32 bg-slate-200 rounded-md" />
          </div>
          <div className="h-8 w-20 bg-slate-200 rounded-md" />
        </div>

        {/* Hero Card Skeleton */}
        <div className="bg-slate-900/90 rounded-3xl p-6 space-y-5">
          <div className="flex justify-between items-center pb-4 border-b border-slate-800">
            <div className="h-6 w-44 bg-slate-800 rounded-full" />
            <div className="h-4 w-24 bg-slate-800 rounded-md" />
          </div>
          <div className="flex justify-between items-center">
            <div className="space-y-2">
              <div className="h-3 w-20 bg-slate-800 rounded-md" />
              <div className="h-8 w-28 bg-slate-700 rounded-md" />
            </div>
            <div className="space-y-2 text-right">
              <div className="h-3 w-16 bg-slate-800 rounded-md ml-auto" />
              <div className="h-8 w-20 bg-slate-700 rounded-md ml-auto" />
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2 pt-2">
            <div className="h-14 bg-slate-800 rounded-2xl" />
            <div className="h-14 bg-slate-800 rounded-2xl" />
            <div className="h-14 bg-slate-800 rounded-2xl" />
            <div className="h-14 bg-slate-800 rounded-2xl" />
          </div>
        </div>

        {/* Loading text feedback */}
        <div className="text-center py-4 space-y-1">
          <p className="text-xs font-bold text-slate-700">
            {searchParams.get("mode") === "PRACTICE"
              ? "Preparing your practice review..."
              : "Calculating your All-Bengal Rank..."}
          </p>
          <p className="text-[11px] text-slate-400">
            {searchParams.get("mode") === "PRACTICE"
              ? "Generating step-by-step solutions & explanations"
              : "Evaluating negative marking and percentile placement"}
          </p>
        </div>

        {/* Action Button Skeletons */}
        <div className="flex gap-3">
          <div className="h-11 flex-1 bg-slate-200 rounded-xl" />
          <div className="h-11 flex-1 bg-slate-200 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="w-full max-w-md mx-auto p-8 text-center space-y-4 my-12 bg-white rounded-2xl border border-slate-200 shadow-sm">
        <p className="text-sm font-extrabold text-slate-900">Scorecard Not Available</p>
        <p className="text-xs text-slate-500 leading-relaxed">
          No submitted attempt found for this test. Please select an active mock test from your dashboard.
        </p>
        <Link href="/dashboard" className="inline-block">
          <Button variant="primary" size="sm" className="text-xs font-bold min-h-[40px]">
            Return to Dashboard
          </Button>
        </Link>
      </div>
    );
  }

  return <ScorecardView result={result} isGuest={isGuest} />;
}

export default function ExamResultPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <ExamResultContent />
    </Suspense>
  );
}
