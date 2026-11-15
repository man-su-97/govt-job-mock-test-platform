"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { useExamStore } from "@/stores/exam-store";
import { Button } from "@/components/ui/Button";

export const CancelConfirmModal: React.FC = () => {
  const router = useRouter();
  const isCancelModalOpen = useExamStore((state) => state.isCancelModalOpen);
  const setCancelModalOpen = useExamStore((state) => state.setCancelModalOpen);
  const resetSession = useExamStore((state) => state.resetSession);
  const mode = useExamStore((state) => state.mode);

  if (!isCancelModalOpen) return null;

  const handleConfirmExit = () => {
    setCancelModalOpen(false);
    resetSession();
    router.push("/dashboard");
  };

  const isPractice = mode === "PRACTICE";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150 select-none"
    >
      <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-5 space-y-4 border border-slate-200">
        <div className="flex items-center space-x-3 text-rose-600">
          <div className="p-2.5 bg-rose-50 rounded-2xl border border-rose-200 flex-shrink-0">
            <LogOut className="w-6 h-6" />
          </div>
          <div>
            <h3 id="cancel-modal-title" className="text-base font-extrabold text-slate-900">
              {isPractice ? "Cancel Practice Drill?" : "Cancel & Exit Exam?"}
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              {isPractice
                ? "Return to dashboard without saving drill answers."
                : "Unsubmitted answers will not be scored or evaluated."}
            </p>
          </div>
        </div>

        <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs text-slate-600 space-y-1">
          <p className="font-semibold text-slate-800">
            {isPractice
              ? "Are you sure you want to exit?"
              : "⚠️ Your active exam attempt will be abandoned."}
          </p>
          <p className="text-[11px] text-slate-500">
            You will be redirected back to the candidate dashboard.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex space-x-2 pt-1">
          <Button
            type="button"
            variant="outline"
            className="flex-1 text-xs min-h-[44px] font-bold"
            onClick={() => setCancelModalOpen(false)}
          >
            {isPractice ? "Keep Practicing" : "Continue Exam"}
          </Button>
          <Button
            type="button"
            variant="danger"
            data-testid="confirm-cancel-exit-btn"
            className="flex-1 text-xs min-h-[44px] font-bold"
            onClick={handleConfirmExit}
          >
            Exit to Dashboard
          </Button>
        </div>
      </div>
    </div>
  );
};
