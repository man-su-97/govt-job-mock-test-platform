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

  // Detect whether current route is a student route (inside the max-w-3xl tablet shell)
  const isStudent =
    pathname === "/dashboard" ||
    pathname?.startsWith("/dashboard") ||
    pathname === "/exams" ||
    pathname?.startsWith("/exams") ||
    pathname === "/live-tests" ||
    pathname?.startsWith("/live-tests") ||
    pathname === "/practice" ||
    pathname?.startsWith("/practice") ||
    pathname === "/profile" ||
    pathname?.startsWith("/profile") ||
    pathname === "/leaderboard" ||
    pathname?.startsWith("/leaderboard") ||
    (pathname?.includes("/exam/") && pathname?.includes("/result"));

  // On student routes, constrain to max-w-3xl mx-auto with side borders matching the dashboard shell.
  // On standalone public pages (pricing, privacy-policy, terms, etc.), span full bleed across the viewport.
  const outerFooterClasses = isStudent
    ? "w-full max-w-3xl mx-auto bg-slate-900 text-slate-300 border-x border-t border-slate-800 shadow-soft pb-28 transition-all"
    : "w-full bg-slate-900 text-slate-300 border-t border-slate-800 pb-12 transition-all";

  const innerContainerClasses = isStudent
    ? "w-full px-5 sm:px-8 pt-10 sm:pt-12"
    : "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 sm:pt-16";

  // Grid columns: 2x2 grid (grid-cols-1 sm:grid-cols-2) on student tablet shell; 4-column (lg:grid-cols-4) on public pages
  const gridClasses = isStudent
    ? "grid grid-cols-1 sm:grid-cols-2 gap-8 pb-10 border-b border-slate-800"
    : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10 pb-12 border-b border-slate-800";

  return (
    <footer className={outerFooterClasses}>
      <div className={innerContainerClasses}>
        {/* Responsive Grid: 2x2 on student tablet shell; 4-col on full-width public pages */}
        <div className={gridClasses}>
          {/* Column 1 — Brand & Mission */}
          <div className={isStudent ? "space-y-4" : "space-y-4 sm:col-span-2 lg:col-span-1"}>
            <Link
              href={siteConfig.links.dashboard}
              className="inline-flex items-center gap-3 group focus:outline-none focus:ring-2 focus:ring-brand-primary/40 rounded-lg"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-primary to-indigo-600 flex items-center justify-center text-white shadow-md group-hover:scale-105 transition-transform">
                <BookOpen className="w-5 h-5" />
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-white text-base leading-tight tracking-tight">
                  {siteConfig.name}
                </span>
                <span className="text-[11px] text-brand-primary-light font-bengali leading-none">
                  {siteConfig.nameBn}
                </span>
              </div>
            </Link>

            <p className="text-xs text-slate-400 leading-relaxed">
              Bilingual Bengali &amp; English mock tests and PYQ analytics for WBPSC aspirants.
            </p>

            <div className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/50 text-[11px] text-slate-400 leading-snug">
              <span className="font-semibold text-slate-300 block mb-1 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                Notice &amp; Disclaimer
              </span>
              {siteConfig.disclaimer}
            </div>
          </div>

          {/* Column 2 — Exam Series & Quick Links */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Quick Links
            </h3>
            <ul className="space-y-2.5 text-xs text-slate-400">
              <li>
                <Link
                  href={siteConfig.links.dashboard}
                  className="hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <ChevronRight className="w-3 h-3 text-slate-600 group-hover:text-brand-primary transition-colors" />
                  <span>Student Dashboard</span>
                </Link>
              </li>
              <li>
                <Link
                  href={siteConfig.links.exams}
                  className="hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <ChevronRight className="w-3 h-3 text-slate-600 group-hover:text-brand-primary transition-colors" />
                  <span>Mock Exam Catalog</span>
                </Link>
              </li>
              <li>
                <Link
                  href={siteConfig.links.pricing}
                  className="hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <ChevronRight className="w-3 h-3 text-slate-600 group-hover:text-brand-primary transition-colors" />
                  <span>Pricing &amp; Plans</span>
                </Link>
              </li>
              <li>
                <Link
                  href={siteConfig.links.leaderboard}
                  className="hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <ChevronRight className="w-3 h-3 text-slate-600 group-hover:text-brand-primary transition-colors" />
                  <span>All-Bengal Leaderboard</span>
                </Link>
              </li>
              <li className="pt-1">
                <span className="text-[11px] text-slate-500 font-medium uppercase tracking-wider block">
                  Exams Covered:
                </span>
                <span className="text-[11px] text-slate-400 block mt-0.5">
                  WBCS (Exe.) · WB Police SI &amp; Constable · WBPSC Clerkship &amp; Misc · Food SI
                </span>
              </li>
            </ul>
          </div>

          {/* Column 3 — Legal & Compliance */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Legal &amp; Compliance
            </h3>
            <ul className="space-y-2.5 text-xs text-slate-400">
              <li>
                <Link
                  href={siteConfig.links.privacyPolicy}
                  className="hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <ChevronRight className="w-3 h-3 text-slate-600 group-hover:text-brand-primary transition-colors" />
                  <span>Privacy Policy</span>
                </Link>
              </li>
              <li>
                <Link
                  href={siteConfig.links.terms}
                  className="hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <ChevronRight className="w-3 h-3 text-slate-600 group-hover:text-brand-primary transition-colors" />
                  <span>Terms &amp; Conditions</span>
                </Link>
              </li>
              <li>
                <Link
                  href={siteConfig.links.refundPolicy}
                  className="hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <ChevronRight className="w-3 h-3 text-slate-600 group-hover:text-brand-primary transition-colors" />
                  <span>Refund &amp; Cancellation Policy</span>
                </Link>
              </li>
              <li>
                <Link
                  href={siteConfig.links.contact}
                  className="hover:text-white transition-colors flex items-center gap-1.5 group"
                >
                  <ChevronRight className="w-3 h-3 text-slate-600 group-hover:text-brand-primary transition-colors" />
                  <span>Contact Us</span>
                </Link>
              </li>
              <li className="pt-1 text-[11px] text-slate-500">
                <span>Governing Law: West Bengal, India</span>
              </li>
            </ul>
          </div>

          {/* Column 4 — Support & Trust */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Support &amp; Trust
            </h3>
            <div className="space-y-3 text-xs text-slate-400">
              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <span className="block text-[11px] text-slate-500">Support Inquiries:</span>
                  <a
                    href={`mailto:${siteConfig.supportEmail}`}
                    className="text-slate-200 hover:text-brand-primary font-medium transition-colors"
                  >
                    {siteConfig.supportEmail}
                  </a>
                  <span className="block text-[10px] text-slate-500 mt-0.5">
                    SLA: {siteConfig.supportSLA}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <span className="block text-[11px] text-slate-500">Operating Location:</span>
                  <span className="text-slate-300 font-medium">
                    {siteConfig.operatingLocation}
                  </span>
                </div>
              </div>

              {/* Razorpay Trust Badge */}
              <div className="pt-2">
                <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700/60 flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div className="text-[11px] leading-tight">
                    <span className="text-slate-200 font-semibold block">
                      Secured by Razorpay · 256-bit SSL
                    </span>
                    <span className="text-slate-400 text-[10px] block mt-0.5">
                      UPI, Cards &amp; NetBanking Protected
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Bar: Copyright on left, quick legal links on right */}
        <div className="pt-6 sm:pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="text-center sm:text-left">
            <p>
              &copy; {new Date().getFullYear()} {siteConfig.name}. All rights reserved.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 text-xs text-slate-400">
            <Link
              href={siteConfig.links.privacyPolicy}
              className="hover:text-slate-200 transition-colors"
            >
              Privacy Policy
            </Link>
            <span>&middot;</span>
            <Link
              href={siteConfig.links.terms}
              className="hover:text-slate-200 transition-colors"
            >
              Terms of Service
            </Link>
            <span>&middot;</span>
            <Link
              href={siteConfig.links.refundPolicy}
              className="hover:text-slate-200 transition-colors"
            >
              Refund Policy
            </Link>
            <span>&middot;</span>
            <Link
              href={siteConfig.links.contact}
              className="hover:text-slate-200 transition-colors"
            >
              Contact Us
            </Link>
          </div>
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
