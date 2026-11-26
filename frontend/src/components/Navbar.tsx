"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Coins, LogIn, User as UserIcon } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useLanguage } from "@/context/LanguageContext";
import { LanguageToggle } from "@/components/ui/LanguageToggle";

function NavbarContent() {
  const pathname = usePathname();
  const { lang, t } = useLanguage();
  const [isAuth, setIsAuth] = useState(false);
  const [credits, setCredits] = useState<number | null>(null);
  const [userName, setUserName] = useState<string | null>(null);

  // Hide Navbar during active exam-taking screens (/exam/[id] or /exam/[id]/attempt),
  // while keeping it visible on /exam/[id]/result.
  const isActiveExamRoute =
    Boolean(pathname) &&
    pathname.includes("/exam/") &&
    !pathname.includes("/result");

  useEffect(() => {
    if (isActiveExamRoute || typeof window === "undefined") return;

    const token = localStorage.getItem("auth_token");
    if (!token) {
      setIsAuth(false);
      setCredits(null);
      setUserName(null);
      return;
    }

    setIsAuth(true);
    let cancelled = false;

    apiClient
      .getMe()
      .then((user) => {
        if (cancelled) return;
        if (typeof user.mock_credits === "number") {
          setCredits(user.mock_credits);
        }
        if (user.full_name) {
          setUserName(user.full_name.split(" ")[0]);
        }
      })
      .catch(() => {
        apiClient
          .getMyDashboardSummary()
          .then((summary) => {
            if (cancelled) return;
            if (typeof summary.mock_credits === "number") {
              setCredits(summary.mock_credits);
            }
          })
          .catch(() => {});
      });

    return () => {
      cancelled = true;
    };
  }, [pathname, isActiveExamRoute]);

  if (isActiveExamRoute) {
    return null;
  }

  const navLinks = [
    {
      label: t("nav.home"),
      href: "/",
      isActive: pathname === "/" || pathname === "/dashboard",
    },
    {
      label: t("nav.mocks"),
      href: "/exams",
      isActive: Boolean(pathname?.startsWith("/exams")),
    },
    {
      label: t("nav.liveTests"),
      href: "/live-tests",
      isActive: Boolean(pathname?.startsWith("/live-tests")),
      hasLiveDot: true,
    },
    {
      label: t("nav.profile"),
      href: "/profile",
      isActive: Boolean(pathname?.startsWith("/profile")),
    },
  ];

  return (
    <>
      {/* Desktop Top Navigation Bar */}
      <header className="hidden md:flex sticky top-0 z-40 w-full bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Left: Single-Language Brand Logo */}
          <Link
            href="/"
            className="flex items-center gap-2.5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40 rounded-lg p-1 shrink-0"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-primary to-indigo-600 flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform">
              <BookOpen className="w-5 h-5" />
            </div>
            <span
              className={`font-bold text-slate-900 text-base leading-tight tracking-tight ${
                lang === "bn" ? "font-bengali" : ""
              }`}
            >
              {t("brand.name")}
            </span>
          </Link>

          {/* Center: Primary Navigation Links */}
          <nav aria-label="Primary Navigation" className="flex items-center gap-1 lg:gap-2">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm transition-colors ${
                  link.isActive
                    ? "bg-indigo-50 text-brand-primary font-bold"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium"
                }`}
              >
                <span>{link.label}</span>
                {link.hasLiveDot && (
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
                )}
              </Link>
            ))}
          </nav>

          {/* Right: Language Toggle + Guest CTAs or Authenticated Shortcuts */}
          <div className="flex items-center gap-2.5 shrink-0">
            <LanguageToggle />

            {isAuth ? (
              <>
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200/80 text-amber-900 text-xs font-bold hover:bg-amber-100/80 transition-colors"
                >
                  <Coins className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>
                    {credits !== null
                      ? `${credits} ${t("nav.credits")}`
                      : t("nav.credits")}
                  </span>
                </Link>
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
                >
                  <UserIcon className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                  <span>{userName || t("nav.account")}</span>
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:text-brand-primary hover:bg-slate-100 transition-colors"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>{t("nav.signIn")}</span>
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs lg:text-sm font-bold text-white bg-brand-primary hover:bg-brand-primary-dark shadow-sm transition-colors whitespace-nowrap"
                >
                  <span>{t("nav.getFreeTests")}</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Slim Sticky Mobile Top Bar with Segmented EN | বাংলা Toggle */}
      <header className="md:hidden sticky top-0 z-40 w-full bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div className="w-full px-4 h-12 flex items-center justify-between gap-2">
          <Link
            href="/"
            className="flex items-center gap-2 focus:outline-none rounded-lg"
          >
            <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-brand-primary to-indigo-600 flex items-center justify-center text-white shadow-sm shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <span
              className={`font-bold text-slate-900 text-sm tracking-tight ${
                lang === "bn" ? "font-bengali" : ""
              }`}
            >
              {t("brand.name")}
            </span>
          </Link>

          <LanguageToggle />
        </div>
      </header>
    </>
  );
}

export const Navbar: React.FC = () => {
  return (
    <Suspense fallback={null}>
      <NavbarContent />
    </Suspense>
  );
};

export default Navbar;
