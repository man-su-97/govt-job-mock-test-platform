"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Mail,
  MapPin,
  Clock,
  Send,
  CheckCircle2,
  HelpCircle,
  ShieldCheck,
  ArrowLeft,
} from "lucide-react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { siteConfig } from "@/config/site";

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    examType: "WBCS (Executive)",
    subject: "",
    message: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    // Simulate support ticket submission
    setTimeout(() => {
      setIsSubmitting(false);
      setIsSubmitted(true);
    }, 800);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <PublicHeader />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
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

        {/* Hero Header */}
        <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-brand-primary border border-indigo-200/60 mb-3">
            <Mail className="w-3.5 h-3.5" />
            <span>Student Support &amp; Assistance</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Contact Our Team
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-slate-600 font-bengali leading-relaxed">
            {siteConfig.taglineBn}। পরীক্ষা সংক্রান্ত যেকোনো জিজ্ঞাসা বা সাবস্ক্রিপশন সংক্রান্ত প্রশ্নের জন্য আমাদের সাথে যোগাযোগ করুন।
          </p>
        </div>

        {/* 2-Column Contact Info & Form */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start mb-16">
          {/* Left Column: Official Contact & SLA Information (5 cols) */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 shadow-sm space-y-6">
              <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
                Official Support Channels
              </h2>

              {/* Email */}
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-brand-primary shrink-0">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Official Support Email
                  </h3>
                  <a
                    href={`mailto:${siteConfig.supportEmail}`}
                    className="text-sm font-semibold text-brand-primary hover:underline mt-0.5 block"
                  >
                    {siteConfig.supportEmail}
                  </a>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    For technical bugs, test doubts, and billing inquiries.
                  </p>
                </div>
              </div>

              {/* Location */}
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-brand-primary shrink-0">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Operating Office Address
                  </h3>
                  <p className="text-sm text-slate-800 font-medium mt-0.5 leading-snug">
                    {siteConfig.entityName}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                    {siteConfig.address.full}
                  </p>
                </div>
              </div>

              {/* Response SLA */}
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Response SLA &amp; Hours
                  </h3>
                  <p className="text-sm font-semibold text-slate-800 mt-0.5">
                    {siteConfig.supportSLA} Guarantee
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {siteConfig.supportHours}
                    <br />
                    (Closed on Sundays &amp; West Bengal Gazetted Holidays)
                  </p>
                </div>
              </div>
            </div>

            {/* Razorpay Trust Badge Card */}
            <div className="p-5 rounded-2xl bg-indigo-900 text-white shadow-sm flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <span className="font-bold block text-sm">Subscription &amp; Billing Inquiries</span>
                <span className="text-indigo-200 mt-0.5 block">
                  All transactions are handled securely by Razorpay. Please attach your Payment ID (e.g. <code>pay_...</code>) for rapid payment resolution.
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Inquiry Form (7 cols) */}
          <div className="lg:col-span-7">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900 mb-1">
                Send Us a Message
              </h2>
              <p className="text-xs text-slate-500 mb-6">
                Fill out the form below and our academic support team will get back to you.
              </p>

              {isSubmitted ? (
                <div className="py-10 text-center space-y-3">
                  <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Message Received!
                  </h3>
                  <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                    Thank you for reaching out. A ticket has been created and our team will respond to{" "}
                    <strong>{formData.email}</strong> within {siteConfig.supportSLA}.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSubmitted(false);
                      setFormData({
                        name: "",
                        email: "",
                        examType: "WBCS (Executive)",
                        subject: "",
                        message: "",
                      });
                    }}
                    className="mt-4 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                  >
                    Submit Another Inquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="name"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Your Full Name *
                      </label>
                      <input
                        id="name"
                        type="text"
                        required
                        value={formData.name}
                        onChange={(e) =>
                          setFormData({ ...formData, name: e.target.value })
                        }
                        placeholder="e.g. Sourav Banerjee"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/40 focus:border-brand-primary"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="email"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Email Address *
                      </label>
                      <input
                        id="email"
                        type="email"
                        required
                        value={formData.email}
                        onChange={(e) =>
                          setFormData({ ...formData, email: e.target.value })
                        }
                        placeholder="aspirant@gmail.com"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/40 focus:border-brand-primary"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="examType"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Target Examination
                      </label>
                      <select
                        id="examType"
                        value={formData.examType}
                        onChange={(e) =>
                          setFormData({ ...formData, examType: e.target.value })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-primary/40 focus:border-brand-primary bg-white"
                      >
                        <option value="WBCS (Executive)">WBCS (Executive) Prelims</option>
                        <option value="WB Police SI & Constable">WB Police SI &amp; Constable</option>
                        <option value="WBPSC Miscellaneous">WBPSC Miscellaneous</option>
                        <option value="WBPSC Clerkship">WBPSC Clerkship</option>
                        <option value="WB Food SI">WB Food SI</option>
                        <option value="Subscription & Billing">Subscription &amp; Billing Query</option>
                        <option value="Other">Other / General Feedback</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="subject"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Subject Line *
                      </label>
                      <input
                        id="subject"
                        type="text"
                        required
                        value={formData.subject}
                        onChange={(e) =>
                          setFormData({ ...formData, subject: e.target.value })
                        }
                        placeholder="e.g. Query regarding WBCS Pro Mock Series"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/40 focus:border-brand-primary"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="message"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Message Details *
                    </label>
                    <textarea
                      id="message"
                      rows={4}
                      required
                      value={formData.message}
                      onChange={(e) =>
                        setFormData({ ...formData, message: e.target.value })
                      }
                      placeholder="Please write your query in detail..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/40 focus:border-brand-primary resize-y"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3 px-4 rounded-xl text-xs font-bold text-white bg-brand-primary hover:bg-brand-primary-dark transition-all shadow-sm hover:shadow flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <span>Sending inquiry...</span>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Send Message</span>
                      </>
                    )}
                  </button>
                  <p className="text-center text-[11px] text-slate-500">
                    We respect your privacy. No spam guaranteed.
                  </p>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
