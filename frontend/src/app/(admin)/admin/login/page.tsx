"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert, Lock, Mail } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { getApiBaseUrl } from "@/lib/api-client";
import { toast } from "@/components/ui/Toast";

export default function AdminLoginPage() {
  const router = useRouter();
  const isProduction = process.env.NODE_ENV === "production";
  const [email, setEmail] = useState(isProduction ? "" : "admin@wbcs.gov.in");
  const [password, setPassword] = useState(isProduction ? "" : "admin123");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Invalid admin credentials");
      }

      const data = await res.json();
      if (typeof window !== "undefined") {
        localStorage.setItem("admin_token", data.access_token);
        localStorage.setItem("admin_role", data.role);
      }
      toast.success("Admin authorized successfully.");
      router.push("/admin");
    } catch (err: any) {
      const msg = err.message || "Admin authentication failed";
      setError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] w-full h-full overflow-y-auto flex flex-col items-center justify-center min-h-screen bg-slate-900 text-white p-4">
      {/* Restricted Width Card Wrapper for Desktop Monitors */}
      <div className="w-full max-w-md px-4 sm:px-6 space-y-6">
        <div className="text-center space-y-2 mb-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-500 text-slate-950 shadow-xl mb-1">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white">Admin Control Room</h1>
          <p className="text-xs text-slate-400 font-medium">
            Restricted access for Examination Administrators
          </p>
        </div>

        <div className="bg-slate-800 p-6 sm:p-8 rounded-2xl border-2 border-slate-700 shadow-2xl space-y-5">
          {error && (
            <div className="p-3 bg-red-950/80 border-2 border-red-700 text-red-200 rounded-xl text-xs font-bold shadow-xs">
              {error}
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-black text-slate-200 uppercase tracking-wide block">
                Admin Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 text-xs font-bold bg-slate-900 border-2 border-slate-700 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-amber-400"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-black text-slate-200 uppercase tracking-wide block">
                Master Passcode
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 text-xs font-bold bg-slate-900 border-2 border-slate-700 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-amber-400"
                />
              </div>
            </div>

            <Button
              type="submit"
              className="w-full text-xs font-black py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-xl shadow-md transition-all active:scale-98"
              isLoading={isLoading}
            >
              Authenticate Admin
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
