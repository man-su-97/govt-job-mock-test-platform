"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Mail, ShieldCheck, Languages, ArrowLeft } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { Button } from "@/components/ui/Button";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get("redirect") || "/dashboard";

  const [email, setEmail] = useState("student@wbcsaspirant.in");
  const [password, setPassword] = useState("password123");
  const [lang, setLang] = useState<"en" | "bn">("en");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      await apiClient.login(email, password);
      router.push(redirectUrl);
    } catch (err: any) {
      setError(err.message || "Failed to sign in. Please verify your credentials.");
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

        {/* Brand Header */}
        <div className="text-center space-y-2 mb-6">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary-600 text-white shadow-sm mb-1">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
            {lang === "en" ? "WB Mock Test Platform" : "পশ্চিমবঙ্গ মক টেস্ট পোর্টাল"}
          </h1>
          <p className="text-xs text-slate-500">
            {lang === "en"
              ? "Sign in to access WBCS, Police & Clerkship full tests"
              : "ডব্লিউবিসিএস, পুলিশ ও ক্লার্কশিপ মক টেস্টের জন্য সাইন ইন করুন"}
          </p>

          {/* Language selector toggle */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setLang(lang === "en" ? "bn" : "en")}
              className="inline-flex items-center space-x-1.5 text-xs text-slate-600 bg-white border border-slate-200 px-3 py-1.5 rounded-full hover:bg-slate-100 touch-target"
            >
              <Languages className="w-3.5 h-3.5 text-slate-500" />
              <span>{lang === "en" ? "বাংলায় পরিবর্তন করুন" : "Switch to English"}</span>
            </button>
          </div>
        </div>

        {/* Form Card */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        {error && (
          <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 block">
              Email Address
            </label>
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
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary-500"
                placeholder="••••••••"
              />
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            className="w-full text-xs font-bold min-h-[44px]"
            isLoading={isLoading}
          >
            {lang === "en" ? "Sign In & Continue" : "সাইন ইন করুন"}
          </Button>
        </form>

        <div className="text-center text-xs text-slate-500 pt-2 border-t border-slate-100">
          New aspirant?{" "}
          <Link
            href={`/signup?redirect=${encodeURIComponent(redirectUrl)}`}
            className="text-primary-600 font-semibold hover:underline"
          >
            Create an Account
          </Link>
        </div>
      </div>
    </div>
  </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="w-full flex-1 min-h-[calc(100vh-5rem)] bg-slate-50" />}>
      <LoginForm />
    </Suspense>
  );
}
