"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CreditCard, HelpCircle, Sparkles } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useLanguage } from "@/context/LanguageContext";
import { siteConfig } from "@/config/site";
import { SubscriptionPlanItem } from "@/types";
import {
  PricingPlanCardData,
  PricingPlansGrid,
  toBengaliDigits,
} from "@/features/pricing/PricingPlansGrid";

interface PricingPageClientProps {
  plans: PricingPlanCardData[];
  faqs: Array<{ q: string; a: string }>;
}

export const PricingPageClient: React.FC<PricingPageClientProps> = ({ plans, faqs }) => {
  const { lang } = useLanguage();
  const [livePlans, setLivePlans] = useState<SubscriptionPlanItem[] | null>(null);
  const [liveDiscountPercent, setLiveDiscountPercent] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiClient
      .getSubscriptionPlans()
      .then((res) => {
        if (cancelled) return;
        if (Array.isArray(res?.plans)) {
          setLivePlans(res.plans);
        }
        setLiveDiscountPercent(
          Math.max(0, Math.min(90, Number(res?.active_sale_discount_percent ?? 0)))
        );
      })
      .catch(() => {
        // Retain static defaults gracefully if backend is unreachable
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const monthlyPlan = livePlans?.find((p) => p.plan_code === "MONTHLY_PRO");
  const annualPlan = livePlans?.find((p) => p.plan_code === "ANNUAL_PASS");
  const liveMonthlyBasePrice = monthlyPlan
    ? Number(monthlyPlan.base_price_inr)
    : siteConfig.pricing.monthly.price;
  const liveAnnualBasePrice = annualPlan
    ? Number(annualPlan.base_price_inr)
    : siteConfig.pricing.annual.price;

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
      {/* Page Hero Header */}
      <div className="text-center max-w-3xl mx-auto mb-12 sm:mb-16">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-indigo-50 text-brand-primary border border-indigo-200/60 mb-4 shadow-2xs">
          <Sparkles className="w-3.5 h-3.5 text-brand-highlight" />
          <span className={lang === "bn" ? "font-bengali" : ""}>
            {lang === "bn"
              ? "বাংলার পরীক্ষার্থীদের জন্য সহজ ও স্বচ্ছ প্ল্যান (INR ₹)"
              : "Transparent Pricing for Bengal Aspirants (INR ₹)"}
          </span>
        </div>

        <h1
          className={`text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight ${
            lang === "bn" ? "font-bengali" : ""
          }`}
        >
          {lang === "bn" ? (
            <>
              সরকারি চাকরির সেরা প্রস্তুতি{" "}
              <span className="text-brand-primary">আসল মক টেস্টে</span>
            </>
          ) : (
            <>
              Crack Your Govt Exam with{" "}
              <span className="text-brand-primary">Authentic Mock Tests</span>
            </>
          )}
        </h1>

        <p
          data-testid="pricing-hero-subtitle"
          className={`mt-4 text-sm sm:text-base text-slate-600 leading-relaxed ${
            lang === "bn" ? "font-bengali" : ""
          }`}
        >
          {lang === "bn"
            ? `${siteConfig.taglineBn}। ২৫টি ফ্রি মক টেস্ট দিয়ে শুরু করুন, অথবা মাত্র ₹${toBengaliDigits(
                liveMonthlyBasePrice
              )}/মাসে আনলিমিটেড মক টেস্ট দিন।`
            : `${siteConfig.tagline}. Start free with 25 mock tests, or unlock unlimited mocks from ₹${liveMonthlyBasePrice}/month (Annual Pass ₹${liveAnnualBasePrice}/year).`}
        </p>
      </div>

      {/* Pricing Cards Grid */}
      <PricingPlansGrid
        plans={plans}
        livePlans={livePlans}
        liveDiscountPercent={liveDiscountPercent}
      />

      {/* Razorpay Security Trust Bar */}
      <div className="p-6 rounded-2xl bg-indigo-900 text-white shadow-md mb-16 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
            <CreditCard className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <h3 className="font-bold text-base text-white">
              Safe &amp; Verified Payment via Razorpay (INR ₹)
            </h3>
            <p className="text-xs text-indigo-200 mt-0.5">
              All transactions are processed through 256-bit bank-grade encryption. Instant access guaranteed.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-indigo-100 bg-white/10 px-4 py-2 rounded-xl border border-white/15">
          <span>UPI</span>
          <span>&bull;</span>
          <span>Google Pay</span>
          <span>&bull;</span>
          <span>PhonePe</span>
          <span>&bull;</span>
          <span>Paytm</span>
          <span>&bull;</span>
          <span>RuPay / Cards</span>
          <span>&bull;</span>
          <span>NetBanking</span>
        </div>
      </div>

      {/* Frequently Asked Questions */}
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold text-slate-900">
            Frequently Asked Questions
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Everything you need to know about plans, free trial tests, and billing
          </p>
        </div>

        <div className="space-y-4">
          {faqs.map((faq, index) => (
            <div
              key={index}
              className="p-5 rounded-xl bg-white border border-slate-200 shadow-2xs"
            >
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-brand-primary shrink-0" />
                <span>{faq.q}</span>
              </h4>
              <p className="text-xs text-slate-600 mt-2 pl-6 leading-relaxed">
                {faq.a}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-8 text-center">
          <p className="text-xs text-slate-500">
            Need assistance or institutional batch pricing?{" "}
            <Link
              href={siteConfig.links.contact}
              className="text-brand-primary font-semibold hover:underline"
            >
              Contact our support team
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
};
