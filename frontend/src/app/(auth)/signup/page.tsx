"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Mail, User, Phone, ShieldCheck, ArrowLeft, Sparkles } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get("redirect") || "/dashboard";
  const reason = searchParams.get("reason");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [lang, setLang] = useState<"en" | "bn">("en");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    // Validate 10-digit phone number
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

    try {
      await apiClient.signup(email, password, normalizedPhone, fullName, lang);
      router.push(redirectUrl);
    } catch (err: any) {
      setError(err.message || "Signup failed. Please try a different email or phone number.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full flex flex-col flex-1 min-h-[calc(100vh-5rem)] items-center justify-center py-12 bg-slate-50">
      <div className="w-full max-w-md px-4">
        {/* Back button */}
        <div className="mb-4">
          <Link
            href="/dashboard"
            className="inline-flex items-center text-xs text-slate-500 hover:text-slate-800 touch-target"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            <span>Back to Home</span>
          </Link>
        </div>

        {/* Guest Limit Conversion Banner */}
        {reason === "guest_limit" && (
          <div className="p-4 bg-gradient-to-r from-amber-500 via-amber-500 to-orange-400 text-white rounded-2xl shadow-soft space-y-1.5 mb-5 border border-amber-300">
            <div className="flex items-center gap-2 font-black text-sm">
              <Sparkles className="w-4 h-4 text-amber-200 shrink-0" />
              <span>You&apos;ve used your free guest attempt!</span>
            </div>
            <p className="text-xs text-amber-100 leading-relaxed">
              Sign up now to get <strong>20 Free Mock Credits</strong>, save test performance to your notebook, and see your Bengal Rank!
            </p>
          </div>
        )}

        <div className="text-center space-y-2 mb-6">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary-600 text-white shadow-sm mb-1">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
            Create Aspirant Account
          </h1>
          <p className="text-xs text-slate-500">
            Sign up to get 20 Free Mock Credits, attempt tests &amp; view rank
          </p>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          {error && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSignup} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">Full Name</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="Raju Mondal"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="aspirant@gmail.com"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">
                Phone Number <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  type="tel"
                  required
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="10-digit mobile (e.g. 9876543210)"
                  maxLength={13}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500"
                  placeholder="Minimum 6 characters"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">Preferred Language</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLang("en")}
                  className={`py-2 text-xs font-semibold rounded-lg border transition-colors ${
                    lang === "en"
                      ? "border-primary-600 bg-primary-50 text-primary-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLang("bn")}
                  className={`py-2 text-xs font-semibold rounded-lg border font-bengali transition-colors ${
                    lang === "bn"
                      ? "border-primary-600 bg-primary-50 text-primary-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  বাংলা (Bengali)
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full text-xs font-bold min-h-[44px]"
              isLoading={isLoading}
            >
              Claim 20 Credits &amp; Sign Up
            </Button>
          </form>

          <div className="text-center text-xs text-slate-500 pt-2 border-t border-slate-100">
            Already have an account?{" "}
            <Link
              href={`/login?redirect=${encodeURIComponent(redirectUrl)}`}
              className="text-primary-600 font-semibold hover:underline"
            >
              Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="w-full flex-1 min-h-[calc(100vh-5rem)] bg-slate-50" />}>
      <SignupForm />
    </Suspense>
  );
}
