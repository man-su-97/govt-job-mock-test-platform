"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Sparkles, CheckCircle2, Loader2, ArrowRight, ShieldCheck, X, AlertTriangle, RotateCcw } from "lucide-react";
import { getApiBaseUrl } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";
import { toast } from "@/components/ui/Toast";

interface AiPreGenProgressModalProps {
  examId: string;
  examTitle?: string;
  isOpen: boolean;
  onComplete: () => void;
  onClose: () => void;
}

export const AiPreGenProgressModal: React.FC<AiPreGenProgressModalProps> = ({
  examId,
  examTitle,
  isOpen,
  onComplete,
  onClose,
}) => {
  const [progress, setProgress] = useState<{
    total: number;
    processed: number;
    is_complete: boolean;
    status: string;
    failed_count?: number;
    error_log?: string | null;
  }>({
    total: 0,
    processed: 0,
    is_complete: false,
    status: "IN_PROGRESS",
    failed_count: 0,
  });
  const [isError, setIsError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);

  const fetchProgress = useCallback(async () => {
    if (!examId) return;
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
      const res = await fetch(`${getApiBaseUrl()}/admin/exams/${examId}/ai-progress`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!res.ok) {
        throw new Error("Failed to poll AI progress");
      }

      const data = await res.json();
      setProgress(data);
      setIsError(false);
    } catch (err) {
      console.error("AI progress polling error:", err);
      setIsError(true);
    }
  }, [examId]);

  const handleRetryFailed = async () => {
    setIsRetrying(true);
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
      const res = await fetch(`${getApiBaseUrl()}/admin/exams/${examId}/retry-failed-ai`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to retry AI processing jobs.");
      }

      const data = await res.json();
      toast.success(data.message || "Failed AI jobs re-enqueued for background generation.");
      await fetchProgress();
    } catch (err: any) {
      toast.error(err.message || "Failed to re-enqueue AI jobs.");
    } finally {
      setIsRetrying(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !examId) return;

    let isMounted = true;
    let completedTimer: NodeJS.Timeout | null = null;

    const fetchProgress = async () => {
      try {
        const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
        const res = await fetch(`${getApiBaseUrl()}/admin/exams/${examId}/ai-progress`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (!res.ok) {
          throw new Error("Failed to poll AI progress");
        }

        const data = await res.json();
        if (isMounted) {
          setProgress(data);
          setIsError(false);

          if (data.is_complete && data.total > 0) {
            // Auto-advance after 1.5s celebratory confirmation
            completedTimer = setTimeout(() => {
              if (isMounted) {
                onComplete();
              }
            }, 1500);
          }
        }
      } catch (err) {
        console.error("AI progress polling error:", err);
        if (isMounted) setIsError(true);
      }
    };

    // Immediate initial fetch
    fetchProgress();

    // 3-second polling interval
    const interval = setInterval(fetchProgress, 3000);

    return () => {
      isMounted = false;
      clearInterval(interval);
      if (completedTimer) clearTimeout(completedTimer);
    };
  }, [isOpen, examId, onComplete]);

  if (!isOpen) return null;

  const percentage =
    progress.total > 0
      ? Math.min(100, Math.round((progress.processed / progress.total) * 100))
      : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
              {progress.is_complete ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              ) : (
                <Sparkles className="w-5 h-5 text-indigo-600 animate-pulse" />
              )}
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 block">
                AI Solution &amp; Bilingual Translation Pipeline
              </span>
              <h3 className="text-base font-bold text-slate-900 leading-tight">
                {examTitle || "Mock Test Questions"}
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg touch-target"
            title="Dismiss to background"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status Callout */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-700 flex items-center gap-1.5">
              {!progress.is_complete && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
              )}
              {progress.is_complete ? (
                <span className="text-emerald-700 font-bold">
                  All derivations generated &amp; translations completed!
                </span>
              ) : progress.status === "PENDING" ? (
                <span>
                  Queued in database processing queue... ({progress.processed}/
                  {progress.total || "..."})
                </span>
              ) : (
                <span>
                  Our AI is generating solutions &amp; filling missing translations... ({progress.processed}/
                  {progress.total || "..."})
                </span>
              )}
            </span>
            <span className="font-extrabold text-indigo-600">{percentage}%</span>
          </div>

          {/* Progress Bar */}
          <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden p-0.5 border border-slate-200/70">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                progress.is_complete
                  ? "bg-emerald-500"
                  : "bg-gradient-to-r from-brand-primary via-indigo-500 to-brand-accent animate-pulse"
              }`}
              style={{ width: `${Math.max(4, percentage)}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>
              Queue:{" "}
              <strong className="text-indigo-600 font-bold uppercase">
                {progress.status || "PENDING"}
              </strong>{" "}
              (PostgreSQL Persistent Worker)
            </span>
            <span>{progress.total - progress.processed} remaining</span>
          </div>
        </div>

        {/* Failed Jobs Alert & One-Click Retry */}
        {((progress.failed_count ?? 0) > 0 || progress.status === "FAILED") && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 space-y-2 animate-in fade-in">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-rose-900 font-bold text-xs">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  {progress.failed_count || 1} AI Generation Job(s) Failed
                </span>
              </div>
              <button
                type="button"
                onClick={handleRetryFailed}
                disabled={isRetrying}
                className="px-3 py-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${isRetrying ? "animate-spin" : ""}`} />
                <span>{isRetrying ? "Retrying..." : "Retry Failed Jobs"}</span>
              </button>
            </div>
            {progress.error_log && (
              <p className="text-[11px] text-rose-700 font-mono bg-white/70 p-1.5 rounded border border-rose-100 truncate">
                {progress.error_log}
              </p>
            )}
          </div>
        )}

        {/* Benefits Notice */}
        <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl p-3 text-xs text-indigo-900 space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-indigo-950">
            <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Zero Student Latency Architecture</span>
          </div>
          <p className="text-[11px] text-indigo-700 leading-relaxed">
            By pre-generating solutions once during ingestion, students get instantaneous step-by-step
            mathematical derivations in Practice Mode without incurring live LLM costs.
          </p>
        </div>

        {/* Error notification if any */}
        {isError && (
          <p className="text-xs text-amber-600 bg-amber-50 p-2 rounded-lg border border-amber-200">
            Polling network check in progress... will retry automatically in 3s.
          </p>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onClose}
            className="text-xs font-bold"
          >
            Run in Background
          </Button>

          {progress.is_complete && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={onComplete}
              className="text-xs font-bold flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <span>Review Solutions in Staging</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
