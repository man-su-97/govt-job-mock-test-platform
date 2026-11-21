import { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { apiClient } from "@/lib/api-client";
import { useExamStore } from "@/stores/exam-store";
import { AttemptResultDetail } from "@/types";

export interface SubmitOptions {
  onSuccess?: () => void;
  onError?: (error: Error) => void;
}

/**
 * Centrally coordinates exam/drill final submission:
 * 1. Awaits flushing the offline sync queue (`wb_offline_sync_queue`).
 * 2. If guest mode: grades answers on the backend against real exam questions and saves to sessionStorage.
 * 3. If authenticated mode: calls backend `POST /api/v1/attempts/{id}/submit` and redirects.
 */
export async function executeExamSubmission(
  router: AppRouterInstance,
  options?: SubmitOptions
): Promise<void> {
  const store = useExamStore.getState();
  const session = store.session;

  if (!session) {
    const err = new Error("No active exam session to submit.");
    options?.onError?.(err);
    return;
  }

  // 1. Always flush offline sync queue before submitting
  try {
    await store.flushOfflineQueue();
  } catch (syncErr) {
    console.warn("Offline queue flush before submit encountered error:", syncErr);
  }

  const isGuest = store.isGuest;
  const timeElapsedSeconds = store.timeElapsedSeconds;
  const remainingSeconds = store.remainingSeconds;
  const durationTotalSeconds = session.duration_minutes * 60;
  const timeTaken =
    timeElapsedSeconds > 0
      ? timeElapsedSeconds
      : Math.max(30, durationTotalSeconds - remainingSeconds);

  // ── Guest Mode Submission ──────────────────────────────────────────────────
  if (isGuest) {
    try {
      const attemptMode = store.mode || "EXAM";
      const guestPayload = {
        time_taken_seconds: timeTaken,
        mode: attemptMode,
        answers: session.questions.map((q) => ({
          question_id: q.question_id,
          selected_option_id: q.saved_answer.selected_option_id,
        })),
      };

      const gradedResult = await apiClient.gradeGuestAttempt(session.exam_id, guestPayload);

      if (typeof window !== "undefined") {
        try {
          sessionStorage.setItem(
            `wb_guest_result_${session.attempt_id}`,
            JSON.stringify(gradedResult)
          );
          sessionStorage.setItem(
            `wb_guest_payload_${session.attempt_id}`,
            JSON.stringify({
              exam_id: session.exam_id,
              mode: attemptMode,
              time_taken_seconds: timeTaken,
              answers: session.questions.map((q) => ({
                question_id: q.question_id,
                selected_option_id: q.saved_answer.selected_option_id,
              })),
            })
          );
        } catch (e) {
          console.warn("Failed saving guest result to sessionStorage", e);
        }
      }

      store.setSubmitModalOpen(false);
      options?.onSuccess?.();
      router.push(
        `/exam/${session.exam_id}/result?attempt_id=${session.attempt_id}&is_guest=true`
      );
    } catch (err: any) {
      options?.onError?.(err);
    }
    return;
  }

  // ── Authenticated Student Submission ───────────────────────────────────────
  try {
    await apiClient.submitAttempt(session.attempt_id);
    store.setSubmitModalOpen(false);
    options?.onSuccess?.();
    router.push(
      `/exam/${session.exam_id}/result?attempt_id=${session.attempt_id}`
    );
  } catch (err: any) {
    options?.onError?.(err);
  }
}

