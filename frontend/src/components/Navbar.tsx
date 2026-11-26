"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Coins, LogIn, User as UserIcon } from "lucide-react";
import { siteConfig } from "@/config/site";
import { apiClient } from "@/lib/api-client";

function NavbarContent() {
  const pathname = usePathname();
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
        // Fallback to dashboard summary if /auth/me fails or omits mock_credits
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
      label: "Home",
      href: "/",
      isActive: pathname === "/" || pathname === "/dashboard",
    },
    {
      label: "Mock Tests",
      href: "/exams",
      isActive: Boolean(pathname?.startsWith("/exams")),
    },
    {
      label: "Live Tests",
      href: "/live-tests",
      isActive: Boolean(pathname?.startsWith("/live-tests")),
      hasLiveDot: true,
    },
    {
      label: "Profile",
      href: "/profile",
      isActive: Boolean(pathname?.startsWith("/profile")),
    },
  ];

  return (
    <header className="hidden md:flex sticky top-0 z-40 w-full bg-white/95 backdrop-blur border-b border-slate-200/80">
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Left: Brand Logo + Bengali Subtitle */}
        <Link
          href="/"
          className="flex items-center gap-2.5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40 rounded-lg p-1 shrink-0"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-primary to-indigo-600 flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="flex flex-col">
            <span className="font-bold text-slate-900 text-sm lg:text-base leading-tight tracking-tight">
              {siteConfig.name}
            </span>
            <span className="text-[11px] text-slate-500 font-bengali leading-none">
              {siteConfig.nameBn}
            </span>
          </div>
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

        {/* Right: Auth CTAs (Guest) or Mock Credit Badge + Profile Shortcut (Authenticated) */}
        <div className="flex items-center gap-2.5 shrink-0">
          {isAuth ? (
            <>
              <Link
                href="/profile"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200/80 text-amber-900 text-xs font-bold hover:bg-amber-100/80 transition-colors"
                title="View available mock credits"
              >
                <Coins className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>{credits !== null ? `${credits} Credits` : "Credits"}</span>
              </Link>
              <Link
                href="/profile"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
              >
                <UserIcon className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                <span>{userName || "Account"}</span>
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:text-brand-primary hover:bg-slate-100 transition-colors"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Sign In</span>
              </Link>
              <Link
                href="/signup"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs lg:text-sm font-bold text-white bg-brand-primary hover:bg-brand-primary-dark shadow-sm transition-colors whitespace-nowrap"
              >
                <span>Get 25 Free Tests</span>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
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
