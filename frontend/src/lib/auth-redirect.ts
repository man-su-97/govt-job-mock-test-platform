/**
 * Sanitizes an internal redirect path from query params (`next` or `redirect`).
 * Prevents open redirects by allowing only relative paths starting with a single `/`.
 */
export function getSafeInternalRedirectPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return null;
  }
  return trimmed;
}

/**
 * Resolves the post-authentication destination and preserves `next` (or `redirect`)
 * when switching between `/signup` and `/login`.
 */
export function resolveAuthRedirect(searchParams: { get(name: string): string | null }): {
  destinationUrl: string;
  buildSwitchHref: (targetRoute: "/login" | "/signup") => string;
} {
  const nextParam = getSafeInternalRedirectPath(searchParams.get("next"));
  const redirectParam = getSafeInternalRedirectPath(searchParams.get("redirect"));
  const destinationUrl = nextParam || redirectParam || "/dashboard";

  const buildSwitchHref = (targetRoute: "/login" | "/signup") => {
    if (nextParam) {
      return `${targetRoute}?next=${encodeURIComponent(nextParam)}`;
    }
    if (redirectParam) {
      return `${targetRoute}?redirect=${encodeURIComponent(redirectParam)}`;
    }
    return targetRoute;
  };

  return { destinationUrl, buildSwitchHref };
}
