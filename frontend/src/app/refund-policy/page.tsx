import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  RefreshCcw,
  Clock,
  Mail,
  ArrowLeft,
  FileText,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  CreditCard,
} from "lucide-react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: `Refund & Cancellation Policy | ${siteConfig.name}`,
  description: `Official digital subscription refund terms, auto-renewal cancellation, and 5–7 business days Razorpay payment reversal timelines for ${siteConfig.name}.`,
};

export default function RefundPolicyPage() {
  const lastUpdated = "November 2026";

  const tableOfContents = [
    { id: "section-1", title: "1. Digital Goods & Immediate Access Fulfillment" },
    { id: "section-2", title: "2. Subscription Auto-Renewal Cancellation Rules" },
    { id: "section-3", title: "3. Non-Refundable Scope for Consumed Test Access" },
    { id: "section-4", title: "4. Guaranteed 100% Refunds for Duplicate Debits" },
    { id: "section-5", title: "5. Razorpay Reversal Timeline (5–7 Business Days)" },
    { id: "section-6", title: "6. Step-by-Step Refund Claim Submission Guide" },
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
              <RefreshCcw className="w-3.5 h-3.5" />
              <span>Payment &amp; Cancellation Standard</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
              <Calendar className="w-3.5 h-3.5" />
              <span>Last Updated: {lastUpdated}</span>
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Refund &amp; Cancellation Policy
          </h1>

          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            Policy governing subscriptions and digital mock passes on <strong>{siteConfig.name}</strong> ({siteConfig.domain}). Processed via Razorpay under Indian banking guidelines.
          </p>

          {/* Plain-English 2-Sentence Summary Box */}
          <div className="p-4 sm:p-5 rounded-xl bg-indigo-50/80 border border-indigo-100 text-indigo-950 text-xs sm:text-sm leading-relaxed">
            <span className="font-bold block mb-1 text-brand-primary text-xs uppercase tracking-wider">
              Plain-English Summary:
            </span>
            Because our mock tests and question solutions are delivered immediately in digital format, active subscriptions cannot be partially refunded once test papers are accessed. However, you can cancel your subscription renewal at any time, and any duplicate charges or technical activation failures are 100% refunded to your source payment method within 5–7 business days via Razorpay.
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
              <span>Digital Goods &amp; Immediate Access Fulfillment</span>
            </h2>
            <p>
              Subscriptions, passes, and question banks offered on <strong>{siteConfig.name}</strong> (&ldquo;{siteConfig.domain}&rdquo;) are purely intangible, digital educational services.
            </p>
            <p>
              Upon successful payment authorization via our payment gateway partner, <strong>Razorpay</strong>, access to full-length WBCS, Police, Clerkship mocks, question explanations, and analytical rank percentiles is unlocked immediately on your account. Because consumption of digital content occurs in real-time, our cancellation and refund standards are outlined below.
            </p>
          </section>

          {/* Section 2 */}
          <section id="section-2" className="space-y-4 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                2
              </span>
              <span>Subscription Auto-Renewal Cancellation Rules</span>
            </h2>
            <p>
              Candidates maintain complete autonomy over their recurring subscriptions:
            </p>
            <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs sm:text-sm text-slate-700">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Cancel Anytime:</strong> You may cancel recurring auto-renewals (such as Monthly Pro at ₹50/month or Annual Pass at ₹400/year) at any moment before the next billing cycle directly from your account settings.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Access Maintained Until Expiration:</strong> When a subscription is cancelled, access to tests and scorecards remains fully functional until the end of the paid billing period.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>No Further Charges:</strong> Once cancelled, no subsequent recurring charges will be initiated against your bank account, card, or UPI.
                </span>
              </div>
            </div>
          </section>

          {/* Section 3 */}
          <section id="section-3" className="space-y-3 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                3
              </span>
              <span>Non-Refundable Scope for Consumed Test Access</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              In accordance with digital goods consumer norms across India:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-600">
              <li>
                <strong>No Pro-Rated Refunds:</strong> Once a subscriber logs into the Platform and starts, attempts, or submits a premium mock test, or views solution keys during an active billing cycle, the service is deemed consumed and is non-refundable.
              </li>
              <li>
                <strong>Non-Transferability:</strong> Subscriptions cannot be paused, converted into cash credits, or transferred to another aspirant&apos;s account.
              </li>
            </ul>
          </section>

          {/* Section 4: 100% Guaranteed Refund Callout Box */}
          <section id="section-4" className="space-y-4 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                4
              </span>
              <span>Guaranteed 100% Refunds for Duplicate Debits</span>
            </h2>
            <div className="p-5 rounded-xl bg-emerald-50/80 border border-emerald-200 space-y-2">
              <div className="flex items-center gap-2 text-emerald-900 font-bold text-xs uppercase tracking-wider">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Full Refund Guarantee Scenarios</span>
              </div>
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-emerald-950">
                <li>
                  <strong>Duplicate Deductions:</strong> If a student is debited more than once for a single subscription order due to gateway latency or double UPI requests, the duplicate payment will be refunded in full.
                </li>
                <li>
                  <strong>Activation Failures:</strong> If money is debited from your bank account or UPI but our platform fails to provision your subscription within 2 hours, and our support team cannot activate your access manually, you are entitled to an immediate 100% refund.
                </li>
              </ul>
            </div>
          </section>

          {/* Section 5: Razorpay 5-7 Days Timeline Callout Box */}
          <section id="section-5" className="space-y-4 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-indigo-50 text-brand-primary text-xs flex items-center justify-center font-bold shrink-0">
                5
              </span>
              <span>Razorpay Reversal Timeline ({siteConfig.refundTimeline})</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              When an eligible refund is initiated by our billing team, the reversal is executed directly via <strong>Razorpay</strong> to the original payment instrument used during checkout.
            </p>

            <div className="p-5 rounded-xl bg-slate-100 border border-slate-200 space-y-3">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-xs uppercase tracking-wider">
                <Clock className="w-4 h-4 text-brand-primary shrink-0" />
                <span>Reversal Stages &amp; Settlement Schedule</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-700">
                <div className="p-3 bg-white rounded-lg border border-slate-200">
                  <span className="font-bold text-slate-900 block mb-0.5">Step 1: Review</span>
                  <span className="text-slate-500">Ticket audited and verified within 24–48 hours.</span>
                </div>
                <div className="p-3 bg-white rounded-lg border border-slate-200">
                  <span className="font-bold text-slate-900 block mb-0.5">Step 2: Gateway</span>
                  <span className="text-slate-500">Razorpay initiates automated refund reference (RRN).</span>
                </div>
                <div className="p-3 bg-white rounded-lg border border-slate-200">
                  <span className="font-bold text-slate-900 block mb-0.5">Step 3: Bank Credit</span>
                  <span className="text-slate-500 font-semibold text-emerald-700">Credited to source within 5–7 business days.</span>
                </div>
              </div>
            </div>
          </section>

          {/* Section 6 */}
          <section id="section-6" className="space-y-4 pt-6 border-t border-slate-200 scroll-mt-20">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Mail className="w-5 h-5 text-brand-primary" />
              <span>Step-by-Step Refund Claim Submission Guide</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              To request assistance or report a billing discrepancy, email our dedicated support desk with the following details:
            </p>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-800 space-y-1.5">
              <p>&bull; <strong>Registered Account Email:</strong> (Email used during login/signup)</p>
              <p>&bull; <strong>Razorpay Payment ID:</strong> (Begins with <code>pay_...</code>, found in your SMS/Email receipt)</p>
              <p>&bull; <strong>Transaction Date &amp; Amount:</strong> (e.g. ₹50 or ₹400 on Nov 21, 2026)</p>
              <p>&bull; <strong>Reason for Claim:</strong> (e.g. Duplicate debit or activation timeout)</p>
            </div>

            <div className="pt-2">
              <p className="text-xs sm:text-sm text-slate-700">
                Send your email to:{" "}
                <a
                  href={`mailto:${siteConfig.supportEmail}?subject=Refund%20Claim`}
                  className="text-brand-primary font-bold hover:underline"
                >
                  {siteConfig.supportEmail}
                </a>
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Guaranteed initial resolution response within {siteConfig.supportSLA}.
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
