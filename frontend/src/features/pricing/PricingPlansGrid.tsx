"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useLanguage } from "@/context/LanguageContext";
import { LocalizedText } from "@/components/ui/LocalizedText";
import { toast } from "@/components/ui/Toast";
import { SubscriptionPlanItem } from "@/types";

export interface PricingPlanCardData {
  id: "free" | "monthly" | "annual";
  planCode?: "FREE_STARTER" | "MONTHLY_PRO" | "ANNUAL_PASS";
  name: string;
  subtitle: string;
  subtitleBn: string;
  basePrice: number;
  price: string;
  currency: string;
  period: string;
  description: string;
  badge: string | null;
  highlight: boolean;
  savingsCallout: string | null;
  ctaText: string;
  ctaHref: string;
  features: string[];
  notIncluded: string[];
}

interface PricingPlansGridProps {
  plans: PricingPlanCardData[];
  initialSaleDiscountPercent?: number;
  livePlans?: SubscriptionPlanItem[] | null;
  liveDiscountPercent?: number | null;
}

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export function toBengaliDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export const PricingPlansGrid: React.FC<PricingPlansGridProps> = ({
  plans,
  initialSaleDiscountPercent = 0,
  livePlans = null,
  liveDiscountPercent = null,
}) => {
  const { lang } = useLanguage();
  const [fetchedPlans, setFetchedPlans] = useState<SubscriptionPlanItem[] | null>(null);
  const [fetchedDiscount, setFetchedDiscount] = useState<number>(
    Math.max(0, Math.min(90, initialSaleDiscountPercent))
  );
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [checkingOutPlan, setCheckingOutPlan] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsLoggedIn(Boolean(localStorage.getItem("auth_token")));
    }

    // Skip duplicate fetch when parent PricingPageClient already fetched live plan state
    if (livePlans !== null || liveDiscountPercent !== null) return;

    let cancelled = false;
    apiClient
      .getSubscriptionPlans()
      .then((res) => {
        if (cancelled) return;
        if (Array.isArray(res?.plans)) {
          setFetchedPlans(res.plans);
        }
        setFetchedDiscount(
          Math.max(0, Math.min(90, Number(res?.active_sale_discount_percent ?? 0)))
        );
      })
      .catch(() => {
        // Fallback silently to /promotions/active or defaults
      });

    return () => {
      cancelled = true;
    };
  }, [livePlans, liveDiscountPercent]);

  const effectivePlans = livePlans ?? fetchedPlans;
  const saleDiscountPercent =
    liveDiscountPercent !== null && liveDiscountPercent !== undefined
      ? Math.max(0, Math.min(90, liveDiscountPercent))
      : fetchedDiscount;

  const liveByPlanId = useMemo(() => {
    const map = new Map<string, SubscriptionPlanItem>();
    if (Array.isArray(effectivePlans)) {
      for (const item of effectivePlans) {
        map.set(item.id, item);
      }
    }
    return map;
  }, [effectivePlans]);

  const visibleCards = useMemo(() => {
    return plans.filter((p) => {
      const live = liveByPlanId.get(p.id);
      if (live && live.is_active === false) return false;
      return true;
    });
  }, [plans, liveByPlanId]);

  const handleAuthenticatedCheckout = async (planId: "monthly" | "annual") => {
    setCheckingOutPlan(planId);
    try {
      const order = await apiClient.createSubscriptionCheckoutOrder(planId);
      if (order.gateway_configured && order.razorpay_order_id) {
        toast.success(
          `Order ${order.razorpay_order_id} ready: Payable ₹${order.payable_amount_inr}`
        );
      } else {
        toast.info(
          lang === "bn"
            ? `${order.plan_name}: ছাড়সহ প্রদেয় মূল্য ₹${toBengaliDigits(order.payable_amount_inr)}। পেমেন্ট গেটওয়ে সংযোগ শীঘ্রই চালু হবে।`
            : `${order.plan_name} checkout amount: ₹${order.payable_amount_inr} (${
                order.discount_percent > 0
                  ? `${order.discount_percent}% sale applied`
                  : "standard rate"
              }). Payment gateway setup is pending.`
        );
      }
    } catch (err: any) {
      toast.error(err?.message || "Unable to prepare checkout order right now.");
    } finally {
      setCheckingOutPlan(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch mb-16">
      {visibleCards.map((plan) => {
        const livePlan = liveByPlanId.get(plan.id);
        const resolvedBasePrice = livePlan ? Number(livePlan.base_price_inr) : plan.basePrice;
        const resolvedSubtitle = livePlan?.tagline_en || plan.subtitle;
        const resolvedSubtitleBn = livePlan?.tagline_bn ?? plan.subtitleBn;
        const resolvedDiscount = livePlan
          ? Number(livePlan.discount_percent ?? saleDiscountPercent)
          : saleDiscountPercent;

        const hasActiveSale = resolvedDiscount > 0 && resolvedBasePrice > 0;
        const slashedPrice = livePlan
          ? Number(livePlan.sale_price_inr)
          : hasActiveSale
          ? Math.round(resolvedBasePrice * (1 - resolvedDiscount / 100))
          : resolvedBasePrice;
        const savingsInr = hasActiveSale ? Math.max(0, resolvedBasePrice - slashedPrice) : 0;
        const saleBadgeText =
          lang === "bn"
            ? `${toBengaliDigits(resolvedDiscount)}% ছাড়`
            : `${resolvedDiscount}% OFF`;

        return (
          <div
            key={plan.id}
            data-testid={`pricing-card-${plan.id}`}
            className={`rounded-2xl p-6 sm:p-8 flex flex-col justify-between transition-all relative ${
              plan.highlight
                ? "bg-white border-2 border-brand-primary shadow-xl lg:-translate-y-2 ring-4 ring-indigo-50"
                : "bg-white border border-slate-200 shadow-sm hover:shadow-md"
            }`}
          >
            {plan.badge && (
              <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                <span
                  className={`px-3.5 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase shadow-sm whitespace-nowrap ${
                    plan.highlight
                      ? "bg-brand-primary text-white"
                      : "bg-slate-900 text-white"
                  }`}
                >
                  {plan.badge}
                </span>
              </div>
            )}

            <div>
              {/* Plan Heading */}
              <div className="mb-4 flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">{plan.name}</h2>
                  <p className="text-xs text-slate-500 font-bengali mt-0.5">
                    <LocalizedText en={resolvedSubtitle} bn={resolvedSubtitleBn} />
                  </p>
                </div>

                {hasActiveSale && (
                  <span
                    data-testid={`sale-badge-${plan.id}`}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wide bg-rose-600 text-white shadow-xs shrink-0 ${
                      lang === "bn" ? "font-bengali" : ""
                    }`}
                  >
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span>{saleBadgeText}</span>
                  </span>
                )}
              </div>

              {/* Price */}
              <div className="mb-4 pb-4 border-b border-slate-100">
                <div className="flex items-baseline gap-2 flex-wrap">
                  {hasActiveSale && (
                    <span
                      data-testid={`original-price-${plan.id}`}
                      className="text-xl sm:text-2xl font-bold line-through text-slate-400"
                    >
                      ₹{resolvedBasePrice}
                    </span>
                  )}
                  <span
                    data-testid={`final-price-${plan.id}`}
                    className="text-4xl sm:text-5xl font-black text-slate-900"
                  >
                    ₹{slashedPrice}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">/ {plan.period}</span>
                </div>
                <span className="text-[11px] text-slate-400 font-medium block mt-0.5">
                  Currency: {plan.currency} &middot; Inclusive of all taxes
                </span>

                {hasActiveSale ? (
                  <div className="mt-2.5 px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200/80 text-[11px] font-bold text-rose-700">
                    {lang === "bn"
                      ? `সেল অফারে সাশ্রয় ₹${toBengaliDigits(savingsInr)} (মূল দাম ₹${toBengaliDigits(resolvedBasePrice)})`
                      : `Flash sale applied: Save ₹${savingsInr} off standard ₹${resolvedBasePrice}`}
                  </div>
                ) : (
                  plan.savingsCallout && (
                    <div className="mt-2.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-[11px] font-semibold text-emerald-800">
                      {plan.savingsCallout}
                    </div>
                  )
                )}
              </div>

              <p className="text-xs text-slate-600 mb-6 leading-relaxed">{plan.description}</p>

              {/* Feature List */}
              <div className="space-y-3 mb-8">
                <p className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Included in this plan:
                </p>
                <ul className="space-y-2.5">
                  {plan.features.map((feature, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-700">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                {plan.notIncluded.length > 0 && (
                  <div className="pt-3 border-t border-slate-100">
                    <ul className="space-y-2">
                      {plan.notIncluded.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-xs text-slate-400">
                          <span className="w-3.5 h-3.5 flex items-center justify-center text-slate-400 font-bold shrink-0">
                            ✕
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            {/* CTA Button */}
            <div className="pt-4 border-t border-slate-100">
              {isLoggedIn && (plan.id === "monthly" || plan.id === "annual") ? (
                <button
                  type="button"
                  disabled={checkingOutPlan === plan.id}
                  onClick={() => handleAuthenticatedCheckout(plan.id as "monthly" | "annual")}
                  className={`w-full py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 ${
                    plan.highlight
                      ? "bg-brand-primary hover:bg-brand-primary-dark text-white shadow-md hover:shadow-lg"
                      : "bg-slate-900 hover:bg-slate-800 text-white shadow-sm"
                  }`}
                >
                  <span>
                    {checkingOutPlan === plan.id
                      ? "Preparing order..."
                      : hasActiveSale
                      ? `${plan.ctaText} · ₹${slashedPrice}`
                      : plan.ctaText}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <Link
                  href={plan.ctaHref}
                  className={`w-full py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                    plan.highlight
                      ? "bg-brand-primary hover:bg-brand-primary-dark text-white shadow-md hover:shadow-lg"
                      : "bg-slate-900 hover:bg-slate-800 text-white shadow-sm"
                  }`}
                >
                  <span>
                    {hasActiveSale && resolvedBasePrice > 0
                      ? `${plan.ctaText} · ₹${slashedPrice}`
                      : plan.ctaText}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}
              <p className="text-center text-[11px] text-slate-500 mt-2">
                {resolvedBasePrice === 0
                  ? "25 tests credited on registration"
                  : "100% secure payment via Razorpay"}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
};
