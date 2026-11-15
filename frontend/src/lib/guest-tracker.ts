/**
 * Guest Mock Attempt Tracker
 * Limits unauthenticated guest users to exactly ONE mock test before requiring signup.
 */

const GUEST_ATTEMPTS_STORAGE_KEY = "guest_mock_attempts";
export const GUEST_MAX_FREE_ATTEMPTS = 1;

export function getGuestMockAttempts(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = localStorage.getItem(GUEST_ATTEMPTS_STORAGE_KEY);
    return raw ? parseInt(raw, 10) || 0 : 0;
  } catch {
    return 0;
  }
}

export function incrementGuestMockAttempts(): number {
  if (typeof window === "undefined") return 1;
  try {
    const current = getGuestMockAttempts();
    const updated = current + 1;
    localStorage.setItem(GUEST_ATTEMPTS_STORAGE_KEY, updated.toString());
    return updated;
  } catch {
    return 1;
  }
}

export function resetGuestMockAttempts(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(GUEST_ATTEMPTS_STORAGE_KEY);
  } catch {}
}

export function hasExceededGuestLimit(): boolean {
  return getGuestMockAttempts() >= GUEST_MAX_FREE_ATTEMPTS;
}
