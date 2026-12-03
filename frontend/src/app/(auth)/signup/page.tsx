"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Lock,
  Mail,
  User,
  Phone,
  BookOpen,
  Eye,
  EyeOff,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";
import { useLanguage } from "@/context/LanguageContext";
import { toast } from "@/components/ui/Toast";
import { resolveAuthRedirect } from "@/lib/auth-redirect";

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { destinationUrl: redirectUrl, buildSwitchHref } = resolveAuthRedirect(searchParams);
  const loginHref = buildSwitchHref("/login");
  const reason = searchParams.get("reason");

  const { lang: language, setLang: setGlobalLang, t } = useLanguage();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [lang, setLang] = useState<"en" | "bn">(language || "en");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (language) {
      setLang(language);
    }
  }, [language]);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    // Validate 10-digit Indian mobile number
    const cleanPhone = phoneNumber.replace(/[\s\-\+]/g, "");
    const normalizedPhone =
      cleanPhone.startsWith("91") && cleanPhone.length === 12
        ? cleanPhone.slice(2)
        : cleanPhone;

    if (!/^[6-9]\d{9}$/.test(normalizedPhone)) {
      setError("Please enter a valid 10-digit Indian mobile number (e.g., 9876543210).");
      setIsLoading(false);
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      setIsLoading(false);
      return;
    }

    try {
      await apiClient.signup(email, password, normalizedPhone, fullName, lang);
      setGlobalLang(lang);
      toast.success("Account created successfully! 25 free tests credited.");
      router.push(redirectUrl);
    } catch (err: any) {
      const msg = err.message || "Signup failed. Please try a different email or phone number.";
      setError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto">
      {/* Brand Card matching platform surface and card elevation */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-soft p-6 sm:p-8 space-y-5">
        {/* Subtle Accent / Emerald Badge Above Heading */}
        <div className="flex justify-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200 shadow-2xs">
            <span>🎁</span>
            <span>{t("auth.included25")}</span>
          </div>
        </div>

        {/* Brand Header with Primary Indigo Logo */}
        <div className="text-center space-y-1.5">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-brand-primary text-white shadow-sm mx-auto mb-2">
            <BookOpen className="w-6 h-6" />
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            {t("auth.createAccountTitle")}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-normal leading-relaxed">
            {t("auth.createAccountSubtitle")}
          </p>
        </div>

        {/* Guest Limit Conversion Banner (if redirected after guest attempt) */}
        {reason === "guest_limit" && (
          <div className="p-3 bg-gradient-to-r from-amber-500 to-amber-600 text-white rounded-xl shadow-soft space-y-1 text-left border border-amber-400">
            <div className="flex items-center gap-1.5 font-bold text-xs">
              <Sparkles className="w-4 h-4 text-amber-200 shrink-0" />
              <span>{t("auth.freeAccountReq")}</span>
            </div>
            <p className="text-[11px] text-amber-100 leading-snug">
              {t("auth.guestLimitMsg")}
            </p>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div className="p-3 bg-red-50 border border-red-200/90 rounded-xl text-xs text-red-700 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {/* Signup Form */}
        <form onSubmit={handleSignup} className="space-y-3.5">
          {/* Full Name */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">{t("auth.fullName")}</label>
            <div className="relative rounded-xl border border-slate-200 bg-white transition-all focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/15">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm bg-transparent rounded-xl focus:outline-none text-slate-800 placeholder-slate-400"
                placeholder="Raju Mondal"
              />
            </div>
          </div>

          {/* Email Address */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">{t("auth.emailLabel")}</label>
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

          {/* Phone Number */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 block">
                {t("auth.phone")} <span className="text-rose-500">*</span>
              </label>
              <span className="text-[11px] text-slate-400">{t("auth.digits10")}</span>
            </div>
            <div className="relative rounded-xl border border-slate-200 bg-white transition-all focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/15">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="tel"
                required
                autoComplete="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm bg-transparent rounded-xl focus:outline-none text-slate-800 placeholder-slate-400"
                placeholder="9876543210"
                maxLength={13}
              />
            </div>
          </div>

          {/* Password with Show/Hide Eye Toggle */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 block">{t("auth.passwordLabel")}</label>
              <span className="text-[11px] text-slate-400">{t("auth.min6Chars")}</span>
            </div>
            <div className="relative rounded-xl border border-slate-200 bg-white transition-all focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/15">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPassword ? "text" : "password"}
                required
                autoComplete="new-password"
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

          {/* Preferred Language Selection */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">{t("auth.preferredLang")}</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLang("en")}
                className={`py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                  lang === "en"
                    ? "border-brand-primary bg-brand-primary/10 text-brand-primary ring-1 ring-brand-primary/20"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLang("bn")}
                className={`py-2 text-xs font-semibold rounded-xl border font-bengali transition-all cursor-pointer ${
                  lang === "bn"
                    ? "border-brand-primary bg-brand-primary/10 text-brand-primary ring-1 ring-brand-primary/20"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                বাংলা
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
            {t("auth.claim25SignUp")}
          </Button>

          {/* Compliance Consent Line */}
          <p className="text-[11px] text-slate-500 text-center leading-relaxed pt-0.5">
            {t("auth.agreePrefix")}{" "}
            <Link
              href="/terms"
              className="text-brand-primary hover:text-indigo-700 hover:underline font-medium"
            >
              {t("auth.terms")}
            </Link>{" "}
            {t("auth.and")}{" "}
            <Link
              href="/privacy-policy"
              className="text-brand-primary hover:text-indigo-700 hover:underline font-medium"
            >
              {t("auth.privacy")}
            </Link>
            .
          </p>
        </form>

        {/* Existing Account / Sign In Link */}
        <div className="text-center text-xs text-slate-500 pt-3 border-t border-slate-100">
          {t("auth.alreadyHaveAccount")}{" "}
          <Link
            href={loginHref}
            className="text-brand-primary hover:text-indigo-700 font-semibold hover:underline"
          >
            {t("nav.signIn")}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="w-full max-w-md mx-auto min-h-[480px] bg-white rounded-2xl border border-slate-200 animate-pulse" />}>
      <SignupForm />
    </Suspense>
  );
}
