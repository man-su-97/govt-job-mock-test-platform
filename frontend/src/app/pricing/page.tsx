import React from "react";
import type { Metadata } from "next";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { PricingPlanCardData } from "@/features/pricing/PricingPlansGrid";
import { PricingPageClient } from "@/features/pricing/PricingPageClient";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: `Pricing & Subscription Plans | ${siteConfig.name}`,
  description:
    "Affordable, transparent subscription plans in INR (₹) for West Bengal competitive exam aspirants. Free starter pack with 25 tests, Monthly Pro, and Annual Pass.",
};

export default function PricingPage() {
  const plans: PricingPlanCardData[] = [
    {
      id: "free",
      planCode: "FREE_STARTER",
      name: siteConfig.pricing.free.name,
      subtitle: siteConfig.pricing.free.subtitle,
      subtitleBn: siteConfig.pricing.free.subtitleBn,
      basePrice: siteConfig.pricing.free.price,
      price: siteConfig.pricing.free.priceFormatted,
      currency: "INR (₹)",
      period: siteConfig.pricing.free.period,
      description:
        "Get started immediately with 25 full-length free mock tests upon creating your free account. No credit card required.",
      badge: "FREE ON SIGNUP",
      highlight: false,
      savingsCallout: null,
      ctaText: "Get 25 Free Tests",
      ctaHref: "/signup?redirect=/pricing",
      features: [
        "25 Free Mock Tests immediately credited on signup",
        "Bilingual (Bengali & English) exam interface & timer",
        "Instant scorecards & basic question solution review",
        "Covers WBCS, WB Police, Food SI & Clerkship",
        "Mobile-optimized TCS-iON standard exam simulator",
      ],
      notIncluded: [
        "Continuous unlimited mock test attempts",
        "In-depth step-by-step bilingual explanations",
        "Statewide All-Bengal Rank Percentile",
        "Downloadable offline PDF question papers",
      ],
    },
    {
      id: "monthly",
      planCode: "MONTHLY_PRO",
      name: siteConfig.pricing.monthly.name,
      subtitle: siteConfig.pricing.monthly.subtitle,
      subtitleBn: siteConfig.pricing.monthly.subtitleBn,
      basePrice: siteConfig.pricing.monthly.price,
      price: siteConfig.pricing.monthly.priceFormatted,
      currency: "INR (₹)",
      period: siteConfig.pricing.monthly.period,
      description:
        "Unlimited mock tests and in-depth bilingual solutions across all major West Bengal government recruitment exams.",
      badge: "MOST POPULAR",
      highlight: true,
      savingsCallout: null,
      ctaText: "Get Monthly Pro",
      ctaHref: "/login?redirect=/pricing",
      features: [
        "Unlimited Mock Tests across Clerkship, Misc, Food SI, WBCS & Police",
        "Detailed bilingual (বাংলা & English) step-by-step explanations",
        "5+ Years Solved PYQ Papers (2019–2024 with answers)",
        "Topic-wise Mathematics & Reasoning speed practice drills",
        "All-Bengal real-time percentile leaderboard & negative-marking analytics",
        "Weakness diagnostic heatmap by subject & chapter",
        "Cancel recurring monthly subscription anytime with 1-click",
      ],
      notIncluded: ["Downloadable offline PDF question papers"],
    },
    {
      id: "annual",
      planCode: "ANNUAL_PASS",
      name: siteConfig.pricing.annual.name,
      subtitle: siteConfig.pricing.annual.subtitle,
      subtitleBn: siteConfig.pricing.annual.subtitleBn,
      basePrice: siteConfig.pricing.annual.price,
      price: siteConfig.pricing.annual.priceFormatted,
      currency: "INR (₹)",
      period: siteConfig.pricing.annual.period,
      description:
        "The ultimate 12-month pass for dedicated aspirants targeting upcoming West Bengal recruitment exams. Maximum savings guaranteed.",
      badge: "BEST VALUE",
      highlight: false,
      savingsCallout: "Effective ₹33/month · Save ₹200/year compared to monthly billing",
      ctaText: "Join Annual Pass",
      ctaHref: "/login?redirect=/pricing",
      features: [
        "Everything in Monthly Pro for a full 12 months (365 days)",
        "Priority access to new full-length mock test series as exams are announced",
        "Downloadable PDF solution sets with complete Bengali explanations",
        "Unlimited mock retakes & dedicated mistake revision mode",
        "Deep performance analytics & accuracy trends across all subjects",
        "Priority 24-hour doubt support turnaround guarantee",
        "One-time transparent annual payment (no monthly billing worries)",
      ],
      notIncluded: [],
    },
  ];

  const faqs = [
    {
      q: "How do the 25 free mock tests work?",
      a: "Every new aspirant receives 25 free full-length mock test credits immediately upon creating an account. You can use these 25 tests across WBCS, WB Police, Clerkship, and Food SI without entering any payment details.",
    },
    {
      q: "What is the difference between Monthly Pro and Annual Pass?",
      a: "Monthly Pro gives you unlimited tests and detailed bilingual solutions billed monthly with cancel-anytime flexibility. Annual Pass covers a full 12 months (365 days) with maximum savings and adds downloadable PDF solution sets and priority test access.",
    },
    {
      q: "Which payment methods are accepted?",
      a: "All transactions are billed in Indian Rupees (INR ₹) via Razorpay. We accept UPI (Google Pay, PhonePe, Paytm, BHIM), RuPay/Visa/Mastercard Debit and Credit Cards, and Net Banking.",
    },
    {
      q: "Are the mock tests and explanations available in Bengali?",
      a: "Yes! All mock tests, question papers, and in-depth explanations are fully bilingual (English and Noto Sans Bengali font). You can toggle between languages anytime during the exam.",
    },
    {
      q: "Can I cancel my recurring subscription anytime?",
      a: "Yes. You can cancel your auto-renewal anytime with one click in your account profile settings before your next billing date. You will retain full access until your paid period ends.",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <PublicHeader />
      <PricingPageClient plans={plans} faqs={faqs} />
    </div>
  );
}
