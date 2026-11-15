"use client";

import { useEffect, useState } from "react";
import {
  getGuestMockAttempts,
  incrementGuestMockAttempts,
  resetGuestMockAttempts,
  hasExceededGuestLimit,
  GUEST_MAX_FREE_ATTEMPTS,
} from "@/lib/guest-tracker";

export function useGuestTracker() {
  const [attempts, setAttempts] = useState<number>(0);
  const [isLimitExceeded, setIsLimitExceeded] = useState<boolean>(false);

  useEffect(() => {
    const current = getGuestMockAttempts();
    setAttempts(current);
    setIsLimitExceeded(current >= GUEST_MAX_FREE_ATTEMPTS);
  }, []);

  const recordAttempt = () => {
    const updated = incrementGuestMockAttempts();
    setAttempts(updated);
    setIsLimitExceeded(updated >= GUEST_MAX_FREE_ATTEMPTS);
    return updated;
  };

  const reset = () => {
    resetGuestMockAttempts();
    setAttempts(0);
    setIsLimitExceeded(false);
  };

  return {
    attempts,
    isLimitExceeded,
    maxAttempts: GUEST_MAX_FREE_ATTEMPTS,
    recordAttempt,
    reset,
  };
}
