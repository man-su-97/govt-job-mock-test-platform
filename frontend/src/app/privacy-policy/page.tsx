import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ShieldCheck,
  Lock,
  Mail,
  ArrowLeft,
  FileText,
  AlertCircle,
  CheckCircle2,
  Calendar,
  Building,
} from "lucide-react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: `Privacy Policy | ${siteConfig.name}`,
  description: `Official Privacy Policy for ${siteConfig.name}. Explains student data collection, Razorpay PCI-DSS payment compliance, and personal data rights under Indian law.`,
};

export default function PrivacyPolicyPage() {
  const lastUpdated = "November 2026";

  const tableOfContents = [
    { id: "section-1", title: "1. Scope & Platform Mission" },
    { id: "section-2", title: "2. Categories of Information Collected" },
    { id: "section-3", title: "3. Razorpay Payment Gateway & Zero Card Storage" },
    { id: "section-4", title: "4. Educational Use & Rank Calculation" },
    { id: "section-5", title: "5. Strict Zero Data Selling Commitment" },
    { id: "section-6", title: "6. Data Retention & Deletion Rights" },
    { id: "section-7", title: "7. Cookies & Local Session Persistence" },
    { id: "section-8", title: "8. Grievance Officer & Statutory Contact" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <PublicHeader />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        {/* Breadcrumb Navigation */}
        <div className="mb-6">
          <Link
            href={siteConfig.links.dashboard}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-brand-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard</span>
          </Link>
        </div>

        {/* Top Header Block */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 shadow-sm mb-8 space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Razorpay Verified Compliance</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
              <Calendar className="w-3.5 h-3.5" />
              <span>Last Updated: {lastUpdated}</span>
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Privacy Policy
          </h1>

          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            Legal entity: <strong>{siteConfig.entityName}</strong> ({siteConfig.domain}) &middot; Operating location: {siteConfig.operatingLocation}. Governed by the Information Technology Act, 2000 and Digital Personal Data Protection Act, 2023 of India.
          </p>

          {/* Plain-English 2-Sentence Summary Box */}
          <div className="p-4 sm:p-5 rounded-xl bg-indigo-50/80 border border-indigo-100 text-indigo-950 text-xs sm:text-sm leading-relaxed">
            <span className="font-bold block mb-1 text-brand-primary text-xs uppercase tracking-wider">
              Plain-English Summary:
            </span>
            {siteConfig.name} collects basic student profile details and exam attempt metrics strictly to deliver authentic mock exams, generate your All-Bengal percentile ranking, and manage your subscription. All payments are processed securely through Razorpay PCI-DSS Level 1 systems, and we never sell, rent, or trade your personal information to any third party.
          </div>
        </div>

        {/* Table of Contents Jump Links */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm mb-8">
          <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3 flex items-center gap-2">
            <FileText className="w-4 h-4 text-brand-primary" />
            <span>Table of Contents (Jump to Section)</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {tableOfContents.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="text-slate-600 hover:text-brand-primary hover:underline transition-colors py-1 flex items-center gap-1.5"
              >
                <span className="text-slate-400">&bull;</span>
                <span>{item.title}</span>
              </a>
            ))}
          </div>
        </div>

        {/* Document Body Sections */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 shadow-sm space-y-10 text-slate-700 text-sm leading-relaxed">
          {/* Section 1 */}
          <section id="section-1" className="space-y-3 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                1
              </span>
              <span>Scope &amp; Platform Mission</span>
            </h2>
            <p>
              This Privacy Policy explains how <strong>{siteConfig.entityName}</strong> (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;the Platform&rdquo;), operating via <strong>{siteConfig.domain}</strong> from {siteConfig.operatingLocation}, handles, collects, stores, and protects student information.
            </p>
            <p>
              Our mission is to provide rigorous, TCS-iON-aligned bilingual (Bengali and English) mock examination series and performance diagnostics for competitive exam aspirants preparing for WBCS (Exe.), West Bengal Police SI and Constable, WBPSC Miscellaneous, Clerkship, and Food SI. By registering an account or taking tests on {siteConfig.domain}, you acknowledge and agree to the practices outlined in this policy.
            </p>
          </section>

          {/* Section 2 */}
          <section id="section-2" className="space-y-3 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                2
              </span>
              <span>Categories of Information Collected</span>
            </h2>
            <p>
              We collect only the minimum personal data strictly necessary to administer examinations and deliver analytics:
            </p>
            <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm text-slate-600">
              <li>
                <strong>Identity &amp; Account Data:</strong> Full name, verified email address, cryptographically salted and hashed passwords (via bcrypt; never stored in plaintext), and preferred study language (English or Bengali).
              </li>
              <li>
                <strong>Exam Performance &amp; Evaluation Data:</strong> Questions answered, option selections, question review flags, time elapsed per question, subject-wise accuracy metrics, and total test scores.
              </li>
              <li>
                <strong>Security &amp; Device Metadata:</strong> IP address, browser user-agent string, device operating system, and request timestamps to prevent automated scraping, bot manipulation, and concurrent account sharing.
              </li>
            </ul>
          </section>

          {/* Section 3: Razorpay Callout Box */}
          <section id="section-3" className="space-y-4 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                3
              </span>
              <span>Razorpay Payment Gateway &amp; Zero Card Storage</span>
            </h2>
            <p>
              All financial transactions, mock subscription fees, and plan upgrades are securely routed and processed through our verified gateway partner: <strong>Razorpay Software Private Limited (&ldquo;Razorpay&rdquo;)</strong>.
            </p>

            <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs uppercase tracking-wider">
                <Lock className="w-4 h-4 text-emerald-600" />
                <span>PCI-DSS Level 1 Industry Compliance</span>
              </div>
              <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-700">
                <li>
                  <strong>Zero Storage of Sensitive Card Credentials:</strong> {siteConfig.name} does <strong>NOT</strong> collect, view, or retain your 16-digit debit/credit card numbers, CVV security codes, UPI PINs, or net banking passwords.
                </li>
                <li>
                  <strong>End-to-End Encryption:</strong> Card and banking credentials are transmitted over 256-bit bank-grade SSL encryption directly to Razorpay&apos;s banking infrastructure.
                </li>
                <li>
                  <strong>Transaction Identifiers:</strong> We receive only non-sensitive gateway tokens (Razorpay Payment ID, Order ID, timestamp, and subscription status) to instantly activate your test access.
                </li>
              </ul>
            </div>
          </section>

          {/* Section 4 */}
          <section id="section-4" className="space-y-3 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                4
              </span>
              <span>Educational Use &amp; Rank Calculation</span>
            </h2>
            <p>Your academic activity is utilized exclusively for educational purposes:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-600">
              <li>Provisioning timer-synchronized mock tests and computing negative-marking scores.</li>
              <li>Calculating statewide percentile ranks and All-Bengal candidate comparisons.</li>
              <li>Generating personalized weak-topic heatmaps (e.g. Mathematics, Indian History, Bengali grammar).</li>
              <li>Transmitting transactional purchase receipts, password recovery links, and major exam notifications.</li>
            </ul>
          </section>

          {/* Section 5: Zero Data Selling Callout Box */}
          <section id="section-5" className="space-y-4 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                5
              </span>
              <span>Strict Zero Data Selling Commitment</span>
            </h2>
            <div className="p-5 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-xs uppercase tracking-wider">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Our Unconditional Student Guarantee</span>
              </div>
              <p className="text-xs sm:text-sm text-amber-950 leading-relaxed font-medium">
                We have a strict, zero-compromise policy regarding student privacy: <strong>We do NOT sell, rent, monetize, broker, or trade student names, email addresses, phone numbers, or test performances to any third-party marketing agency, call center, or advertiser.</strong> Your test scores belong strictly to you.
              </p>
            </div>
          </section>

          {/* Section 6 */}
          <section id="section-6" className="space-y-3 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                6
              </span>
              <span>Data Retention &amp; Deletion Rights</span>
            </h2>
            <p>
              In compliance with Indian Digital Personal Data Protection (DPDP) principles, students maintain full ownership of their data.
            </p>
            <p>
              If you wish to permanently delete your account, test history, and associated personal records, please email our support team at{" "}
              <a
                href={`mailto:${siteConfig.supportEmail}?subject=Data%20Deletion%20Request`}
                className="text-brand-primary font-semibold underline"
              >
                {siteConfig.supportEmail}
              </a>{" "}
              using your registered email address. All verified deletion requests are completely expunged from our active production database within <strong>7 business days</strong>.
            </p>
          </section>

          {/* Section 7 */}
          <section id="section-7" className="space-y-3 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                7
              </span>
              <span>Cookies &amp; Local Session Persistence</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              The Platform uses browser local storage and essential session tokens strictly to keep you authenticated, remember your question palette navigation state during an active test, and maintain your Bengali/English language preference. We do not use third-party invasive cross-site tracking cookies.
            </p>
          </section>

          {/* Section 8: Statutory Grievance Officer */}
          <section id="section-8" className="space-y-4 pt-6 border-t border-slate-200 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Mail className="w-5 h-5 text-brand-primary" />
              <span>Grievance Officer &amp; Statutory Contact</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              In accordance with Rule 3(2) of the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021, the contact details of our Grievance Officer are published below:
            </p>

            <div className="p-5 rounded-xl bg-slate-100 border border-slate-200 text-xs sm:text-sm text-slate-800 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="text-xs text-slate-500 block">Designation:</span>
                  <span className="font-semibold">Grievance &amp; Compliance Officer</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Entity:</span>
                  <span className="font-semibold">{siteConfig.entityName}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Operating Address:</span>
                  <span className="font-medium">{siteConfig.address.full}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Support &amp; Grievance Email:</span>
                  <a
                    href={`mailto:${siteConfig.grievanceEmail}`}
                    className="font-bold text-brand-primary hover:underline"
                  >
                    {siteConfig.grievanceEmail}
                  </a>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-200 text-xs text-slate-600">
                Guaranteed Acknowledgment &amp; Response SLA: <strong>{siteConfig.supportSLA}</strong>.
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
