import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  CheckCircle2,
  Sparkles,
  Zap,
  ShieldCheck,
  CreditCard,
  ArrowRight,
  HelpCircle,
  Clock,
  Layers,
  Award,
} from "lucide-react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { LocalizedText } from "@/components/ui/LocalizedText";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: `Pricing & Subscription Plans | ${siteConfig.name}`,
  description:
    "Affordable, transparent subscription plans in INR (₹) for West Bengal competitive exam aspirants. Free starter pack with 25 tests, ₹50/month Monthly Pro, and ₹400/year Annual Pass.",
};

export default function PricingPage() {
  const plans = [
    {
      id: "free",
      name: siteConfig.pricing.free.name,
      subtitle: siteConfig.pricing.free.subtitle,
      subtitleBn: siteConfig.pricing.free.subtitleBn,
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
      name: siteConfig.pricing.monthly.name,
      subtitle: siteConfig.pricing.monthly.subtitle,
      subtitleBn: siteConfig.pricing.monthly.subtitleBn,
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
      notIncluded: [
        "Downloadable offline PDF question papers",
      ],
    },
    {
      id: "annual",
      name: siteConfig.pricing.annual.name,
      subtitle: siteConfig.pricing.annual.subtitle,
      subtitleBn: siteConfig.pricing.annual.subtitleBn,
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
      q: "What is the difference between Monthly Pro (₹50) and Annual Pass (₹400)?",
      a: "Monthly Pro is ₹50/month, giving you unlimited tests and detailed bilingual solutions billed monthly with cancel-anytime flexibility. Annual Pass is ₹400/year (effectively ₹33/month, saving you ₹200/year compared to 12 months of monthly billing) and adds downloadable PDF solution sets and priority test access.",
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

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
        {/* Page Hero Header */}
        <div className="text-center max-w-3xl mx-auto mb-12 sm:mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-indigo-50 text-brand-primary border border-indigo-200/60 mb-4 shadow-2xs">
            <Sparkles className="w-3.5 h-3.5 text-brand-highlight" />
            <span>Transparent Pricing for Bengal Aspirants (INR ₹)</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight">
            Crack Your Govt Exam with{" "}
            <span className="text-brand-primary">Authentic Mock Tests</span>
          </h1>
          <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed font-bengali">
            {siteConfig.taglineBn}। ২৫টি ফ্রি মক টেস্ট দিয়ে শুরু করুন, অথবা মাত্র ₹৫০/মাসে আনলিমিটেড মক টেস্ট দিন।
          </p>
        </div>

        {/* Pricing Cards Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch mb-16">
          {plans.map((plan) => {
            return (
              <div
                key={plan.id}
                className={`rounded-2xl p-6 sm:p-8 flex flex-col justify-between transition-all relative ${
                  plan.highlight
                    ? "bg-white border-2 border-brand-primary shadow-xl lg:-translate-y-2 ring-4 ring-indigo-50"
                    : "bg-white border border-slate-200 shadow-sm hover:shadow-md"
                }`}
              >
                {/* Badge if present */}
                {plan.badge && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                    <span
                      className={`px-3.5 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase shadow-sm ${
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
                  <div className="mb-4">
                    <h2 className="text-xl font-bold text-slate-900">
                      {plan.name}
                    </h2>
                    <p className="text-xs text-slate-500 font-bengali mt-0.5">
                      <LocalizedText en={plan.subtitle} bn={plan.subtitleBn} />
                    </p>
                  </div>

                  {/* Price */}
                  <div className="mb-4 pb-4 border-b border-slate-100">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-4xl sm:text-5xl font-black text-slate-900">
                        {plan.price}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">
                        / {plan.period}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400 font-medium block mt-0.5">
                      Currency: {plan.currency} &middot; Inclusive of all taxes
                    </span>

                    {/* Savings Callout Box for Annual */}
                    {plan.savingsCallout && (
                      <div className="mt-2.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-[11px] font-semibold text-emerald-800">
                        {plan.savingsCallout}
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 mb-6 leading-relaxed">
                    {plan.description}
                  </p>

                  {/* Feature List */}
                  <div className="space-y-3 mb-8">
                    <p className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Included in this plan:
                    </p>
                    <ul className="space-y-2.5">
                      {plan.features.map((feature, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 text-xs text-slate-700"
                        >
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>

                    {plan.notIncluded.length > 0 && (
                      <div className="pt-3 border-t border-slate-100">
                        <ul className="space-y-2">
                          {plan.notIncluded.map((item, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2 text-xs text-slate-400"
                            >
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
                  <Link
                    href={plan.ctaHref}
                    className={`w-full py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all ${
                      plan.highlight
                        ? "bg-brand-primary hover:bg-brand-primary-dark text-white shadow-md hover:shadow-lg"
                        : "bg-slate-900 hover:bg-slate-800 text-white shadow-sm"
                    }`}
                  >
                    <span>{plan.ctaText}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <p className="text-center text-[11px] text-slate-500 mt-2">
                    {plan.price === "₹0" ? "25 tests credited on registration" : "100% secure payment via Razorpay"}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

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
    </div>
  );
}
