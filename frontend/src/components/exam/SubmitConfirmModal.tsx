import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle } from "lucide-react";
import { useExamStore } from "@/stores/exam-store";
import { Button } from "@/components/ui/Button";
import { executeExamSubmission } from "@/lib/exam-submission";
import { toast } from "@/components/ui/Toast";

export const SubmitConfirmModal: React.FC = () => {
  const router = useRouter();
  const session = useExamStore((state) => state.session);
  const isSubmitModalOpen = useExamStore((state) => state.isSubmitModalOpen);
  const setSubmitModalOpen = useExamStore((state) => state.setSubmitModalOpen);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isSubmitModalOpen || !session) return null;

  const questions = session.questions;
  const answeredCount = questions.filter(
    (q) => q.saved_answer.selected_option_id !== null
  ).length;
  const markedCount = questions.filter(
    (q) => q.saved_answer.is_marked_for_review
  ).length;
  const unattemptedCount = questions.length - answeredCount;

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setError(null);

    await executeExamSubmission(router, {
      onError: (err) => {
        setIsSubmitting(false);
        const msg = err.message || "Failed to submit exam. Please try again.";
        setError(msg);
        toast.error(msg);
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150 select-none">
      <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-5 space-y-4">
        <div className="flex items-center space-x-3 text-amber-600">
          <div className="p-2.5 bg-amber-50 rounded-2xl border border-amber-200">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Submit Examination?
            </h3>
            <p className="text-xs text-slate-500">
              Answers will be evaluated with official negative marking.
            </p>
          </div>
        </div>

        {/* Quick Summary Grid */}
        <div className="grid grid-cols-3 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200 text-center text-xs">
          <div>
            <span className="block text-lg font-extrabold text-emerald-600">
              {answeredCount}
            </span>
            <span className="text-slate-500 font-medium">Answered</span>
          </div>
          <div>
            <span className="block text-lg font-extrabold text-purple-600">
              {markedCount}
            </span>
            <span className="text-slate-500 font-medium">Review</span>
          </div>
          <div>
            <span className="block text-lg font-extrabold text-slate-600">
              {unattemptedCount}
            </span>
            <span className="text-slate-500 font-medium">Unanswered</span>
          </div>
        </div>

        {error && (
          <p className="text-xs text-red-600 bg-red-50 p-2.5 rounded-lg border border-red-200 font-medium">
            {error}
          </p>
        )}

        {/* Actions */}
        <div className="flex space-x-2 pt-1">
          <Button
            variant="outline"
            className="flex-1 text-xs min-h-[44px] font-bold"
            onClick={() => setSubmitModalOpen(false)}
            disabled={isSubmitting}
          >
            Return to Test
          </Button>
          <Button
            variant="primary"
            className="flex-1 text-xs min-h-[44px] font-bold bg-emerald-600 hover:bg-emerald-700"
            onClick={handleSubmit}
            isLoading={isSubmitting}
          >
            Confirm &amp; Submit
          </Button>
        </div>
      </div>
    </div>
  );
};
