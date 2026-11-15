import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, PlayCircle, Loader2 } from "lucide-react";
import { useExamStore } from "@/stores/exam-store";
import { executeExamSubmission } from "@/lib/exam-submission";

interface TimerProps {
  className?: string;
}

export const Timer: React.FC<TimerProps> = ({ className }) => {
  const router = useRouter();
  const mode = useExamStore((state) => state.mode);
  const remainingSeconds = useExamStore((state) => state.remainingSeconds);
  const timeElapsedSeconds = useExamStore((state) => state.timeElapsedSeconds);
  const decrementTimer = useExamStore((state) => state.decrementTimer);
  const incrementStopwatch = useExamStore((state) => state.incrementStopwatch);
  const [isAutoSubmitting, setIsAutoSubmitting] = useState(false);

  useEffect(() => {
    if (mode === "EXAM") {
      if (remainingSeconds <= 0) {
        if (!isAutoSubmitting) {
          setIsAutoSubmitting(true);
          executeExamSubmission(router);
        }
        return;
      }
      const interval = setInterval(() => {
        decrementTimer();
      }, 1000);
      return () => clearInterval(interval);
    } else {
      // Practice Mode: Count up
      const interval = setInterval(() => {
        incrementStopwatch();
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [mode, remainingSeconds, decrementTimer, incrementStopwatch, router, isAutoSubmitting]);

  const formatNumber = (num: number) => String(num).padStart(2, "0");

  if (mode === "PRACTICE") {
    const minutes = Math.floor(timeElapsedSeconds / 60);
    const seconds = timeElapsedSeconds % 60;
    const formatted = `${formatNumber(minutes)}:${formatNumber(seconds)}`;

    return (
      <div
        data-testid="stopwatch-timer"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs sm:text-sm font-semibold bg-teal-50 text-teal-800 border border-teal-200 ${className || ""}`}
        title="Practice Mode Time Elapsed"
      >
        <PlayCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-600 flex-shrink-0" />
        <span className="font-mono text-base sm:text-lg font-bold tabular-nums tracking-tight">{formatted}</span>
      </div>
    );
  }

  // Auto-Submitting overlay indicator
  if (isAutoSubmitting) {
    return (
      <div
        data-testid="auto-submitting-badge"
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300 animate-pulse"
      >
        <Loader2 className="w-3.5 h-3.5 text-amber-600 animate-spin flex-shrink-0" />
        <span>Submitting...</span>
      </div>
    );
  }

  // Exam Mode
  const hours = Math.floor(remainingSeconds / 3600);
  const minutes = Math.floor((remainingSeconds % 3600) / 60);
  const seconds = remainingSeconds % 60;
  const isUrgent = remainingSeconds <= 300;

  const formattedTime =
    hours > 0
      ? `${formatNumber(hours)}:${formatNumber(minutes)}:${formatNumber(seconds)}`
      : `${formatNumber(minutes)}:${formatNumber(seconds)}`;

  return (
    <div
      data-testid="countdown-timer"
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs sm:text-sm font-semibold ${
        isUrgent
          ? "bg-red-50 text-red-700 border border-red-200"
          : "bg-slate-100 text-slate-800 border border-slate-200"
      } ${className || ""}`}
      title="Server-authoritative Countdown Timer"
    >
      <Clock className={`w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0 ${isUrgent ? "text-red-600 animate-pulse" : "text-slate-500"}`} />
      <span className="font-mono text-base sm:text-lg font-bold tabular-nums tracking-tight">{formattedTime}</span>
    </div>
  );
};
