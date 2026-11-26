"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Mail, BookOpen, Eye, EyeOff, AlertCircle } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";
import { useExamStore } from "@/stores/exam-store";
import { siteConfig } from "@/config/site";
import { toast } from "@/components/ui/Toast";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get("redirect") || "/dashboard";

  const language = useExamStore((state) => state.language);

  const isProduction = process.env.NODE_ENV === "production";
  const [email, setEmail] = useState(isProduction ? "" : "student@wbcsaspirant.in");
  const [password, setPassword] = useState(isProduction ? "" : "password123");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      await apiClient.login(email, password);
      toast.success("Welcome back! Signed in successfully.");
      router.push(redirectUrl);
    } catch (err: any) {
      const msg = err.message || "Failed to sign in. Please verify your credentials.";
      setError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto">
      {/* Brand Card matching platform surface and card elevation */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-soft p-6 sm:p-8 space-y-6">
        {/* Brand Header with Primary Indigo Logo */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-brand-primary text-white shadow-sm mx-auto mb-2">
            <BookOpen className="w-6 h-6" />
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            {language === "bn" ? siteConfig.nameBn : siteConfig.name}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-normal leading-relaxed">
            {language === "bn"
              ? "ডব্লিউবিসিএস, পুলিশ ও ক্লার্কশিপ মক টেস্টের জন্য সাইন ইন করুন"
              : "Sign in to access WBCS, Police & Clerkship full tests"}
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="p-3 bg-red-50 border border-red-200/90 rounded-xl text-xs text-red-700 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleLogin} className="space-y-4">
          {/* Email Address */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 block">
              {language === "bn" ? "ইমেইল ঠিকানা" : "Email Address"}
            </label>
            <div className="relative rounded-xl border border-slate-200 bg-white transition-all focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/15">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm bg-transparent rounded-xl focus:outline-none text-slate-800 placeholder-slate-400"
                placeholder="aspirant@gmail.com"
              />
            </div>
          </div>

          {/* Password with Show/Hide Eye Toggle */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 block">
                {language === "bn" ? "পাসওয়ার্ড" : "Password"}
              </label>
            </div>
            <div className="relative rounded-xl border border-slate-200 bg-white transition-all focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/15">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm bg-transparent rounded-xl focus:outline-none text-slate-800 placeholder-slate-400"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 focus:outline-none touch-target"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Submit Button */}
          <Button
            type="submit"
            variant="primary"
            className="w-full text-xs sm:text-sm font-bold min-h-[44px] rounded-xl shadow-sm bg-brand-primary hover:bg-brand-primary-dark cursor-pointer"
            isLoading={isLoading}
          >
            {language === "bn" ? "সাইন ইন করুন & এগিয়ে যান" : "Sign In & Continue"}
          </Button>
        </form>

        {/* 25 Free Mocks Nudge & Sign Up Link */}
        <div className="text-center pt-3 border-t border-slate-100 space-y-2.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200 shadow-2xs">
            <span>🎁</span>
            <span>
              {language === "bn"
                ? "নতুন সাইন-আপে ২৫টি ফ্রি মক টেস্ট অন্তর্ভুক্ত"
                : "25 Free Mock Tests Included"}
            </span>
          </div>

          <p className="text-xs text-slate-600">
            {language === "bn" ? "নতুন অ্যাসপির্যান্ট? " : "New aspirant? "}
            <Link
              href={`/signup?redirect=${encodeURIComponent(redirectUrl)}`}
              className="text-brand-primary hover:text-indigo-700 font-semibold hover:underline"
            >
              {language === "bn" ? "অ্যাকাউন্ট তৈরি করুন" : "Create an Account"}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="w-full max-w-md mx-auto min-h-[400px] bg-white rounded-2xl border border-slate-200 animate-pulse" />}>
      <LoginForm />
    </Suspense>
  );
}
