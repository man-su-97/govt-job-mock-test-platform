"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Mail,
  MapPin,
  Lock,
  ChevronRight,
  ShieldAlert,
} from "lucide-react";
import { siteConfig } from "@/config/site";

function FooterContent() {
  const pathname = usePathname();

  // Hide footer completely during active exam test-taking simulation
  // (e.g. /exam/[id], but allow it on the /exam/[id]/result screen)
  if (pathname && pathname.includes("/exam/") && !pathname.includes("/result")) {
    return null;
  }

  return (
    <footer className="w-full max-w-full overflow-x-hidden bg-slate-900 text-slate-200 border-t border-slate-800 pb-28 md:pb-10 transition-all select-none">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12">
        {/* Responsive Grid: 1 col on mobile, 2 cols on tablet, 4 cols on desktop */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-8 lg:gap-10 pb-6 sm:pb-10 border-b border-slate-800">
          {/* Column 1 — Brand & Mission */}
          <div className="min-w-0 space-y-2.5 sm:space-y-4 sm:col-span-2 lg:col-span-1">
            <Link
              href={siteConfig.links.dashboard}
              className="inline-flex items-center gap-3 group focus:outline-none focus:ring-2 focus:ring-brand-primary/40 rounded-lg"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-primary to-indigo-600 flex items-center justify-center text-white shadow-md group-hover:scale-105 transition-transform shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-bold text-white text-base leading-tight tracking-tight">
                  {siteConfig.name}
                </span>
                <span className="text-[11px] text-indigo-200 font-bengali leading-none">
                  {siteConfig.nameBn}
                </span>
              </div>
            </Link>

            <p className="text-xs text-slate-200 leading-relaxed">
              Bilingual Bengali &amp; English mock tests and PYQ analytics for WBPSC, WB Police, and WBCS aspirants.
            </p>

            <div className="p-3 rounded-xl bg-slate-800/90 border border-slate-700/80 text-[11px] text-slate-200 leading-relaxed">
              <span className="font-semibold text-white mb-1 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Notice &amp; Disclaimer</span>
              </span>
              <span className="text-slate-200">{siteConfig.disclaimer}</span>
            </div>
          </div>

          {/* Column 2 — Quick Links & Series */}
          <div className="min-w-0 space-y-2.5 sm:space-y-4">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Quick Links
            </h3>
            <ul className="space-y-2 sm:space-y-2.5 text-xs text-slate-200">
              <li>
                <Link
                  href={siteConfig.links.dashboard}
                  className="hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <ChevronRight className="w-3 h-3 text-slate-400 group-hover:text-indigo-300 transition-colors shrink-0" />
                  <span>Student Dashboard</span>
                </Link>
              </li>
              <li>
                <Link
                  href={siteConfig.links.exams}
                  className="hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <ChevronRight className="w-3 h-3 text-slate-400 group-hover:text-indigo-300 transition-colors shrink-0" />
                  <span>Mock Exam Catalog</span>
                </Link>
              </li>
              <li>
                <Link
                  href={siteConfig.links.pricing}
                  className="hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <ChevronRight className="w-3 h-3 text-slate-400 group-hover:text-indigo-300 transition-colors shrink-0" />
                  <span>Pricing &amp; Plans</span>
                </Link>
              </li>
              <li>
                <Link
                  href={siteConfig.links.leaderboard}
                  className="hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <ChevronRight className="w-3 h-3 text-slate-400 group-hover:text-indigo-300 transition-colors shrink-0" />
                  <span>All-Bengal Leaderboard</span>
                </Link>
              </li>
              <li className="pt-1">
                <span className="text-[11px] text-slate-300 font-semibold uppercase tracking-wider block">
                  Exams Covered:
                </span>
                <span className="text-[11px] text-slate-200 block mt-0.5 leading-relaxed">
                  WBCS (Exe.) · WB Police SI &amp; Constable · WBPSC Clerkship &amp; Misc · Food SI
                </span>
              </li>
            </ul>
          </div>

          {/* Column 3 — Legal & Compliance */}
          <div className="min-w-0 space-y-2.5 sm:space-y-4">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Legal &amp; Compliance
            </h3>
            <ul className="space-y-2 sm:space-y-2.5 text-xs text-slate-200">
              <li>
                <Link
                  href={siteConfig.links.privacyPolicy}
                  className="hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <ChevronRight className="w-3 h-3 text-slate-400 group-hover:text-indigo-300 transition-colors shrink-0" />
                  <span>Privacy Policy</span>
                </Link>
              </li>
              <li>
                <Link
                  href={siteConfig.links.terms}
                  className="hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <ChevronRight className="w-3 h-3 text-slate-400 group-hover:text-indigo-300 transition-colors shrink-0" />
                  <span>Terms &amp; Conditions</span>
                </Link>
              </li>
              <li>
                <Link
                  href={siteConfig.links.refundPolicy}
                  className="hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <ChevronRight className="w-3 h-3 text-slate-400 group-hover:text-indigo-300 transition-colors shrink-0" />
                  <span>Refund &amp; Cancellation Policy</span>
                </Link>
              </li>
              <li>
                <Link
                  href={siteConfig.links.contact}
                  className="hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <ChevronRight className="w-3 h-3 text-slate-400 group-hover:text-indigo-300 transition-colors shrink-0" />
                  <span>Contact Us</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4 — Support & Trust */}
          <div className="min-w-0 space-y-2.5 sm:space-y-4">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Support &amp; Trust
            </h3>
            <div className="space-y-2.5 sm:space-y-3 text-xs text-slate-200">
              <div className="flex items-start gap-2.5 min-w-0">
                <Mail className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="block text-[11px] text-slate-300 font-medium">Support Inquiries:</span>
                  <a
                    href={`mailto:${siteConfig.supportEmail}`}
                    className="text-white hover:text-indigo-300 font-semibold transition-colors break-all"
                  >
                    {siteConfig.supportEmail}
                  </a>
                  <span className="block text-[11px] text-slate-200 font-medium mt-0.5">
                    SLA: {siteConfig.supportSLA}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5 min-w-0">
                <MapPin className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="block text-[11px] text-slate-300 font-medium">Operating Location:</span>
                  <span className="text-slate-100 font-medium">
                    {siteConfig.operatingLocation}
                  </span>
                </div>
              </div>

              {/* Razorpay Trust Badge */}
              <div className="pt-0.5">
                <div className="p-3 rounded-xl bg-slate-800/90 border border-slate-700/80 flex items-center gap-2.5 shadow-sm">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-300 shrink-0">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div className="text-[11px] leading-tight min-w-0">
                    <span className="text-white font-semibold block">
                      Secured by Razorpay · 256-bit SSL
                    </span>
                    <span className="text-slate-200 text-[10px] block mt-0.5">
                      UPI, Cards &amp; NetBanking Protected
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Bar: Copyright on left, Governing Law on right (policy links live in Legal & Compliance) */}
        <div className="pt-5 sm:pt-7 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-4 text-xs text-slate-200">
          <p className="text-center sm:text-left text-slate-200">
            &copy; {new Date().getFullYear()} {siteConfig.name}. All rights reserved.
          </p>

          <p className="text-center sm:text-right text-slate-200 font-medium">
            Governing Law: West Bengal, India
          </p>
        </div>
      </div>
    </footer>
  );
}

export const Footer: React.FC = () => {
  return (
    <Suspense fallback={null}>
      <FooterContent />
    </Suspense>
  );
};

export default Footer;
