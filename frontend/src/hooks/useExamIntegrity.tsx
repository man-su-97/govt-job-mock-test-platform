"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";

export interface ExamIntegrityState {
  warningCount: number;
  maxWarnings: number;
  isWarningModalOpen: boolean;
  dismissWarning: () => void;
}

/**
 * Anti-Cheating Integrity Hook for WBPSC Mock Examination Mode.
 * Tracks tab-switching and window visibility changes via the Document Visibility API.
 * Automatically triggers exam submission if the candidate exceeds the violation limit.
 */
export function useExamIntegrity(
  isExamMode: boolean,
  onAutoSubmit: () => void,
  maxWarnings: number = 3
): ExamIntegrityState {
  const [warningCount, setWarningCount] = useState<number>(0);
  const [isWarningModalOpen, setIsWarningModalOpen] = useState<boolean>(false);
  const onAutoSubmitRef = useRef(onAutoSubmit);

  useEffect(() => {
    onAutoSubmitRef.current = onAutoSubmit;
  }, [onAutoSubmit]);

  useEffect(() => {
    // Only enforce strict integrity monitoring during live EXAM mode
    if (!isExamMode) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setWarningCount((prev) => {
          const nextCount = prev + 1;
          if (nextCount >= maxWarnings) {
            setIsWarningModalOpen(false);
            // Violation limit reached: immediately auto-submit exam
            onAutoSubmitRef.current();
            return nextCount;
          }
          setIsWarningModalOpen(true);
          return nextCount;
        });
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isExamMode, maxWarnings]);

  const dismissWarning = useCallback(() => {
    setIsWarningModalOpen(false);
  }, []);

  return {
    warningCount,
    maxWarnings,
    isWarningModalOpen,
    dismissWarning,
  };
}

interface ExamIntegrityWarningModalProps {
  isOpen: boolean;
  warningCount: number;
  maxWarnings: number;
  onDismiss: () => void;
}

/**
 * High-contrast, non-bypassable warning modal triggered on tab navigation.
 */
export const ExamIntegrityWarningModal: React.FC<ExamIntegrityWarningModalProps> = ({
  isOpen,
  warningCount,
  maxWarnings,
  onDismiss,
}) => {
  if (!isOpen) return null;

  const strikesLeft = Math.max(0, maxWarnings - warningCount);

  return (
    <div
      data-testid="integrity-warning-modal"
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm select-none animate-in fade-in duration-150"
    >
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 border-2 border-red-500 animate-in zoom-in-95 duration-150">
        <div className="flex items-center space-x-3 text-red-600">
          <div className="p-3 bg-red-100 rounded-2xl border border-red-200 flex-shrink-0">
            <ShieldAlert className="w-7 h-7 text-red-600" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Exam Integrity Warning ({warningCount}/{maxWarnings})
            </h3>
            <p className="text-xs text-red-600 font-semibold">
              Tab-Switch Violation Detected
            </p>
          </div>
        </div>

        <div className="bg-red-50/80 rounded-xl p-3.5 border border-red-200 text-xs text-slate-700 space-y-2">
          <p className="font-semibold text-red-900">
            You have navigated away from the active exam window.
          </p>
          <p className="leading-relaxed">
            WBPSC Mock Test Platform operates under strict examination protocols. Navigating to other tabs, apps, or browser windows is logged as a test security violation.
          </p>
          <div className="pt-1 font-bold text-red-700">
            ⚠️ Strike {warningCount} of {maxWarnings}. If you switch tabs {strikesLeft} more time{strikesLeft === 1 ? "" : "s"}, your exam will be automatically submitted immediately!
          </div>
        </div>

        <Button
          data-testid="dismiss-integrity-warning-btn"
          variant="danger"
          className="w-full text-xs font-extrabold min-h-[44px] bg-red-600 hover:bg-red-700 shadow-sm"
          onClick={onDismiss}
        >
          I Understand &amp; Resume Exam
        </Button>
      </div>
    </div>
  );
};
