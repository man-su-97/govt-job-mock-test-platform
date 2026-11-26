"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Clock, X } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useLanguage } from "@/context/LanguageContext";
import { PromotionalBannerItem } from "@/types";

interface PromoAnnouncementBarProps {
  page: "DASHBOARD" | "EXAM_CATALOG";
  className?: string;
}

const DISMISSED_STORAGE_KEY = "parikshagrid_dismissed_banners";

const THEME_STYLES: Record<
  string,
  {
    wrapper: string;
    pill: string;
    countdown: string;
  }
> = {
  AMBER_FIRE: {
    wrapper: "bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600",
    pill: "bg-black/20 text-amber-50 border-white/25",
    countdown: "bg-black/25 text-white border-white/20",
  },
  ROYAL_BLUE: {
    wrapper: "bg-gradient-to-r from-indigo-700 via-brand-primary to-blue-600",
    pill: "bg-white/15 text-indigo-50 border-white/25",
    countdown: "bg-black/25 text-white border-white/20",
  },
  EMERALD_GREEN: {
    wrapper: "bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600",
    pill: "bg-black/20 text-emerald-50 border-white/25",
    countdown: "bg-black/25 text-white border-white/20",
  },
  SUNSET_ORANGE: {
    wrapper: "bg-gradient-to-r from-orange-600 via-pink-600 to-rose-600",
    pill: "bg-black/20 text-rose-50 border-white/25",
    countdown: "bg-black/25 text-white border-white/20",
  },
  PURPLE_HAZE: {
    wrapper: "bg-gradient-to-r from-purple-700 via-violet-600 to-indigo-700",
    pill: "bg-white/15 text-purple-50 border-white/25",
    countdown: "bg-black/25 text-white border-white/20",
  },
};

const CTA_BN_FALLBACKS: Record<string, string> = {
  "view plans": "প্ল্যান দেখুন",
  "view pricing": "প্ল্যান দেখুন",
  "explore now": "এখনই দেখুন",
  "take test now": "টেস্ট দিন",
  "get offer": "অফার নিন",
  "claim offer": "অফার নিন",
  "view offer": "অফার দেখুন",
  "join now": "যোগ দিন",
  "shop now": "এখনই কিনুন",
  "upgrade now": "আপগ্রেড করুন",
};

function resolveBannerBadge(
  bannerType: string,
  discountPercent: number | undefined,
  lang: "en" | "bn"
): string {
  const normalized = (bannerType || "ANNOUNCEMENT").toUpperCase();
  const pct = discountPercent && discountPercent > 0 ? discountPercent : 0;
  if (normalized === "FLASH_SALE") {
    if (pct > 0) {
      return lang === "bn" ? `⚡ ফ্ল্যাশ সেল · ${pct}% ছাড়` : `⚡ Flash Sale · ${pct}% OFF`;
    }
    return lang === "bn" ? "⚡ ফ্ল্যাশ সেল" : "⚡ Flash Sale";
  }
  if (normalized === "DISCOUNT_OFFER") {
    if (pct > 0) {
      return lang === "bn" ? `🏷️ অফার · ${pct}% ছাড়` : `🏷️ Offer · ${pct}% OFF`;
    }
    return lang === "bn" ? "🏷️ অফার" : "🏷️ Offer";
  }
  if (normalized === "EXAM_ALERT") {
    return lang === "bn" ? "🔔 পরীক্ষার আপডেট" : "🔔 Exam Alert";
  }
  return lang === "bn" ? "📢 আপডেট" : "📢 Update";
}

function resolveCtaText(
  ctaEn: string | null | undefined,
  ctaBn: string | null | undefined,
  lang: "en" | "bn"
): string {
  const cleanEn = (ctaEn || "").trim();
  const safeEn = !cleanEn || cleanEn.toLowerCase() === "explore mocks" ? "View Plans" : cleanEn;
  if (lang === "bn") {
    if (ctaBn && ctaBn.trim()) return ctaBn.trim();
    const mapped = CTA_BN_FALLBACKS[safeEn.toLowerCase()];
    if (mapped) return mapped;
    return "প্ল্যান দেখুন";
  }
  return safeEn;
}

function formatCompactCountdown(remainingMs: number): string {
  if (remainingMs <= 0) return "0h 00m 00s";
  const totalSeconds = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");

  if (days >= 1) {
    return `${days}d ${hh}h ${mm}m`;
  }
  return `${hh}h ${mm}m ${ss}s`;
}

function loadDismissedIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(DISMISSED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function saveDismissedIds(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * E-commerce horizontal slide carousel announcement & sale bar driven by
 * Admin promotional banners and synchronized with server UTC time.
 */
export const PromoAnnouncementBar: React.FC<PromoAnnouncementBarProps> = ({
  page,
  className = "",
}) => {
  const { lang, pickLang } = useLanguage();
  const [banners, setBanners] = useState<PromotionalBannerItem[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [serverDriftMs, setServerDriftMs] = useState(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    setDismissedIds(loadDismissedIds());
  }, []);

  useEffect(() => {
    let cancelled = false;
    apiClient
      .getActivePromotions(page)
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.banners) ? res.banners : [];
        setBanners(list);
        if (res?.server_time_utc) {
          const serverMs = new Date(res.server_time_utc).getTime();
          if (!Number.isNaN(serverMs)) {
            setServerDriftMs(serverMs - Date.now());
          }
        }
      })
      .catch(() => {
        // Fail silently so storefront views never break on transient API errors
      });

    return () => {
      cancelled = true;
    };
  }, [page]);

  const visibleBanners = useMemo(() => {
    const authoritativeNow = nowMs + serverDriftMs;
    return banners.filter((b) => {
      if (dismissedIds.includes(b.id)) return false;
      if (b.ends_at) {
        const endMs = new Date(b.ends_at).getTime();
        if (!Number.isNaN(endMs) && endMs <= authoritativeNow) return false;
      }
      return true;
    });
  }, [banners, dismissedIds, nowMs, serverDriftMs]);

  useEffect(() => {
    if (currentIndex >= visibleBanners.length && visibleBanners.length > 0) {
      setCurrentIndex(0);
    }
  }, [currentIndex, visibleBanners.length]);

  const hasExpiry = visibleBanners.some((b) => Boolean(b.ends_at));

  // Tick countdown once per second when any visible banner has an expiry timestamp
  useEffect(() => {
    if (!hasExpiry) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [hasExpiry]);

  // Auto-advance every 4500ms when >1 banner is active and not hovered/touched
  useEffect(() => {
    if (visibleBanners.length <= 1 || isPaused) return;
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % visibleBanners.length);
    }, 4500);
    return () => clearInterval(interval);
  }, [visibleBanners.length, isPaused]);

  if (visibleBanners.length === 0) return null;

  const authoritativeNow = nowMs + serverDriftMs;

  const handleDismiss = (bannerId: string) => {
    const next = Array.from(new Set([...dismissedIds, bannerId]));
    setDismissedIds(next);
    saveDismissedIds(next);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    setIsPaused(true);
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const startX = touchStartXRef.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    touchStartXRef.current = null;
    setIsPaused(false);

    if (startX === null || endX === null || visibleBanners.length <= 1) return;
    const deltaX = endX - startX;
    if (Math.abs(deltaX) < 40) return;

    if (deltaX < 0) {
      setCurrentIndex((prev) => (prev + 1) % visibleBanners.length);
    } else {
      setCurrentIndex((prev) => (prev - 1 + visibleBanners.length) % visibleBanners.length);
    }
  };

  return (
    <div
      role="region"
      aria-label={lang === "bn" ? "অফার ও ঘোষণা" : "Promotional Announcements"}
      data-testid="promo-announcement-bar"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`relative w-full rounded-xl overflow-hidden shadow-sm text-white select-none ${className}`}
    >
      {/* Horizontal Slide Track */}
      <div
        className="flex transition-transform duration-500 ease-out"
        style={{ transform: `translateX(-${currentIndex * 100}%)` }}
      >
        {visibleBanners.map((banner) => {
          const theme = THEME_STYLES[banner.theme_style] || THEME_STYLES.AMBER_FIRE;
          const badgeText = resolveBannerBadge(banner.banner_type, banner.discount_percent, lang);
          const messageText = pickLang(banner.message_en, banner.message_bn);
          const ctaLabel = resolveCtaText(banner.cta_text_en, banner.cta_text_bn, lang);
          const safeHref =
            banner.cta_link && banner.cta_link.startsWith("/") ? banner.cta_link : "/pricing";

          const endMs = banner.ends_at ? new Date(banner.ends_at).getTime() : NaN;
          const remainingMs = !Number.isNaN(endMs) ? endMs - authoritativeNow : 0;
          const showCountdown = !Number.isNaN(endMs) && remainingMs > 0;
          const countdownText = showCountdown ? formatCompactCountdown(remainingMs) : "";

          return (
            <div
              key={banner.id}
              className={`w-full shrink-0 py-2.5 px-3 sm:px-5 ${
                visibleBanners.length > 1 ? "pb-5 sm:pb-5" : ""
              } ${theme.wrapper}`}
            >
              {/* ── Mobile (< sm): Clean Two-Row Layout ───────────────────── */}
              <div className="sm:hidden">
                {/* Top Row: Type Badge on left, Compact Countdown + Dismiss on right */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold leading-tight border shrink-0 whitespace-nowrap ${theme.pill} ${
                      lang === "bn" ? "font-bengali" : ""
                    }`}
                  >
                    {badgeText}
                  </span>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {showCountdown && (
                      <span
                        aria-label={
                          lang === "bn"
                            ? `অফার শেষ হতে বাকি ${countdownText}`
                            : `Offer ends in ${countdownText}`
                        }
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap font-mono tabular-nums ${theme.countdown}`}
                      >
                        <Clock className="w-3 h-3 shrink-0 opacity-90" />
                        <span>{countdownText}</span>
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDismiss(banner.id)}
                      aria-label={lang === "bn" ? "ঘোষণা বন্ধ করুন" : "Dismiss announcement"}
                      className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-white/20 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Bottom Row: Static Message on left, Crisp Pill CTA on right */}
                <div className="flex items-center justify-between gap-3 mt-2">
                  <p
                    className={`min-w-0 flex-1 text-xs font-semibold leading-snug line-clamp-2 ${
                      lang === "bn" ? "font-bengali" : ""
                    }`}
                  >
                    {messageText}
                    {banner.coupon_code ? (
                      <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-white/15 border border-white/25 text-[10px] font-mono font-bold tracking-wider align-middle">
                        {banner.coupon_code}
                      </span>
                    ) : null}
                  </p>

                  <Link
                    href={safeHref}
                    className={`shrink-0 bg-white text-slate-900 hover:bg-slate-50 font-semibold text-xs px-3 py-1.5 rounded-full shadow-sm transition-colors whitespace-nowrap ${
                      lang === "bn" ? "font-bengali" : ""
                    }`}
                  >
                    {ctaLabel}
                  </Link>
                </div>
              </div>

              {/* ── Desktop (sm+): Single Horizontal Row ──────────────────── */}
              <div className="hidden sm:flex sm:flex-row sm:items-center sm:justify-between gap-3 min-h-[32px]">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold leading-tight border shrink-0 whitespace-nowrap ${theme.pill} ${
                      lang === "bn" ? "font-bengali" : ""
                    }`}
                  >
                    {badgeText}
                  </span>

                  <p
                    className={`text-sm font-semibold leading-snug truncate ${
                      lang === "bn" ? "font-bengali" : ""
                    }`}
                    title={messageText}
                  >
                    {messageText}
                  </p>

                  {banner.coupon_code && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white/15 border border-white/25 text-[11px] font-mono font-bold tracking-wider shrink-0">
                      {lang === "bn" ? `কোড: ${banner.coupon_code}` : `Code: ${banner.coupon_code}`}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {showCountdown && (
                    <span
                      aria-label={
                        lang === "bn"
                          ? `অফার শেষ হতে বাকি ${countdownText}`
                          : `Offer ends in ${countdownText}`
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap font-mono tabular-nums ${theme.countdown}`}
                    >
                      <Clock className="w-3 h-3 shrink-0 opacity-90" />
                      <span>{countdownText}</span>
                    </span>
                  )}

                  <Link
                    href={safeHref}
                    className={`shrink-0 bg-white text-slate-900 hover:bg-slate-50 font-semibold text-xs px-3 py-1.5 rounded-full shadow-sm transition-colors whitespace-nowrap ${
                      lang === "bn" ? "font-bengali" : ""
                    }`}
                  >
                    {ctaLabel}
                  </Link>

                  <button
                    type="button"
                    onClick={() => handleDismiss(banner.id)}
                    aria-label={lang === "bn" ? "ঘোষণা বন্ধ করুন" : "Dismiss announcement"}
                    className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-white/20 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Minimalist Bottom-Center Carousel Dots */}
      {visibleBanners.length > 1 && (
        <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10">
          {visibleBanners.map((b, idx) => {
            const isActive = idx === currentIndex;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                aria-label={
                  lang === "bn" ? `ঘোষণা ${idx + 1} দেখুন` : `Show announcement ${idx + 1}`
                }
                className={
                  isActive
                    ? "w-4 h-1.5 bg-white rounded-full transition-all cursor-pointer"
                    : "w-1.5 h-1.5 bg-white/45 hover:bg-white/75 rounded-full transition-all cursor-pointer"
                }
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
