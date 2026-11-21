import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Scale,
  ShieldAlert,
  ArrowLeft,
  FileText,
  Calendar,
  Building,
  AlertTriangle,
  Gavel,
  CheckCircle2,
} from "lucide-react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: `Terms & Conditions | ${siteConfig.name}`,
  description: `Official Terms and Conditions governing user accounts, mock exam subscriptions, intellectual property, and West Bengal jurisdiction for ${siteConfig.name}.`,
};

export default function TermsAndConditionsPage() {
  const lastUpdated = "November 2026";

  const tableOfContents = [
    { id: "section-1", title: "1. Acceptance of Terms & Educational Mission" },
    { id: "section-2", title: "2. Single-User Personal License & Account Rules" },
    { id: "section-3", title: "3. Proprietary Intellectual Property Rights" },
    { id: "section-4", title: "4. Subscriptions, Pricing & Razorpay Billing" },
    { id: "section-5", title: "5. Independent Educational Portal Disclaimer" },
    { id: "section-6", title: "6. Acceptable Use & Anti-Scraping Provisions" },
    { id: "section-7", title: "7. Limitation of Liability & Exam Results" },
    { id: "section-8", title: "8. Governing Law & West Bengal Legal Jurisdiction" },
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
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-brand-primary border border-indigo-200/60">
              <Scale className="w-3.5 h-3.5" />
              <span>User Agreement &amp; Compliance</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
              <Calendar className="w-3.5 h-3.5" />
              <span>Last Updated: {lastUpdated}</span>
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Terms &amp; Conditions
          </h1>

          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            Legal agreement between <strong>{siteConfig.entityName}</strong> ({siteConfig.domain}) and candidate subscribers. Subject to Indian legal jurisdiction in {siteConfig.jurisdiction}.
          </p>

          {/* Plain-English 2-Sentence Summary Box */}
          <div className="p-4 sm:p-5 rounded-xl bg-indigo-50/80 border border-indigo-100 text-indigo-950 text-xs sm:text-sm leading-relaxed">
            <span className="font-bold block mb-1 text-brand-primary text-xs uppercase tracking-wider">
              Plain-English Summary:
            </span>
            When you create an account on {siteConfig.name}, you are granted a non-transferable single-user license to access our mock test series for personal study. Account sharing, commercial resale, and question scraping are strictly prohibited, and our educational service is legally governed under the exclusive jurisdiction of courts in Kolkata, West Bengal.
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
              <span>Acceptance of Terms &amp; Educational Mission</span>
            </h2>
            <p>
              By accessing, browsing, creating an account on, or purchasing digital passes from <strong>{siteConfig.name}</strong> (&ldquo;the Platform&rdquo;, accessible via <strong>{siteConfig.domain}</strong>), you confirm that you have read, understood, and agreed to be legally bound by these Terms and Conditions and our Privacy Policy.
            </p>
            <p className="text-xs text-slate-500">
              If you do not agree to these terms in their entirety, you must discontinue your use of the Platform immediately.
            </p>
          </section>

          {/* Section 2 */}
          <section id="section-2" className="space-y-3 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                2
              </span>
              <span>Single-User Personal License &amp; Account Rules</span>
            </h2>
            <p>
              Each registered account and subscription tier provides a limited, non-exclusive, revocable, and non-transferable license intended exclusively for an individual candidate&apos;s personal exam preparation:
            </p>
            <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm text-slate-600">
              <li>
                <strong>Single Individual Access:</strong> Credentials cannot be shared, leased, or pooled among multiple aspirants, hostels, or coaching classes.
              </li>
              <li>
                <strong>Session Monitoring:</strong> The Platform employs automated rate-limiting and concurrent login detection. In the event of simultaneous sessions from geographically conflicting locations, the active session will be terminated.
              </li>
              <li>
                <strong>Account Responsibility:</strong> You are solely responsible for all activities, submissions, and test interactions conducted under your account credentials.
              </li>
            </ul>
          </section>

          {/* Section 3 */}
          <section id="section-3" className="space-y-3 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                3
              </span>
              <span>Proprietary Intellectual Property Rights</span>
            </h2>
            <p>
              All materials available on {siteConfig.domain}—including mock test questions, answer options, comprehensive mathematical derivations, bilingual Bengali/English translations, software UI designs, and statewide ranking algorithms—are the proprietary intellectual property of {siteConfig.entityName}.
            </p>
            <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 leading-relaxed space-y-1">
              <p className="font-semibold text-slate-900">Commercial Infringement Notice:</p>
              <p>&bull; Extracting, copying, or scraping question banks via automated scripts is strictly prohibited.</p>
              <p>&bull; Sharing or redistributing mock tests on Telegram groups, WhatsApp channels, or cloud drives constitutes copyright infringement.</p>
              <p>&bull; Commercial use in third-party offline coaching centers without written licensing constitutes a direct legal violation.</p>
            </div>
          </section>

          {/* Section 4 */}
          <section id="section-4" className="space-y-4 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                4
              </span>
              <span>Subscriptions, Pricing &amp; Razorpay Billing</span>
            </h2>
            <p>
              All subscription rates are clearly quoted in Indian National Rupees (INR &ldquo;₹&rdquo;) and are inclusive of applicable taxes.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-600">
              <li>
                <strong>Authorized Gateway:</strong> Payments are processed securely via <strong>Razorpay</strong> via UPI, credit/debit cards, and net banking.
              </li>
              <li>
                <strong>Instant Provisioning:</strong> Digital subscription benefits (unlimited mock attempts, PYQ solutions, and analytics) are activated immediately upon payment authorization.
              </li>
              <li>
                <strong>Cancellation Rules:</strong> Subscriptions may be cancelled anytime prior to renewal via account settings, as specified in our Refund &amp; Cancellation Policy.
              </li>
            </ul>
          </section>

          {/* Section 5: Disclaimer Callout Box */}
          <section id="section-5" className="space-y-4 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                5
              </span>
              <span>Independent Educational Portal Disclaimer</span>
            </h2>
            <div className="p-5 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-xs uppercase tracking-wider">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Statutory Non-Affiliation Declaration</span>
              </div>
              <p className="text-xs sm:text-sm text-amber-950 leading-relaxed font-medium">
                {siteConfig.disclaimer}
              </p>
              <p className="text-xs text-amber-900 leading-relaxed">
                Mock examination series, practice questions, and answer keys are curated independently by domain subject matter specialists for educational simulation and self-evaluation only. Performance in these mock tests does not guarantee selection or employment in official government recruitment exams.
              </p>
            </div>
          </section>

          {/* Section 6 */}
          <section id="section-6" className="space-y-3 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                6
              </span>
              <span>Acceptable Use &amp; Anti-Scraping Provisions</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Users agree to access the Platform solely through standard web browsers. Any attempt to decompile backend APIs, inject automated scripts to manipulate test timers, spoof responses, or harvest question banks will result in immediate permanent account termination without refund and may trigger civil copyright claims.
            </p>
          </section>

          {/* Section 7 */}
          <section id="section-7" className="space-y-3 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                7
              </span>
              <span>Limitation of Liability &amp; Exam Results</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              While we strive to ensure accurate questions and explanations aligned with the latest syllabus, {siteConfig.name} makes no express or implied warranty regarding recruitment selection. To the maximum extent permitted under applicable law, we disclaim liability for any indirect, incidental, or consequential damages resulting from local network interruptions or device failures during a mock attempt.
            </p>
          </section>

          {/* Section 8: Legal Jurisdiction Callout Box */}
          <section id="section-8" className="space-y-4 pt-6 border-t border-slate-200 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Gavel className="w-5 h-5 text-brand-primary" />
              <span>Governing Law &amp; West Bengal Legal Jurisdiction</span>
            </h2>
            <div className="p-5 rounded-xl bg-slate-100 border border-slate-200 space-y-2">
              <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                These Terms and Conditions shall be governed by, interpreted, and construed in accordance with the substantive laws of the <strong>Republic of India</strong>.
              </p>
              <p className="text-xs sm:text-sm text-slate-800 leading-relaxed font-semibold">
                Any legal claim, dispute, or proceeding arising out of or related to our platform, subscriptions, or policies shall be subject to the <strong>exclusive jurisdiction of the competent civil courts situated in Kolkata, West Bengal, India</strong>.
              </p>
              <div className="pt-2 text-xs text-slate-500">
                For legal correspondence, email:{" "}
                <a
                  href={`mailto:${siteConfig.supportEmail}?subject=Legal%20Notice`}
                  className="text-brand-primary font-bold hover:underline"
                >
                  {siteConfig.supportEmail}
                </a>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
