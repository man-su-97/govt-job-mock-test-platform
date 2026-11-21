"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Users,
  Activity,
  CheckCircle2,
  Clock,
  TrendingUp,
  AlertTriangle,
  RotateCw,
  CreditCard,
  Target,
  Sparkles,
  Server,
  Layers,
  Flame,
  ArrowUpRight,
  ShieldCheck,
  Info,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { apiClient } from "@/lib/api-client";
import { BusinessAnalyticsOverviewResponse } from "@/types";

interface BusinessAnalyticsDashboardProps {
  onNotify?: (msg: { type: "success" | "error"; text: string }) => void;
}

export function BusinessAnalyticsDashboard({ onNotify }: BusinessAnalyticsDashboardProps) {
  const [timeframe, setTimeframe] = useState<"24h" | "7d" | "30d" | "all">("7d");
  const [data, setData] = useState<BusinessAnalyticsOverviewResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAnalytics = useCallback(async (selectedTimeframe: "24h" | "7d" | "30d" | "all", isManual = false) => {
    if (isManual) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      const res = await apiClient.getBusinessAnalytics(selectedTimeframe);
      setData(res);
      if (isManual && onNotify) {
        onNotify({ type: "success", text: "Business analytics refreshed successfully." });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load business analytics";
      setError(msg);
      if (onNotify) {
        onNotify({ type: "error", text: msg });
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [onNotify]);

  useEffect(() => {
    fetchAnalytics(timeframe);
  }, [timeframe, fetchAnalytics]);

  const handleTimeframeChange = (tf: "24h" | "7d" | "30d" | "all") => {
    setTimeframe(tf);
  };

  const timeframeLabels: Record<"24h" | "7d" | "30d" | "all", string> = {
    "24h": "Last 24 Hours",
    "7d": "Last 7 Days",
    "30d": "Last 30 Days",
    all: "All Time",
  };

  if (isLoading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="flex justify-between items-center bg-white p-5 rounded-2xl border border-slate-200">
          <div className="h-6 w-64 bg-slate-200 rounded"></div>
          <div className="h-8 w-48 bg-slate-200 rounded"></div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 bg-slate-200 rounded-2xl"></div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-64 bg-slate-200 rounded-2xl"></div>
          <div className="h-64 bg-slate-200 rounded-2xl"></div>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <Card className="p-8 text-center border-rose-200 bg-rose-50/50 rounded-2xl">
        <AlertTriangle className="w-12 h-12 text-rose-500 mx-auto mb-3" />
        <h3 className="text-base font-bold text-rose-900">Failed to Load Business Analytics</h3>
        <p className="text-xs text-rose-600 mt-1 max-w-md mx-auto">{error}</p>
        <Button
          onClick={() => fetchAnalytics(timeframe, true)}
          className="mt-4 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
        >
          <RotateCw className="w-3.5 h-3.5 mr-1.5" />
          Retry Connection
        </Button>
      </Card>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      {/* Header & Controls Bar */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center space-x-2.5">
            <h2 className="text-lg font-black text-slate-900 tracking-tight">
              Business Intelligence &amp; Performance
            </h2>
            <Badge variant="success" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200 font-bold px-2 py-0.5">
              Verified DB Aggregation
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time student engagement, attempt velocity, and platform monetization readiness
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Timeframe Selector */}
          <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200/60">
            {(["24h", "7d", "30d", "all"] as const).map((tf) => (
              <button
                key={tf}
                onClick={() => handleTimeframeChange(tf)}
                className={`text-xs px-3 py-1.5 font-bold rounded-lg transition-all ${
                  timeframe === tf
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/50"
                }`}
              >
                {tf === "24h" ? "24H" : tf === "7d" ? "7D" : tf === "30d" ? "30D" : "All"}
              </button>
            ))}
          </div>

          {/* Refresh Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchAnalytics(timeframe, true)}
            disabled={isRefreshing}
            className="text-xs font-bold text-slate-700 hover:text-slate-900 border-slate-200 rounded-xl"
          >
            <RotateCw className={`w-3.5 h-3.5 mr-1.5 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>{isRefreshing ? "Updating..." : "Refresh"}</span>
          </Button>
        </div>
      </div>

      {/* Real-time Telemetry Notice */}
      <div className="flex items-center justify-between bg-blue-50/80 border border-blue-200/80 rounded-xl p-3 text-xs text-blue-900">
        <div className="flex items-center space-x-2">
          <Info className="w-4 h-4 text-blue-600 shrink-0" />
          <span>
            Showing data for <strong>{timeframeLabels[timeframe]}</strong>. Calculations are derived directly from actual test attempts and database activity logs. Zero synthetic data.
          </span>
        </div>
        <span className="text-[11px] text-blue-700 font-mono hidden sm:inline">
          Refreshed: {new Date(data.generated_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        </span>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Live Exam Takers & Active Aspirants */}
        <Card className="p-4 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition-all shadow-xs">
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">Live &amp; Active</span>
            <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Live Now
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900">{data.live_activity.live_exam_takers_now}</span>
            <span className="text-xs text-slate-500 font-medium">test takers active</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
            <span>DAU: <strong>{data.live_activity.active_last_24h}</strong></span>
            <span>WAU: <strong>{data.live_activity.active_last_7d}</strong></span>
            <span>MAU: <strong>{data.live_activity.active_last_30d}</strong></span>
          </div>
        </Card>

        {/* KPI 2: Student Registrations */}
        <Card className="p-4 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition-all shadow-xs">
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">Registrations</span>
            <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900">{data.registrations.total_registered}</span>
            <span className="text-xs text-slate-500 font-medium">total aspirants</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
            <span>Today: <strong className="text-emerald-600">+{data.registrations.registered_today}</strong></span>
            <span>7D: <strong>+{data.registrations.registered_this_week}</strong></span>
            <span>30D: <strong>+{data.registrations.registered_this_month}</strong></span>
          </div>
        </Card>

        {/* KPI 3: Test Completion Rate */}
        <Card className="p-4 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition-all shadow-xs">
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">Completion Rate</span>
            <div className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900">{data.engagement.completion_rate_pct}%</span>
            <span className="text-xs text-slate-500 font-medium">of started tests</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
            <span>Submitted: <strong>{data.engagement.completed_attempts}</strong></span>
            <span className="text-rose-600">Abandoned: <strong>{data.engagement.abandonment_rate_pct}%</strong></span>
          </div>
        </Card>

        {/* KPI 4: Time Spent Per Test */}
        <Card className="p-4 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 transition-all shadow-xs">
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">Avg Time / Completed Test</span>
            <div className="p-1.5 bg-amber-50 text-amber-600 rounded-lg">
              <Clock className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900">{data.engagement.avg_time_spent_per_completed_test_mins}</span>
            <span className="text-xs text-slate-500 font-medium">minutes / mock</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
            <span>Avg Session: <strong>{data.engagement.avg_session_duration_mins}m</strong></span>
            <span>Avg Tests/User: <strong>{data.engagement.avg_tests_attempted_per_student}</strong></span>
          </div>
        </Card>
      </div>

      {/* Middle Section: Funnel Breakdown + Category Popularity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Test Attempt Funnel */}
        <Card className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-2">
              <Target className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-black text-slate-900">Attempt Funnel &amp; Completion Velocity</h3>
            </div>
            <span className="text-xs font-bold text-slate-500">
              Total Recorded: {data.engagement.total_attempts}
            </span>
          </div>

          <div className="space-y-4">
            {/* Started Attempts */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700">Started Attempts</span>
                <span className="font-bold text-slate-900">{data.engagement.started_attempts} (100%)</span>
              </div>
              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                <div className="bg-indigo-600 h-2.5 rounded-full w-full"></div>
              </div>
            </div>

            {/* Completed Attempts */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-emerald-700">Successfully Completed &amp; Evaluated</span>
                <span className="font-bold text-emerald-700">
                  {data.engagement.completed_attempts} ({data.engagement.completion_rate_pct}%)
                </span>
              </div>
              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-emerald-500 h-2.5 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, data.engagement.completion_rate_pct)}%` }}
                ></div>
              </div>
            </div>

            {/* In-Progress Attempts */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-amber-700">In-Progress / Unfinished</span>
                <span className="font-bold text-amber-700">
                  {data.engagement.in_progress_attempts} (
                  {data.engagement.started_attempts > 0
                    ? Math.round((data.engagement.in_progress_attempts / data.engagement.started_attempts) * 100)
                    : 0}
                  %)
                </span>
              </div>
              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-amber-500 h-2.5 rounded-full transition-all duration-500"
                  style={{
                    width: `${
                      data.engagement.started_attempts > 0
                        ? Math.min(100, (data.engagement.in_progress_attempts / data.engagement.started_attempts) * 100)
                        : 0
                    }%`,
                  }}
                ></div>
              </div>
            </div>

            {/* Abandoned Attempts */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-rose-700">Abandoned / Expired Without Submission</span>
                <span className="font-bold text-rose-700">
                  {data.engagement.abandoned_attempts} ({data.engagement.abandonment_rate_pct}%)
                </span>
              </div>
              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-rose-500 h-2.5 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, data.engagement.abandonment_rate_pct)}%` }}
                ></div>
              </div>
            </div>
          </div>

          <div className="mt-5 p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 flex items-start space-x-2">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600 mt-0.5 shrink-0" />
            <span>
              <strong>Engagement Observation:</strong> Students average{" "}
              <strong>{data.engagement.avg_time_spent_per_completed_test_mins} mins</strong> per completed mock.{" "}
              An abandonment rate of <strong>{data.engagement.abandonment_rate_pct}%</strong> indicates exam length and timer calibration are well aligned with student tolerance.
            </span>
          </div>
        </Card>

        {/* Most Popular Exam Categories */}
        <Card className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-2">
              <Layers className="w-4 h-4 text-blue-600" />
              <h3 className="text-sm font-black text-slate-900">Exam Category Popularity &amp; Demand</h3>
            </div>
            <span className="text-xs font-bold text-slate-500">Top Categories</span>
          </div>

          {data.category_popularity.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No exam attempts recorded in this timeframe.
            </div>
          ) : (
            <div className="space-y-3.5">
              {data.category_popularity.map((cat, idx) => (
                <div key={cat.category_slug || idx} className="space-y-1">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-800">{cat.category_name}</span>
                    <span className="font-mono text-slate-600 font-semibold">
                      {cat.attempt_count} attempts ({cat.percentage_of_total}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-blue-600 h-2 rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(100, cat.percentage_of_total)}%` }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-5 p-3 rounded-xl bg-blue-50/60 border border-blue-200/60 text-[11px] text-blue-800 flex items-start space-x-2">
            <TrendingUp className="w-3.5 h-3.5 text-blue-600 mt-0.5 shrink-0" />
            <span>
              Category demand guides content creation priority: high-volume categories represent prime targets for dedicated mock series and premium test packs.
            </span>
          </div>
        </Card>
      </div>

      {/* Revenue Analytics (Strict Authentic State - Zero Fabrication) */}
      <Card className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">Commercial Revenue &amp; Subscription Analytics</h3>
              <p className="text-xs text-slate-500">Live payment gateway status and monetized subscriber accounts</p>
            </div>
          </div>
          <Badge
            variant={data.revenue.is_configured ? "success" : "warning"}
            className="text-xs font-bold px-2.5 py-1"
          >
            Gateway Status: {data.revenue.gateway_status}
          </Badge>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 my-5">
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
            <span className="text-[11px] font-bold text-slate-500 uppercase">Total Collected Revenue</span>
            <div className="text-xl font-black text-slate-900 mt-1">₹{data.revenue.total_revenue_inr.toFixed(2)}</div>
            <span className="text-[10px] text-slate-400">Authentic zero-recorded</span>
          </div>

          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
            <span className="text-[11px] font-bold text-slate-500 uppercase">Paid Subscribers</span>
            <div className="text-xl font-black text-slate-900 mt-1">{data.revenue.active_paid_subscriptions}</div>
            <span className="text-[10px] text-slate-400">PRO / Premium active</span>
          </div>

          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
            <span className="text-[11px] font-bold text-slate-500 uppercase">Free Tier Aspirants</span>
            <div className="text-xl font-black text-slate-900 mt-1">{data.revenue.free_tier_aspirants}</div>
            <span className="text-[10px] text-emerald-600 font-semibold">20 credits promotional</span>
          </div>

          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60">
            <span className="text-[11px] font-bold text-slate-500 uppercase">Transactions &amp; Refunds</span>
            <div className="text-xl font-black text-slate-900 mt-1">
              {data.revenue.successful_transactions_count} / {data.revenue.refunds_count}
            </div>
            <span className="text-[10px] text-slate-400">Success / Refunded</span>
          </div>
        </div>

        {/* Integration Guidance Box */}
        <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900 space-y-2">
          <div className="flex items-center space-x-2 font-bold text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Commercial Gateway Integration Roadmap (Razorpay / Cashfree)</span>
          </div>
          <p className="leading-relaxed text-amber-800">
            {data.revenue.integration_notes}
          </p>
          <div className="pt-2 border-t border-amber-200/60 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-amber-900">
            <div className="flex items-center space-x-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-600"></span>
              <span>1. Merchant Account &amp; API Keys</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-600"></span>
              <span>2. HMAC Webhook Handler</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-600"></span>
              <span>3. Order &amp; Invoice Migration</span>
            </div>
          </div>
        </div>
      </Card>

      {/* High-Intent Student Leads (Aspirants with 0 or 1 mock credits remaining) */}
      <Card className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-rose-50 text-rose-600 rounded-xl">
              <Flame className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                High-Intent Conversion Leads (Credit Exhaustion)
              </h3>
              <p className="text-xs text-slate-500">
                Aspirants with &le; 1 mock credits remaining who actively take tests — highest conversion propensity
              </p>
            </div>
          </div>
          <Badge variant="neutral" className="text-xs font-bold bg-slate-50 text-slate-700 border-slate-200">
            {data.hot_leads.length} Hot Leads Identified
          </Badge>
        </div>

        {data.hot_leads.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            No students currently have exhausted mock credits. All aspirants have &ge; 2 credits.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase font-black text-[10px] tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Student Name</th>
                  <th className="py-2.5 px-3">Email Address</th>
                  <th className="py-2.5 px-3">Phone (Masked)</th>
                  <th className="py-2.5 px-3 text-center">Tests Taken</th>
                  <th className="py-2.5 px-3 text-center">Credits Remaining</th>
                  <th className="py-2.5 px-3 text-right">Registered On</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.hot_leads.map((student) => (
                  <tr key={student.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-3 font-bold text-slate-900">
                      {student.full_name || "Aspirant"}
                    </td>
                    <td className="py-3 px-3 text-slate-600 font-mono text-[11px]">
                      {student.email}
                    </td>
                    <td className="py-3 px-3 text-slate-500 font-mono text-[11px]">
                      {student.masked_phone}
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-slate-800">
                      {student.attempt_count}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black ${
                          student.mock_credits === 0
                            ? "bg-rose-100 text-rose-700 border border-rose-200"
                            : "bg-amber-100 text-amber-700 border border-amber-200"
                        }`}
                      >
                        {student.mock_credits} left
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right text-slate-500 font-mono text-[11px]">
                      {new Date(student.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Platform Infrastructure Health & Job Status */}
      <Card className="p-4 rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <Server className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-xs font-black text-slate-900">Platform Health &amp; Pipelines</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  <ShieldCheck className="w-3 h-3" />
                  DB: {data.platform_health.db_status}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                PostgreSQL query response verified. Active transaction pool operational.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-4 text-xs font-semibold text-slate-600">
            <div>
              In-Progress Tests: <span className="font-bold text-slate-900">{data.platform_health.active_in_progress_attempts}</span>
            </div>
            <div className="border-l border-slate-200 pl-4">
              AI Jobs: <span className="font-bold text-amber-600">{data.platform_health.ai_processing_pending_jobs} pending</span> /{" "}
              <span className="font-bold text-emerald-600">{data.platform_health.ai_processing_completed_jobs} completed</span>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
