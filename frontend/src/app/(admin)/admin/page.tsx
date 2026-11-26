"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Users,
  LogOut,
  Shield,
  Plus,
  Trash2,
  CheckCircle,
  AlertCircle,
  Sparkles,
  ArrowDownCircle,
  Edit3,
  X,
  FileSpreadsheet,
  Download,
  Phone,
  Coins,
  Star,
  Tag,
  Search,
  Radio,
  UserPlus,
  CheckCircle2,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Activity,
  Eye,
  UserCheck,
  UserX,
  BarChart3,
  Layers,
  Trophy,
  Megaphone,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { apiClient, getApiBaseUrl } from "@/lib/api-client";
import { ExamListItem, SubscriptionPlanItem } from "@/types";
import { AdminMockEditor } from "@/components/admin/AdminMockEditor";
import { ManageCategoriesModal } from "@/components/admin/ManageCategoriesModal";
import { ManageTopicsModal } from "@/components/admin/ManageTopicsModal";
import { AdminPdfExtractorModal } from "@/components/admin/AdminPdfExtractorModal";
import { AdminCouponModal, AdminCoupon } from "@/components/admin/AdminCouponModal";
import { AdminBannerModal, AdminBanner } from "@/components/admin/AdminBannerModal";
import { AdminAiSettingsModal } from "@/components/admin/AdminAiSettingsModal";
import { BusinessAnalyticsDashboard } from "@/components/admin/BusinessAnalyticsDashboard";
import { QuestionRow, MockTestFormData } from "@/components/admin/types";
import { toast } from "@/components/ui/Toast";

export interface AdminAuthEvent {
  id: string;
  event_type: "LOGIN_SUCCESS" | "LOGIN_FAILED" | "SIGNUP_SUCCESS" | string;
  email: string;
  ip_address?: string | null;
  failure_reason?: string | null;
  created_at: string;
}

export interface AdminAnalyticsSummary {
  total_aspirants: number;
  signups_last_24h: number;
  signups_last_7d: number;
  total_attempts_submitted: number;
  attempts_last_24h: number;
  failed_logins_last_24h: number;
  recent_auth_events: AdminAuthEvent[];
}

export interface UserRecentAttempt {
  attempt_id: string;
  exam_id: string;
  exam_title: string;
  attempt_mode: string;
  status: string;
  score?: number | null;
  total_marks: number;
  accuracy_percentage?: number | null;
  started_at: string;
  submitted_at?: string | null;
}

export interface AspirantActivityData {
  user: AdminUser;
  recent_attempts: UserRecentAttempt[];
  recent_auth_events: AdminAuthEvent[];
}

export interface AdminUser {
  id: string;
  email: string;
  phone_number?: string | null;
  full_name: string | null;
  role: string;
  preferred_language: string;
  subscription_tier: string;
  batch_name: string | null;
  subscription_status: string;
  mock_credits?: number;
  created_at: string;
  last_login_at?: string | null;
  attempt_count: number;
  avg_accuracy_pct?: number | null;
  failed_logins_count?: number;
  is_active?: boolean;
}

export default function ProtectedAdminPage() {
  const router = useRouter();
  const [isAdminAuth, setIsAdminAuth] = useState(false);

  // Top-Level Navigation Tabs (Industry Standard Flow)
  const [activeTab, setActiveTab] = useState<"ANALYTICS" | "MOCKS" | "USERS" | "COUPONS">("ANALYTICS");

  // Editor Workspace State: "CATALOG" (list view) vs "CREATE" / "EDIT" (full editor view)
  const [editorMode, setEditorMode] = useState<"CATALOG" | "CREATE" | "EDIT">("CATALOG");
  const [selectedExamForEdit, setSelectedExamForEdit] = useState<{
    formData: Partial<MockTestFormData>;
    questions: QuestionRow[];
  } | null>(null);

  // Mock Tests State
  const [examList, setExamList] = useState<ExamListItem[]>([]);
  const [isLoadingExams, setIsLoadingExams] = useState(false);
  const [updatingExamId, setUpdatingExamId] = useState<string | null>(null);
  const [examFilter, setExamFilter] = useState<"ALL" | "LIVE" | "DRAFT">("ALL");
  const [examSearchQuery, setExamSearchQuery] = useState("");
  const [isManageCategoriesModalOpen, setIsManageCategoriesModalOpen] = useState(false);
  const [isManageTopicsModalOpen, setIsManageTopicsModalOpen] = useState(false);
  const [isPdfExtractorModalOpen, setIsPdfExtractorModalOpen] = useState(false);

  // Registered Users & Telemetry State
  const [userList, setUserList] = useState<AdminUser[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [analyticsSummary, setAnalyticsSummary] = useState<AdminAnalyticsSummary | null>(null);
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [userFilter, setUserFilter] = useState<"ALL" | "ACTIVE_TODAY" | "LOW_BALANCE">("ALL");
  const [isAuthEventsExpanded, setIsAuthEventsExpanded] = useState(false);
  const [authEventFilter, setAuthEventFilter] = useState<"ALL" | "LOGIN_SUCCESS" | "LOGIN_FAILED" | "SIGNUP_SUCCESS">("ALL");
  const [inspectingUser, setInspectingUser] = useState<AdminUser | null>(null);
  const [inspectorActivity, setInspectorActivity] = useState<AspirantActivityData | null>(null);
  const [isLoadingInspector, setIsLoadingInspector] = useState(false);

  // Promotional Coupons State
  const [couponList, setCouponList] = useState<AdminCoupon[]>([]);
  const [isLoadingCoupons, setIsLoadingCoupons] = useState(false);
  const [isCreateCouponModalOpen, setIsCreateCouponModalOpen] = useState(false);

  // Bulk Batch Assignment State
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(new Set());
  const [bulkBatchName, setBulkBatchName] = useState("");
  const [isAssigningBulkBatch, setIsAssigningBulkBatch] = useState(false);

  // Promotional Banners State
  const [bannerList, setBannerList] = useState<AdminBanner[]>([]);
  const [isLoadingBanners, setIsLoadingBanners] = useState(false);
  const [isCreateBannerModalOpen, setIsCreateBannerModalOpen] = useState(false);
  const [promoTab, setPromoTab] = useState<"COUPONS" | "BANNERS" | "PLANS">("COUPONS");

  // Subscription Plans & Pricing Management State
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlanItem[]>([]);
  const [activeSaleDiscountPct, setActiveSaleDiscountPct] = useState<number>(0);
  const [isLoadingPlans, setIsLoadingPlans] = useState(false);
  const [planDraftPrices, setPlanDraftPrices] = useState<Record<string, string>>({});
  const [planDraftTaglinesEn, setPlanDraftTaglinesEn] = useState<Record<string, string>>({});
  const [planDraftTaglinesBn, setPlanDraftTaglinesBn] = useState<Record<string, string>>({});
  const [planDraftActive, setPlanDraftActive] = useState<Record<string, boolean>>({});
  const [savingPlanCode, setSavingPlanCode] = useState<string | null>(null);

  // AI Provider & Model Engine Settings Modal State
  const [isAiSettingsModalOpen, setIsAiSettingsModalOpen] = useState(false);

  // Notifications
  const [statusMsg, setStatusMsg] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const notifyStatus = (msg: { type: "success" | "error"; text: string } | null) => {
    setStatusMsg(msg);
    if (!msg) return;
    if (msg.type === "success") {
      toast.success(msg.text);
    } else {
      toast.error(msg.text);
    }
  };

  const getAdminHeaders = () => {
    const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
  };

  const loadSubscriptionPlans = async () => {
    setIsLoadingPlans(true);
    try {
      const res = await apiClient.getAdminSubscriptionPlans();
      setSubscriptionPlans(res.plans || []);
      setActiveSaleDiscountPct(res.active_sale_discount_percent || 0);
      const prices: Record<string, string> = {};
      const tagEn: Record<string, string> = {};
      const tagBn: Record<string, string> = {};
      const activeMap: Record<string, boolean> = {};
      for (const p of res.plans || []) {
        prices[p.plan_code] = String(p.base_price_inr);
        tagEn[p.plan_code] = p.tagline_en || "";
        tagBn[p.plan_code] = p.tagline_bn || "";
        activeMap[p.plan_code] = Boolean(p.is_active);
      }
      setPlanDraftPrices(prices);
      setPlanDraftTaglinesEn(tagEn);
      setPlanDraftTaglinesBn(tagBn);
      setPlanDraftActive(activeMap);
    } catch {
      // Fail silently on background load
    } finally {
      setIsLoadingPlans(false);
    }
  };

  const handleSaveSubscriptionPlan = async (plan: SubscriptionPlanItem) => {
    const rawPrice = parseInt(planDraftPrices[plan.plan_code] ?? String(plan.base_price_inr), 10);
    if (plan.plan_code === "FREE_STARTER") {
      if (Number.isNaN(rawPrice) || rawPrice !== 0) {
        notifyStatus({ type: "error", text: "Free Starter plan base price must remain ₹0." });
        return;
      }
    } else if (Number.isNaN(rawPrice) || rawPrice < 1 || rawPrice > 100000) {
      notifyStatus({
        type: "error",
        text: "Paid plan base price must be an integer between ₹1 and ₹100,000.",
      });
      return;
    }

    setSavingPlanCode(plan.plan_code);
    try {
      const updated = await apiClient.updateAdminSubscriptionPlan(plan.plan_code, {
        base_price_inr: rawPrice,
        is_active: planDraftActive[plan.plan_code] ?? plan.is_active,
        tagline_en: (planDraftTaglinesEn[plan.plan_code] ?? plan.tagline_en).trim() || plan.tagline_en,
        tagline_bn: (planDraftTaglinesBn[plan.plan_code] ?? "").trim() || null,
      });
      setSubscriptionPlans((prev) =>
        prev.map((item) => (item.plan_code === updated.plan_code ? updated : item))
      );
      notifyStatus({
        type: "success",
        text: `${updated.name_en} saved: Base ₹${updated.base_price_inr}${
          updated.discount_percent > 0
            ? ` → Sale ₹${updated.final_price_inr} (${updated.discount_percent}% OFF)`
            : ""
        }`,
      });
    } catch (e: any) {
      notifyStatus({ type: "error", text: e?.message || "Failed to update subscription plan." });
    } finally {
      setSavingPlanCode(null);
    }
  };

  // Check Admin Authorization
  useEffect(() => {
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("admin_token");
      if (!token) {
        router.push("/admin/login");
      } else {
        setIsAdminAuth(true);
        loadExams();
        loadUsers();
        loadAnalyticsSummary();
        loadCoupons();
        loadBanners();
        loadSubscriptionPlans();
      }
    }
  }, [router]);

  // Auto-dismiss notification after 6 seconds
  useEffect(() => {
    if (statusMsg) {
      const timer = setTimeout(() => {
        setStatusMsg(null);
      }, 6000);
      return () => clearTimeout(timer);
    }
  }, [statusMsg]);

  // Load All Exams
  const loadExams = async () => {
    setIsLoadingExams(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/exams`, {
        headers: getAdminHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setExamList(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingExams(false);
    }
  };

  // Load All Registered Users
  const loadUsers = async () => {
    setIsLoadingUsers(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/users`, {
        headers: getAdminHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setUserList(Array.isArray(data) ? data : data.items || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingUsers(false);
    }
  };

  // Load Platform-Wide Telemetry & Analytics Summary
  const loadAnalyticsSummary = async () => {
    setIsLoadingAnalytics(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/analytics/summary`, {
        headers: getAdminHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setAnalyticsSummary(data);
      }
    } catch (e) {
      console.error("Failed to load analytics summary:", e);
    } finally {
      setIsLoadingAnalytics(false);
    }
  };

  // Load All Promotional Coupons
  const loadCoupons = async () => {
    setIsLoadingCoupons(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/coupons`, {
        headers: getAdminHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setCouponList(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingCoupons(false);
    }
  };

  // Toggle Coupon Active Status
  const handleToggleCouponActive = async (couponId: string, currentStatus: boolean) => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/coupons/${couponId}`, {
        method: "PATCH",
        headers: getAdminHeaders(),
        body: JSON.stringify({ is_active: !currentStatus }),
      });
      if (res.ok) {
        const updated = await res.json();
        setCouponList((prev) => prev.map((c) => (c.id === couponId ? updated : c)));
        notifyStatus({
          type: "success",
          text: `Coupon "${updated.code}" marked as ${updated.is_active ? "ACTIVE" : "INACTIVE"}.`,
        });
      } else {
        const err = await res.json().catch(() => ({ detail: "Failed to update coupon" }));
        notifyStatus({ type: "error", text: err.detail || "Failed to update coupon." });
      }
    } catch (e: any) {
      notifyStatus({ type: "error", text: e.message || "Failed to update coupon." });
    }
  };

  // Delete/Disable Coupon
  const handleDeleteCoupon = async (couponId: string, couponCode: string) => {
    if (!confirm(`Are you sure you want to delete or disable coupon "${couponCode}"?`)) return;
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/coupons/${couponId}`, {
        method: "DELETE",
        headers: getAdminHeaders(),
      });
      if (res.ok) {
        setCouponList((prev) => prev.filter((c) => c.id !== couponId));
        notifyStatus({
          type: "success",
          text: `Coupon "${couponCode}" deleted/disabled successfully.`,
        });
      } else {
        const err = await res.json().catch(() => ({ detail: "Failed to delete coupon" }));
        notifyStatus({ type: "error", text: err.detail || "Failed to delete coupon." });
      }
    } catch (e: any) {
      notifyStatus({ type: "error", text: e.message || "Failed to delete coupon." });
    }
  };

  // Load All Promotional Banners
  const loadBanners = async () => {
    setIsLoadingBanners(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/promotions/banners`, {
        headers: getAdminHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setBannerList(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingBanners(false);
    }
  };

  // Toggle Banner Active Status
  const handleToggleBannerActive = async (bannerId: string, currentStatus: boolean) => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/promotions/banners/${bannerId}`, {
        method: "PATCH",
        headers: getAdminHeaders(),
        body: JSON.stringify({ is_active: !currentStatus }),
      });
      if (res.ok) {
        const updated = await res.json();
        setBannerList((prev) => prev.map((b) => (b.id === bannerId ? updated : b)));
        notifyStatus({
          type: "success",
          text: `Banner "${updated.title}" marked as ${updated.is_active ? "ACTIVE" : "INACTIVE"}.`,
        });
      } else {
        const err = await res.json().catch(() => ({ detail: "Failed to update banner" }));
        notifyStatus({ type: "error", text: err.detail || "Failed to update banner." });
      }
    } catch (e: any) {
      notifyStatus({ type: "error", text: e.message || "Failed to update banner." });
    }
  };

  // Delete Banner
  const handleDeleteBanner = async (bannerId: string, bannerTitle: string) => {
    if (!confirm(`Are you sure you want to delete banner "${bannerTitle}"?`)) return;
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/promotions/banners/${bannerId}`, {
        method: "DELETE",
        headers: getAdminHeaders(),
      });
      if (res.ok) {
        setBannerList((prev) => prev.filter((b) => b.id !== bannerId));
        notifyStatus({
          type: "success",
          text: `Banner "${bannerTitle}" deleted successfully.`,
        });
      } else {
        const err = await res.json().catch(() => ({ detail: "Failed to delete banner" }));
        notifyStatus({ type: "error", text: err.detail || "Failed to delete banner." });
      }
    } catch (e: any) {
      notifyStatus({ type: "error", text: e.message || "Failed to delete banner." });
    }
  };

  // Export Live Test Leaderboard to CSV
  const handleExportLeaderboardCsv = async (examId: string, title: string) => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/exams/${examId}/leaderboard-csv`, {
        headers: getAdminHeaders(),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Failed to export leaderboard CSV" }));
        throw new Error(err.detail || "Failed to export leaderboard CSV");
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeTitle = title.toLowerCase().replace(/[^a-z0-9_-]/g, "_");
      a.download = `${safeTitle}_leaderboard.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      notifyStatus({
        type: "success",
        text: `Leaderboard CSV for "${title}" downloaded successfully.`,
      });
    } catch (err: any) {
      notifyStatus({
        type: "error",
        text: err.message || "Failed to export leaderboard CSV.",
      });
    }
  };

  // Bulk Assign Batch to Selected Users
  const handleBulkAssignBatch = async () => {
    if (selectedUserIds.size === 0) {
      notifyStatus({ type: "error", text: "Please select at least one aspirant." });
      return;
    }
    const cleanBatch = bulkBatchName.trim();
    if (!cleanBatch) {
      notifyStatus({ type: "error", text: "Please enter a batch name (e.g., 'WBCS 2026 Achievers')." });
      return;
    }

    setIsAssigningBulkBatch(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/users/bulk-batch`, {
        method: "POST",
        headers: getAdminHeaders(),
        body: JSON.stringify({
          user_ids: Array.from(selectedUserIds),
          batch_name: cleanBatch,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setUserList((prev) =>
          prev.map((u) => (selectedUserIds.has(u.id) ? { ...u, batch_name: cleanBatch } : u))
        );
        setSelectedUserIds(new Set());
        setBulkBatchName("");
        notifyStatus({
          type: "success",
          text: `Successfully assigned ${data.updated_count} aspirants to batch "${cleanBatch}"!`,
        });
      } else {
        const err = await res.json().catch(() => ({ detail: "Failed to assign batch" }));
        notifyStatus({ type: "error", text: err.detail || "Failed to assign batch." });
      }
    } catch (e: any) {
      notifyStatus({ type: "error", text: e.message || "Failed to assign batch." });
    } finally {
      setIsAssigningBulkBatch(false);
    }
  };

  const toggleSelectUser = (id: string) => {
    setSelectedUserIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectAllUsers = (usersToSelect: AdminUser[]) => {
    if (selectedUserIds.size === usersToSelect.length && usersToSelect.length > 0) {
      setSelectedUserIds(new Set());
    } else {
      setSelectedUserIds(new Set(usersToSelect.map((u) => u.id)));
    }
  };

  // Update User Role, Subscription Tier, or Batch
  const handleUpdateUser = async (
    userId: string,
    field: "role" | "subscription_tier" | "batch_name" | "subscription_status",
    value: string
  ) => {
    setUserList((prev) => prev.map((u) => (u.id === userId ? { ...u, [field]: value } : u)));

    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/users/${userId}`, {
        method: "PATCH",
        headers: getAdminHeaders(),
        body: JSON.stringify({ [field]: value }),
      });
      if (res.ok) {
        const updatedUser = await res.json();
        setUserList((prev) => prev.map((u) => (u.id === userId ? updatedUser : u)));
        notifyStatus({
          type: "success",
          text: `Updated aspirant ${field.replace("_", " ")} to "${value}" successfully!`,
        });
      } else {
        await loadUsers();
      }
    } catch (err: any) {
      notifyStatus({ type: "error", text: "Failed to update user settings." });
      await loadUsers();
    }
  };

  // Manually Adjust User Mock Test Credits (Audit-Logged)
  const handleAdjustUserCredits = async (user: AdminUser) => {
    const input = prompt(
      `Adjust Mock Credits for ${user.full_name || user.email}:\nEnter positive number to add (e.g. +10) or negative to deduct (e.g. -5):`,
      "+5"
    );
    if (!input) return;
    const amount = parseInt(input, 10);
    if (isNaN(amount) || amount === 0) {
      notifyStatus({ type: "error", text: "Please enter a valid non-zero credit integer." });
      return;
    }
    const description =
      prompt(
        `Reason for ${amount > 0 ? "granting" : "deducting"} ${Math.abs(amount)} credits:`,
        "Admin manual balance adjustment"
      ) || "Admin balance adjustment";

    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/users/${user.id}/credits`, {
        method: "POST",
        headers: getAdminHeaders(),
        body: JSON.stringify({ amount, description }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to adjust credits.");
      }
      notifyStatus({
        type: "success",
        text: `Successfully ${amount > 0 ? "added" : "deducted"} ${Math.abs(amount)} credits for ${user.full_name || user.email}!`,
      });
      loadUsers();
    } catch (err: any) {
      notifyStatus({ type: "error", text: err.message || "Failed to adjust credits." });
    }
  };

  // Toggle Account Active / Suspended Status
  const handleToggleUserActive = async (user: AdminUser) => {
    const targetActive = user.is_active === false ? true : false;
    const actionText = targetActive ? "activate" : "suspend";
    if (!confirm(`Are you sure you want to ${actionText} ${user.full_name || user.email}'s account?`)) return;

    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/users/${user.id}/status`, {
        method: "PUT",
        headers: getAdminHeaders(),
        body: JSON.stringify({ is_active: targetActive }),
      });
      if (res.ok) {
        const updated: AdminUser = await res.json();
        setUserList((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
        if (inspectingUser?.id === user.id) {
          setInspectingUser(updated);
        }
        notifyStatus({
          type: "success",
          text: `Account for ${user.full_name || user.email} is now ${targetActive ? "ACTIVE" : "SUSPENDED"}.`,
        });
      } else {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Failed to ${actionText} user account.`);
      }
    } catch (err: any) {
      notifyStatus({ type: "error", text: err.message || "Failed to update account status." });
      loadUsers();
    }
  };

  // Open Aspirant Activity Inspector Modal
  const handleOpenUserInspector = async (user: AdminUser) => {
    setInspectingUser(user);
    setInspectorActivity(null);
    setIsLoadingInspector(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/users/${user.id}/activity`, {
        headers: getAdminHeaders(),
      });
      if (res.ok) {
        const data: AspirantActivityData = await res.json();
        setInspectorActivity(data);
        setInspectingUser(data.user);
      } else {
        setInspectorActivity({
          user,
          recent_attempts: [],
          recent_auth_events: (analyticsSummary?.recent_auth_events || []).filter(
            (e) => e.email.toLowerCase() === user.email.toLowerCase()
          ),
        });
      }
    } catch (err) {
      console.warn("Failed to load activity details:", err);
    } finally {
      setIsLoadingInspector(false);
    }
  };

  // Toggle Exam Publish Status: "Go Live" or "Take Down"
  const handleToggleExamPublish = async (exam: ExamListItem) => {
    const targetPublished = !exam.is_published;
    setUpdatingExamId(exam.id);

    setExamList((prev) =>
      prev.map((e) => (e.id === exam.id ? { ...e, is_published: targetPublished } : e))
    );

    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/exams/${exam.id}`, {
        method: "PUT",
        headers: getAdminHeaders(),
        body: JSON.stringify({ is_published: targetPublished }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || "Server rejected status change");
      }

      const updated: ExamListItem = await res.json();
      setExamList((prev) =>
        prev.map((e) =>
          e.id === exam.id ? { ...e, is_published: updated.is_published ?? targetPublished } : e
        )
      );

      notifyStatus({
        type: "success",
        text: targetPublished
          ? `Mock test "${exam.title_en}" is now LIVE! Students can attempt this exam.`
          : `Mock test "${exam.title_en}" has been taken down and is now in DRAFT mode.`,
      });
    } catch (err: any) {
      setExamList((prev) =>
        prev.map((e) => (e.id === exam.id ? { ...e, is_published: exam.is_published } : e))
      );
      notifyStatus({
        type: "error",
        text: err.message || "Failed to toggle exam live status.",
      });
    } finally {
      setUpdatingExamId(null);
    }
  };

  // Toggle Front Page Featured Status
  const handleToggleFeatured = async (exam: ExamListItem) => {
    const targetFeatured = !exam.is_featured;
    setUpdatingExamId(exam.id);

    setExamList((prev) =>
      prev.map((e) => (e.id === exam.id ? { ...e, is_featured: targetFeatured } : e))
    );

    try {
      const updated = await apiClient.toggleExamFeatured(exam.id, targetFeatured);
      setExamList((prev) =>
        prev.map((e) =>
          e.id === exam.id ? { ...e, is_featured: updated.is_featured ?? targetFeatured } : e
        )
      );

      notifyStatus({
        type: "success",
        text: targetFeatured
          ? `Mock test "${exam.title_en}" is now featured on the Front Page ⭐`
          : `Mock test "${exam.title_en}" removed from Front Page highlights.`,
      });
    } catch (err: any) {
      setExamList((prev) =>
        prev.map((e) => (e.id === exam.id ? { ...e, is_featured: exam.is_featured } : e))
      );
      notifyStatus({
        type: "error",
        text: err.message || "Failed to update featured status.",
      });
    } finally {
      setUpdatingExamId(null);
    }
  };

  // Delete an Exam
  const handleDeleteExam = async (examId: string, title: string) => {
    if (!confirm(`Are you sure you want to delete mock test "${title}"?`)) return;
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/exams/${examId}?force=true`, {
        method: "DELETE",
        headers: getAdminHeaders(),
      });

      if (res.ok || res.status === 204) {
        setExamList((prev) => prev.filter((e) => e.id !== examId));
        notifyStatus({ type: "success", text: `Mock test "${title}" deleted successfully.` });
        await loadExams();
      } else {
        const errData = await res.json().catch(() => ({}));
        notifyStatus({
          type: "error",
          text: errData.detail || "Server rejected exam deletion.",
        });
      }
    } catch (err: any) {
      notifyStatus({ type: "error", text: err.message || "Failed to delete exam." });
    }
  };

  // Export Questions to CSV with UTF-8 BOM
  const handleExportExamCsv = async (examId: string, title: string) => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/exams/${examId}/export-csv`, {
        headers: getAdminHeaders(),
      });
      if (!res.ok) throw new Error("Failed to export exam CSV");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeTitle = title.toLowerCase().replace(/[^a-z0-9_-]/g, "_");
      a.download = `${safeTitle}_questions.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      notifyStatus({
        type: "success",
        text: `Exported questions for "${title}" to CSV.`,
      });
    } catch (err: any) {
      notifyStatus({
        type: "error",
        text: err.message || "Failed to export CSV.",
      });
    }
  };

  // Open Full Editor for an Existing Exam
  const handleOpenExamForEdit = async (examId: string) => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/exams/${examId}`, {
        headers: getAdminHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load exam details");

      const data = await res.json();
      const exam = data.exam;
      const qRows: QuestionRow[] = data.questions.map((q: any) => ({
        question_id: q.question_id,
        statement_en: q.statement_en,
        statement_bn: q.statement_bn,
        option_a_en: q.options.find((o: any) => o.option_key === "A")?.text_en || "",
        option_a_bn: q.options.find((o: any) => o.option_key === "A")?.text_bn || "",
        option_b_en: q.options.find((o: any) => o.option_key === "B")?.text_en || "",
        option_b_bn: q.options.find((o: any) => o.option_key === "B")?.text_bn || "",
        option_c_en: q.options.find((o: any) => o.option_key === "C")?.text_en || "",
        option_c_bn: q.options.find((o: any) => o.option_key === "C")?.text_bn || "",
        option_d_en: q.options.find((o: any) => o.option_key === "D")?.text_en || "",
        option_d_bn: q.options.find((o: any) => o.option_key === "D")?.text_bn || "",
        correct_option: q.correct_option_key,
        explanation_en: q.explanation_en,
        explanation_bn: q.explanation_bn,
        difficulty: q.difficulty,
      }));

      const categorySlugs =
        exam.categories && exam.categories.length > 0
          ? exam.categories.map((c: any) => c.slug)
          : exam.category?.slug
          ? [exam.category.slug]
          : ["wbcs"];

      setSelectedExamForEdit({
        formData: {
          id: exam.id,
          title_en: exam.title_en,
          title_bn: exam.title_bn,
          category_slug: categorySlugs[0] || "wbcs",
          category_slugs: categorySlugs,
          slug: exam.slug,
          duration_minutes: exam.duration_minutes,
          total_marks: exam.total_marks,
          positive_marks_per_question: exam.positive_marks_per_question,
          negative_marks_per_question: exam.negative_marks_per_question,
          pass_percentage: exam.pass_percentage,
          is_published: exam.is_published,
          is_free: exam.is_free,
          is_featured: exam.is_featured ?? false,
          subject: exam.subject || "Math",
          chapter: exam.chapter || "Compound Interest",
          suitable_for: exam.suitable_for || ["WBPSC Clerkship"],
          is_scheduled_event: exam.is_scheduled_event ?? false,
          scheduled_start_at: exam.scheduled_start_at || null,
          scheduled_end_at: exam.scheduled_end_at || null,
          syllabus_notes: exam.syllabus_notes || null,
        },
        questions: qRows,
      });

      setEditorMode("EDIT");
    } catch (e: any) {
      notifyStatus({ type: "error", text: e.message || "Failed to load exam for editing." });
    }
  };

  const handleAdminLogout = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("admin_token");
      localStorage.removeItem("admin_role");
    }
    router.push("/admin/login");
  };

  const formatKolkataTime = (dateInput?: string | null) => {
    if (!dateInput) return "Never";
    try {
      const d = new Date(dateInput);
      if (isNaN(d.getTime())) return "Never";
      return d.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "Never";
    }
  };

  const isOnline15m = (dateStr?: string | null) => {
    if (!dateStr) return false;
    const diffMs = Date.now() - new Date(dateStr).getTime();
    return diffMs >= 0 && diffMs <= 15 * 60 * 1000;
  };

  const isActiveToday = (dateStr?: string | null) => {
    if (!dateStr) return false;
    const diffMs = Date.now() - new Date(dateStr).getTime();
    return diffMs >= 0 && diffMs <= 24 * 60 * 60 * 1000;
  };

  const filteredUsers = userList.filter((u) => {
    if (userSearchQuery.trim()) {
      const q = userSearchQuery.toLowerCase().trim();
      const matchName = u.full_name?.toLowerCase().includes(q);
      const matchEmail = u.email.toLowerCase().includes(q);
      const matchPhone = u.phone_number?.toLowerCase().includes(q);
      const matchBatch = u.batch_name?.toLowerCase().includes(q);
      if (!matchName && !matchEmail && !matchPhone && !matchBatch) {
        return false;
      }
    }

    if (userFilter === "ACTIVE_TODAY") {
      return isActiveToday(u.last_login_at);
    }
    if (userFilter === "LOW_BALANCE") {
      return (u.mock_credits ?? 25) <= 5;
    }

    return true;
  });

  const activeTodayCount = userList.filter((u) => isActiveToday(u.last_login_at)).length;
  const onlineNowCount = userList.filter((u) => isOnline15m(u.last_login_at)).length;
  const lowBalanceCount = userList.filter((u) => (u.mock_credits ?? 25) <= 5).length;

  if (!isAdminAuth) return null;

  return (
    <div className="min-h-screen bg-slate-100 pb-28 pt-4 px-3 sm:px-6 max-w-7xl mx-auto space-y-4">
      {/* Top Admin Header */}
      <div className="bg-slate-900 text-white p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-md">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Shield className="w-5 h-5 text-amber-400 shrink-0" />
            <h1 className="text-base sm:text-lg font-bold leading-snug">
              Admin Examination &amp; Operations Console
            </h1>
            <Badge variant="warning" size="sm" className="shrink-0 whitespace-nowrap">
              Staff Protected
            </Badge>
          </div>
          <p className="text-xs text-slate-400 pt-1">
            Manage mock tests, ingest questions from spreadsheets/PDFs, oversee aspirants &amp; batches
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => setIsAiSettingsModalOpen(true)}
            className="inline-flex items-center justify-center font-medium rounded-lg transition-colors px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-indigo-200 border border-slate-700 shadow-2xs cursor-pointer whitespace-nowrap"
            title="Configure AI Providers (OpenAI, Gemini, OpenRouter) and API Keys"
          >
            <Sparkles className="w-3.5 h-3.5 mr-1.5 text-indigo-300 shrink-0" />
            <span>AI Settings</span>
          </button>
          <Button size="sm" variant="danger" onClick={handleAdminLogout} className="text-xs whitespace-nowrap">
            <LogOut className="w-3.5 h-3.5 mr-1 shrink-0" />
            Logout
          </Button>
        </div>
      </div>

      {/* RENDER THE DEDICATED FULL-PAGE EDITOR WORKSPACE IF IN CREATE OR EDIT MODE */}
      {editorMode !== "CATALOG" ? (
        <AdminMockEditor
          initialData={selectedExamForEdit?.formData}
          initialQuestions={selectedExamForEdit?.questions || []}
          isEditingExisting={editorMode === "EDIT"}
          onSaveSuccess={(createdOrUpdatedExam) => {
            setEditorMode("CATALOG");
            setSelectedExamForEdit(null);
            notifyStatus({
              type: "success",
              text: `Mock test "${createdOrUpdatedExam.title_en}" saved successfully (${
                createdOrUpdatedExam.is_published ? "LIVE" : "DRAFT"
              })!`,
            });
            loadExams();
          }}
          onCancel={() => {
            setEditorMode("CATALOG");
            setSelectedExamForEdit(null);
          }}
        />
      ) : (
        <>
          {/* Main Navigation Tabs */}
          <div className="flex gap-2 border-b-2 border-slate-200 bg-white p-2 px-3 pr-8 scroll-px-3 rounded-xl shadow-xs overflow-x-auto no-scrollbar">
            <button
              onClick={() => setActiveTab("ANALYTICS")}
              className={`shrink-0 whitespace-nowrap py-2 px-4 text-xs font-black rounded-lg transition-colors flex items-center space-x-2 ${
                activeTab === "ANALYTICS"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-950 hover:bg-slate-100"
              }`}
            >
              <BarChart3 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Business Overview &amp; Analytics</span>
            </button>

            <button
              onClick={() => setActiveTab("MOCKS")}
              className={`shrink-0 whitespace-nowrap py-2 px-4 text-xs font-black rounded-lg transition-colors flex items-center space-x-2 ${
                activeTab === "MOCKS"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-950 hover:bg-slate-100"
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Mock Tests ({examList.length})</span>
            </button>

            <button
              onClick={() => setActiveTab("USERS")}
              className={`shrink-0 whitespace-nowrap py-2 px-4 text-xs font-black rounded-lg transition-colors flex items-center space-x-2 ${
                activeTab === "USERS"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-950 hover:bg-slate-100"
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Aspirants &amp; Batches ({userList.length})</span>
            </button>

            <button
              onClick={() => setActiveTab("COUPONS")}
              className={`shrink-0 whitespace-nowrap py-2 px-4 text-xs font-black rounded-lg transition-colors flex items-center space-x-2 ${
                activeTab === "COUPONS"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-950 hover:bg-slate-100"
              }`}
            >
              <Tag className="w-4 h-4 shrink-0" />
              <span>Promos &amp; Banners ({couponList.length + bannerList.length})</span>
            </button>
          </div>

          {/* Notification Banner */}
          {statusMsg && (
            <div
              className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
                statusMsg.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-red-50 border-red-200 text-red-800"
              }`}
            >
              <div className="flex items-center space-x-2">
                {statusMsg.type === "success" ? (
                  <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
                )}
                <span>{statusMsg.text}</span>
              </div>
              <button
                onClick={() => setStatusMsg(null)}
                className="p-1 hover:bg-black/5 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* TAB 0: BUSINESS OVERVIEW & ANALYTICS */}
          {activeTab === "ANALYTICS" && (
            <BusinessAnalyticsDashboard onNotify={(msg) => notifyStatus(msg)} />
          )}

          {/* TAB 1: MOCK TESTS CATALOG & QUICK CONTROLS */}
          {activeTab === "MOCKS" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
                <div className="flex items-center space-x-2">
                  <BookOpen className="w-4 h-4 text-primary-600" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Mock Tests Catalog ({examList.length})
                  </h2>
                </div>

                {/* Filters, Search & Creation Actions */}
                <div className="flex flex-col md:flex-row md:flex-wrap md:items-center gap-2.5 text-xs w-full lg:w-auto">
                  {/* Search Input */}
                  <div className="relative w-full md:w-56">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={examSearchQuery}
                      onChange={(e) => setExamSearchQuery(e.target.value)}
                      placeholder="Search mock tests..."
                      className="w-full pl-9 pr-3 py-2 text-sm md:text-xs border border-slate-300 rounded-xl bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-hidden font-medium"
                    />
                  </div>

                  {/* Filter Pills */}
                  <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl border border-slate-200 overflow-x-auto no-scrollbar w-full md:w-auto">
                    <button
                      onClick={() => setExamFilter("ALL")}
                      className={`px-3 py-1 rounded-lg font-black transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                        examFilter === "ALL"
                          ? "bg-slate-900 text-white shadow-xs"
                          : "text-slate-700 hover:text-slate-950"
                      }`}
                    >
                      All ({examList.length})
                    </button>
                    <button
                      onClick={() => setExamFilter("LIVE")}
                      className={`px-3 py-1 rounded-lg font-black transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                        examFilter === "LIVE"
                          ? "bg-emerald-700 text-white shadow-xs"
                          : "text-emerald-800 hover:bg-emerald-100"
                      }`}
                    >
                      Live ({examList.filter((e) => e.is_published).length})
                    </button>
                    <button
                      onClick={() => setExamFilter("DRAFT")}
                      className={`px-3 py-1 rounded-lg font-black transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                        examFilter === "DRAFT"
                          ? "bg-amber-600 text-white shadow-xs"
                          : "text-amber-800 hover:bg-amber-100"
                      }`}
                    >
                      Drafts ({examList.filter((e) => !e.is_published).length})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsManageCategoriesModalOpen(true)}
                    className="text-xs font-black bg-slate-100 hover:bg-slate-200 text-slate-800 border-2 border-slate-300 shadow-xs px-3.5 py-1.5 rounded-xl flex items-center space-x-1.5 transition-all cursor-pointer"
                    title="Manage and organize exam tags (WBCS, Clerkship, Police, etc.)"
                  >
                    <Tag className="w-4 h-4 text-slate-600" />
                    <span>Manage Exam Tags</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsManageTopicsModalOpen(true)}
                    className="text-xs font-black bg-slate-100 hover:bg-slate-200 text-slate-800 border-2 border-slate-300 shadow-xs px-3.5 py-1.5 rounded-xl flex items-center space-x-1.5 transition-all cursor-pointer"
                    title="Manage and organize mock test topics and chapters"
                  >
                    <Layers className="w-4 h-4 text-slate-600" />
                    <span>Manage Topics</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsPdfExtractorModalOpen(true)}
                    className="text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs px-3.5 py-1.5 rounded-xl flex items-center space-x-1.5 transition-all cursor-pointer"
                    title="Upload question paper PDF and extract bilingual MCQs using GPT-4o-mini"
                  >
                    <Sparkles className="w-4 h-4 text-indigo-200" />
                    <span>AI PDF Ingestion</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedExamForEdit(null);
                      setEditorMode("CREATE");
                    }}
                    className="text-xs font-black bg-blue-700 hover:bg-blue-800 text-white shadow-xs px-3.5 py-1.5 rounded-xl flex items-center space-x-1.5 transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Create Test</span>
                  </button>
                </div>
              </div>

              {/* Exam Cards Grid */}
              {isLoadingExams ? (
                <div className="p-12 text-center text-xs text-slate-400">
                  Loading mock tests catalog...
                </div>
              ) : examList.length === 0 ? (
                <Card className="p-8 text-center text-slate-500 text-xs space-y-3">
                  <p className="font-semibold text-slate-700">No mock tests configured yet.</p>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      setSelectedExamForEdit(null);
                      setEditorMode("CREATE");
                    }}
                    className="text-xs"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" />
                    Create Your First Mock Test
                  </Button>
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {examList
                    .filter((exam) => {
                      if (examFilter === "LIVE" && !exam.is_published) return false;
                      if (examFilter === "DRAFT" && exam.is_published) return false;
                      if (examSearchQuery.trim()) {
                        const q = examSearchQuery.toLowerCase();
                        const matchEn = exam.title_en?.toLowerCase().includes(q);
                        const matchBn = exam.title_bn?.toLowerCase().includes(q);
                        const matchSubject = exam.subject?.toLowerCase().includes(q);
                        const matchChapter = exam.chapter?.toLowerCase().includes(q);
                        return matchEn || matchBn || matchSubject || matchChapter;
                      }
                      return true;
                    })
                    .map((exam) => {
                      const allCategories =
                        exam.categories && exam.categories.length > 0
                          ? exam.categories
                          : exam.category
                          ? [exam.category]
                          : [];

                      return (
                        <Card
                          key={exam.id}
                          className={`p-5 space-y-3.5 bg-white transition-all border rounded-2xl flex flex-col justify-between ${
                            exam.is_published
                              ? "border-emerald-200 ring-1 ring-emerald-300/40 shadow-xs"
                              : "border-slate-200 shadow-2xs hover:border-slate-300"
                          }`}
                        >
                          <div className="space-y-2.5">
                            {/* Dedicated Top Meta Row: Status Badge, Live Event Badge, Featured Toggle */}
                            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                              <div className="flex items-center space-x-1.5 flex-wrap gap-1">
                                {exam.is_published ? (
                                  <span className="bg-emerald-50 text-emerald-800 border border-emerald-300 font-extrabold text-[11px] px-2.5 py-0.5 rounded-full shadow-2xs flex items-center gap-1.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                                    LIVE
                                  </span>
                                ) : (
                                  <span className="bg-slate-100 text-slate-700 border border-slate-300 font-extrabold text-[11px] px-2.5 py-0.5 rounded-full shadow-2xs flex items-center gap-1.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                                    DRAFT
                                  </span>
                                )}

                                {exam.is_scheduled_event && (
                                  <span className="bg-rose-50 text-rose-800 border border-rose-300 font-extrabold text-[11px] px-2 py-0.5 rounded-full shadow-2xs flex items-center gap-1">
                                    <Radio className="w-3 h-3 text-rose-600 animate-pulse" />
                                    LIVE EVENT
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => handleToggleFeatured(exam)}
                                disabled={updatingExamId === exam.id}
                                className={`shrink-0 px-2.5 py-1 rounded-lg border transition-all flex items-center gap-1 text-[11px] font-bold cursor-pointer ${
                                  exam.is_featured
                                    ? "bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100 shadow-2xs"
                                    : "bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                                }`}
                                title={
                                  exam.is_featured
                                    ? "Featured on Front Page (Click to unfeature)"
                                    : "Click to Feature on Front Page"
                                }
                              >
                                <Star
                                  className={`w-3.5 h-3.5 ${
                                    exam.is_featured
                                      ? "fill-amber-400 text-amber-500"
                                      : "text-slate-400"
                                  }`}
                                />
                                <span>{exam.is_featured ? "Featured" : "Feature"}</span>
                              </button>
                            </div>

                            {/* Titles */}
                            <div>
                              <h3 className="text-sm font-black text-slate-950 leading-snug">
                                {exam.title_en}
                              </h3>
                              <p className="text-xs text-slate-600 font-bengali font-bold leading-[1.68]">
                                {exam.title_bn}
                              </p>
                            </div>

                            {/* Symmetrical Single-Row Category Tags */}
                            <div className="flex items-center gap-1.5 flex-nowrap overflow-hidden text-xs">
                              {exam.subject && (
                                <span className="text-[11px] font-bold bg-blue-50 text-blue-900 border border-blue-200 px-2 py-0.5 rounded-md shrink-0">
                                  {exam.subject}
                                </span>
                              )}
                              {allCategories.slice(0, 2).map((cat) => (
                                <span
                                  key={cat.id || cat.slug}
                                  className="text-[11px] font-bold bg-slate-100 text-slate-800 border border-slate-200 px-2 py-0.5 rounded-md truncate max-w-[130px] shrink-0"
                                >
                                  {cat.name_en}
                                </span>
                              ))}
                              {allCategories.length > 2 && (
                                <span
                                  className="text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200 px-1.5 py-0.5 rounded-md shrink-0"
                                  title={allCategories.slice(2).map((c) => c.name_en).join(", ")}
                                >
                                  +{allCategories.length - 2} more
                                </span>
                              )}
                              {exam.chapter && (
                                <span className="text-[11px] text-slate-500 font-medium truncate shrink-0 ml-auto">
                                  {exam.chapter}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Exam Stats Grid */}
                          <div className="grid grid-cols-3 gap-2 text-xs text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                            <div>
                              <span className="text-[10px] text-slate-500 block font-black uppercase">
                                Questions
                              </span>
                              <strong className="text-slate-950 text-xs font-black">
                                {exam.question_count} Qs
                              </strong>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 block font-black uppercase">
                                Duration
                              </span>
                              <strong className="text-slate-950 text-xs font-black">
                                {exam.duration_minutes}m
                              </strong>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 block font-black uppercase">
                                Negative
                              </span>
                              <strong className="text-rose-700 text-xs font-black">
                                -{exam.negative_marks_per_question}
                              </strong>
                            </div>
                          </div>

                          {/* Card Action Controls */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenExamForEdit(exam.id)}
                                className="text-xs px-3 py-1.5 font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg shadow-2xs flex items-center space-x-1 transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5 mr-1" />
                                <span>Edit &amp; Ingest</span>
                              </button>

                              {exam.is_published ? (
                                <button
                                  type="button"
                                  onClick={() => handleToggleExamPublish(exam)}
                                  disabled={updatingExamId === exam.id}
                                  className="text-xs px-3 py-1.5 font-bold bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-300 hover:border-rose-300 rounded-lg shadow-2xs flex items-center space-x-1 transition-colors cursor-pointer"
                                >
                                  <ArrowDownCircle className="w-3.5 h-3.5 text-slate-500" />
                                  <span>{updatingExamId === exam.id ? "Taking Down..." : "Take Down"}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleToggleExamPublish(exam)}
                                  disabled={updatingExamId === exam.id}
                                  className="text-xs px-3.5 py-1.5 font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-xs flex items-center space-x-1 transition-colors cursor-pointer"
                                >
                                  <Sparkles className="w-3.5 h-3.5 text-emerald-200" />
                                  <span>{updatingExamId === exam.id ? "Publishing..." : "Go Live"}</span>
                                </button>
                              )}

                              {exam.is_scheduled_event && (
                                <button
                                  type="button"
                                  onClick={() => handleExportLeaderboardCsv(exam.id, exam.title_en)}
                                  className="text-xs px-2.5 py-1.5 font-bold text-amber-900 hover:text-amber-950 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg shadow-2xs flex items-center space-x-1 transition-colors cursor-pointer"
                                  title="Export ranked student leaderboard to CSV"
                                >
                                  <Trophy className="w-3.5 h-3.5 text-amber-600" />
                                  <span>Ranks</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleExportExamCsv(exam.id, exam.title_en)}
                                className="text-xs px-2.5 py-1.5 font-bold text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg shadow-2xs flex items-center space-x-1 transition-colors cursor-pointer"
                                title="Export questions to CSV"
                              >
                                <Download className="w-3.5 h-3.5 text-slate-600" />
                                <span>CSV</span>
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeleteExam(exam.id, exam.title_en)}
                              className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                              title="Delete Mock Test"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </Card>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: REGISTERED ASPIRANTS & BATCHES */}
          {activeTab === "USERS" && (
            <div className="space-y-5">
              {/* 4-Card Aspirant & Telemetry KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {/* 1. Total Aspirants */}
                <div className="bg-white border border-slate-200/90 shadow-soft rounded-2xl p-3.5 sm:p-5 space-y-1.5 sm:space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
                      Total Aspirants
                    </span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
                      <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-slate-900">
                    {analyticsSummary?.total_aspirants ?? userList.length}
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium leading-snug">
                    Registered WBPSC &amp; WBCS candidates
                  </p>
                </div>

                {/* 2. New Signups (24h / 7d) */}
                <div className="bg-white border border-slate-200/90 shadow-soft rounded-2xl p-3.5 sm:p-5 space-y-1.5 sm:space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
                      New Signups
                    </span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
                      <UserPlus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                  </div>
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    <span className="text-xl sm:text-2xl font-black text-slate-900">
                      +{analyticsSummary?.signups_last_24h ?? 0}
                    </span>
                    <span className="text-[10px] sm:text-xs font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full whitespace-nowrap">
                      {analyticsSummary?.signups_last_7d ?? 0} in 7d
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium leading-snug">
                    Auto-granted 25 free tests
                  </p>
                </div>

                {/* 3. Tests Completed */}
                <div className="bg-white border border-slate-200/90 shadow-soft rounded-2xl p-3.5 sm:p-5 space-y-1.5 sm:space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
                      Tests Completed
                    </span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                  </div>
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    <span className="text-xl sm:text-2xl font-black text-slate-900">
                      {analyticsSummary?.total_attempts_submitted ?? 0}
                    </span>
                    <span className="text-[10px] sm:text-xs font-bold text-blue-700 bg-blue-100/80 px-2 py-0.5 rounded-full whitespace-nowrap">
                      +{analyticsSummary?.attempts_last_24h ?? 0} in 24h
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium leading-snug">
                    Submitted test attempts
                  </p>
                </div>

                {/* 4. Failed Logins (24h) */}
                <div className="bg-white border border-slate-200/90 shadow-soft rounded-2xl p-3.5 sm:p-5 space-y-1.5 sm:space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
                      Failed Logins (24H)
                    </span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                      <ShieldAlert className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                  </div>
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    <span className={`text-xl sm:text-2xl font-black ${
                      (analyticsSummary?.failed_logins_last_24h ?? 0) > 0 ? "text-rose-600" : "text-slate-900"
                    }`}>
                      {analyticsSummary?.failed_logins_last_24h ?? 0}
                    </span>
                    <span className={`text-[10px] sm:text-xs font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                      (analyticsSummary?.failed_logins_last_24h ?? 0) === 0
                        ? "text-emerald-700 bg-emerald-100/80"
                        : "text-rose-700 bg-rose-100/80"
                    }`}>
                      {(analyticsSummary?.failed_logins_last_24h ?? 0) === 0 ? "Normal" : "Friction Detected"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium leading-snug">
                    Real-time auth friction
                  </p>
                </div>
              </div>

              {/* Main Aspirants & Cohorts Card */}
              <Card className="p-4 sm:p-6 space-y-4 bg-white rounded-2xl border border-slate-200 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Aspirants &amp; Cohort Management ({filteredUsers.length} of {userList.length} Aspirants)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Oversee student subscriptions, batch allocations, login telemetry, and test balance.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      loadUsers();
                      loadAnalyticsSummary();
                    }}
                    disabled={isLoadingUsers || isLoadingAnalytics}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg text-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${isLoadingUsers || isLoadingAnalytics ? "animate-spin" : ""}`} />
                    <span>Refresh Data</span>
                  </button>
                </div>

                {/* Search & Filter Bar */}
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pt-1">
                  <div className="relative w-full md:flex-1 md:max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Search by name, email, phone, or batch..."
                      value={userSearchQuery}
                      onChange={(e) => setUserSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600 outline-none transition-all"
                    />
                  </div>

                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar w-full md:w-auto text-xs">
                    <button
                      type="button"
                      onClick={() => setUserFilter("ALL")}
                      className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                        userFilter === "ALL"
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                      }`}
                    >
                      All ({userList.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setUserFilter("ACTIVE_TODAY")}
                      className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer flex items-center gap-1 shrink-0 whitespace-nowrap ${
                        userFilter === "ACTIVE_TODAY"
                          ? "bg-emerald-700 text-white"
                          : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200"
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                      <span>Active Today ({activeTodayCount})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setUserFilter("LOW_BALANCE")}
                      className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                        userFilter === "LOW_BALANCE"
                          ? "bg-amber-700 text-white"
                          : "bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200"
                      }`}
                    >
                      Low Balance ≤ 5 ({lowBalanceCount})
                    </button>
                  </div>
                </div>

                {/* Bulk Batch Assignment Bar */}
                {selectedUserIds.size > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-indigo-50 border border-indigo-200 rounded-xl animate-in fade-in duration-150">
                    <div className="flex items-center space-x-2">
                      <span className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs font-black">
                        {selectedUserIds.size}
                      </span>
                      <span className="text-xs font-bold text-indigo-950">
                        {selectedUserIds.size === 1 ? "1 aspirant selected" : `${selectedUserIds.size} aspirants selected`}
                      </span>
                    </div>

                    <div className="flex items-center space-x-2 flex-wrap">
                      <input
                        type="text"
                        placeholder="e.g. WBCS 2026 Achievers"
                        value={bulkBatchName}
                        onChange={(e) => setBulkBatchName(e.target.value)}
                        className="px-3 py-1.5 text-xs bg-white border border-indigo-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-600 w-52"
                      />
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={handleBulkAssignBatch}
                        disabled={isAssigningBulkBatch || !bulkBatchName.trim()}
                        className="text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
                      >
                        <UserCheck className="w-3.5 h-3.5 mr-1" />
                        <span>{isAssigningBulkBatch ? "Assigning..." : "Assign Batch"}</span>
                      </Button>
                      <button
                        type="button"
                        onClick={() => setSelectedUserIds(new Set())}
                        className="text-xs text-slate-500 hover:text-slate-800 px-2 py-1 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}

                {isLoadingUsers ? (
                  <div className="p-8 text-center text-xs text-slate-400">Loading aspirants and telemetry...</div>
                ) : filteredUsers.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    No aspirants match your search criteria.
                  </div>
                ) : (
                  <>
                    {/* Mobile Stacked Aspirant Cards (< md) */}
                    <div className="md:hidden space-y-3">
                      {filteredUsers.map((user) => (
                        <div
                          key={user.id}
                          className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={selectedUserIds.has(user.id)}
                                onChange={() => toggleSelectUser(user.id)}
                                className="rounded text-indigo-600 cursor-pointer mt-1 shrink-0"
                                aria-label={`Select ${user.full_name || user.email}`}
                              />
                              <div className="min-w-0">
                                <span className="font-bold text-slate-900 text-sm block truncate">
                                  {user.full_name || "Aspirant"}
                                </span>
                                <span className="text-slate-500 text-xs block truncate">
                                  {user.email}
                                </span>
                              </div>
                            </div>

                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 ${
                                user.is_active !== false
                                  ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                  : "bg-rose-100 text-rose-800 border border-rose-300"
                              }`}
                            >
                              {user.is_active !== false ? "Active" : "Suspended"}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 font-semibold truncate max-w-full">
                              {user.batch_name || "General 2025 Aspirant Batch"}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold">
                              {user.subscription_tier}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 font-bold inline-flex items-center gap-1">
                              <Coins className="w-3 h-3 text-amber-500" />
                              <span>{user.mock_credits ?? 25} left</span>
                            </span>
                            {user.phone_number && (
                              <a
                                href={`tel:${user.phone_number}`}
                                className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold inline-flex items-center gap-1"
                              >
                                <Phone className="w-3 h-3" />
                                <span>{user.phone_number}</span>
                              </a>
                            )}
                          </div>

                          <div className="grid grid-cols-1 xs:grid-cols-3 gap-2 pt-2 border-t border-slate-200/80">
                            <button
                              type="button"
                              onClick={() => {
                                const nextBatch = window.prompt(
                                  `Assign batch for ${user.full_name || user.email}:`,
                                  user.batch_name || "General 2025 Aspirant Batch"
                                );
                                if (nextBatch !== null && nextBatch.trim()) {
                                  handleUpdateUser(user.id, "batch_name", nextBatch.trim());
                                }
                              }}
                              className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Assign Batch
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleUserActive(user)}
                              className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                                user.is_active !== false
                                  ? "bg-white text-rose-700 hover:bg-rose-50 border-rose-300"
                                  : "bg-white text-emerald-700 hover:bg-emerald-50 border-emerald-300"
                              }`}
                            >
                              {user.is_active !== false ? "Suspend" : "Activate"}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenUserInspector(user)}
                              className="min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5 shrink-0" />
                              <span>View Activity</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Aspirants Table (md+) */}
                    <div className="hidden md:block w-full overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full min-w-[960px] text-left text-xs border-collapse">
                      <thead className="bg-slate-100 font-bold text-slate-700 border-b border-slate-200">
                        <tr>
                          <th className="p-3 w-8 text-center">
                            <input
                              type="checkbox"
                              checked={selectedUserIds.size === filteredUsers.length && filteredUsers.length > 0}
                              onChange={() => toggleSelectAllUsers(filteredUsers)}
                              className="rounded text-indigo-600 cursor-pointer"
                              title="Select / deselect all"
                            />
                          </th>
                          <th className="p-3">Aspirant / Email</th>
                          <th className="p-3">Phone (Lead)</th>
                          <th className="p-3">Last Login (IST)</th>
                          <th className="p-3 text-center">Tests Taken</th>
                          <th className="p-3 text-center">Avg Accuracy</th>
                          <th className="p-3 text-center">Free Tests Left</th>
                          <th className="p-3">Role</th>
                          <th className="p-3">Subscription Tier</th>
                          <th className="p-3">Assigned Batch</th>
                          <th className="p-3">Account Status</th>
                          <th className="p-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredUsers.map((user) => (
                          <tr key={user.id} className="hover:bg-slate-50">
                            <td className="p-3 w-8 text-center">
                              <input
                                type="checkbox"
                                checked={selectedUserIds.has(user.id)}
                                onChange={() => toggleSelectUser(user.id)}
                                className="rounded text-indigo-600 cursor-pointer"
                              />
                            </td>
                            <td className="p-3">
                              <span className="font-bold text-slate-900 block">
                                {user.full_name || "Aspirant"}
                              </span>
                              <span className="text-slate-500 text-[11px]">{user.email}</span>
                            </td>

                            <td className="p-3 whitespace-nowrap">
                              {user.phone_number ? (
                                <a
                                  href={`tel:${user.phone_number}`}
                                  className="inline-flex items-center gap-1.5 font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-md text-xs transition-colors"
                                >
                                  <Phone className="w-3 h-3 text-slate-500" />
                                  <span>{user.phone_number}</span>
                                </a>
                              ) : (
                                <span className="text-slate-400 text-xs italic">—</span>
                              )}
                            </td>

                            <td className="p-3 whitespace-nowrap">
                              <div className="space-y-1">
                                {isOnline15m(user.last_login_at) ? (
                                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    <span>Online (&lt;15m)</span>
                                  </span>
                                ) : isActiveToday(user.last_login_at) ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    Active Today (24h)
                                  </span>
                                ) : null}
                                <div className="text-slate-600 text-[11px] font-medium">
                                  {formatKolkataTime(user.last_login_at)}
                                </div>
                              </div>
                            </td>

                            <td className="p-3 text-center font-bold text-slate-700">
                              {user.attempt_count}
                            </td>

                            <td className="p-3 text-center">
                              {user.avg_accuracy_pct != null ? (
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full font-bold text-[11px] ${
                                  user.avg_accuracy_pct >= 60
                                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                    : "bg-slate-100 text-slate-700"
                                }`}>
                                  {user.avg_accuracy_pct}%
                                </span>
                              ) : (
                                <span className="text-slate-400 text-xs italic">—</span>
                              )}
                            </td>

                            <td className="p-3 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <span className={`inline-flex items-center gap-1 font-extrabold px-2.5 py-0.5 rounded-full text-xs border ${
                                  (user.mock_credits ?? 25) <= 5
                                    ? "text-rose-800 bg-rose-50 border-rose-200"
                                    : "text-amber-800 bg-amber-50 border-amber-200"
                                }`}>
                                  <Coins className="w-3 h-3 text-amber-500" />
                                  <span>{user.mock_credits ?? 25}</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustUserCredits(user)}
                                  className="px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 hover:text-white hover:bg-indigo-600 border border-indigo-300 rounded transition-colors cursor-pointer"
                                  title="Adjust mock test credits"
                                >
                                  ± Adjust
                                </button>
                              </div>
                            </td>

                            <td className="p-3">
                              <select
                                value={user.role}
                                onChange={(e) => handleUpdateUser(user.id, "role", e.target.value)}
                                className="px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                              >
                                <option value="STUDENT">STUDENT</option>
                                <option value="ADMIN">ADMIN</option>
                                <option value="MODERATOR">MODERATOR</option>
                              </select>
                            </td>

                            <td className="p-3">
                              <select
                                value={user.subscription_tier}
                                onChange={(e) =>
                                  handleUpdateUser(user.id, "subscription_tier", e.target.value)
                                }
                                className="px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white font-semibold"
                              >
                                <option value="FREE">FREE</option>
                                <option value="PRO">PRO</option>
                                <option value="PREMIUM">PREMIUM</option>
                              </select>
                            </td>

                            <td className="p-3">
                              <input
                                type="text"
                                defaultValue={user.batch_name || "General 2025 Aspirant Batch"}
                                onBlur={(e) =>
                                  handleUpdateUser(user.id, "batch_name", e.target.value)
                                }
                                className="px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white w-44"
                              />
                            </td>

                            <td className="p-3 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                    user.is_active !== false
                                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                      : "bg-rose-100 text-rose-800 border border-rose-300"
                                  }`}
                                >
                                  {user.is_active !== false ? "Active" : "Suspended"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleToggleUserActive(user)}
                                  className={`px-2 py-0.5 text-[10px] font-bold rounded border transition-colors cursor-pointer ${
                                    user.is_active !== false
                                      ? "text-rose-700 hover:text-white hover:bg-rose-600 border-rose-300"
                                      : "text-emerald-700 hover:text-white hover:bg-emerald-600 border-emerald-300"
                                  }`}
                                >
                                  {user.is_active !== false ? "Suspend" : "Activate"}
                                </button>
                              </div>
                            </td>

                            <td className="p-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleOpenUserInspector(user)}
                                className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs rounded-lg inline-flex items-center gap-1 transition-colors cursor-pointer"
                                title="Inspect user activity, submitted exams, and auth events"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>View Activity</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    </div>
                  </>
                )}
              </Card>

              {/* Collapsible Recent Auth & Login Attempts Log Panel */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
                <button
                  type="button"
                  onClick={() => setIsAuthEventsExpanded(!isAuthEventsExpanded)}
                  className="w-full px-4 sm:px-5 py-3.5 bg-slate-50 hover:bg-slate-100 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <Activity className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wider leading-snug">
                      Recent Auth &amp; Login Attempts{" "}
                      <span className="hidden sm:inline">(Real-Time Telemetry)</span>
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 whitespace-nowrap shrink-0">
                      {analyticsSummary?.recent_auth_events?.length ?? 0} Events
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-slate-500 text-xs font-medium whitespace-nowrap shrink-0">
                    <span>{isAuthEventsExpanded ? "Hide Logs" : "View Logs"}</span>
                    {isAuthEventsExpanded ? (
                      <ChevronUp className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    )}
                  </div>
                </button>

                {isAuthEventsExpanded && (
                  <div className="p-4 border-t border-slate-200 overflow-x-auto space-y-3">
                    {/* Filter Pills for Telemetry Events */}
                    <div className="flex flex-wrap items-center gap-2 pb-1">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1">
                        Filter Events:
                      </span>
                      <button
                        type="button"
                        onClick={() => setAuthEventFilter("ALL")}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          authEventFilter === "ALL"
                            ? "bg-slate-900 text-white"
                            : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                        }`}
                      >
                        All ({analyticsSummary?.recent_auth_events?.length ?? 0})
                      </button>
                      <button
                        type="button"
                        onClick={() => setAuthEventFilter("LOGIN_SUCCESS")}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          authEventFilter === "LOGIN_SUCCESS"
                            ? "bg-emerald-700 text-white"
                            : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200"
                        }`}
                      >
                        ✓ Login Success (
                        {
                          (analyticsSummary?.recent_auth_events || []).filter(
                            (e) => e.event_type === "LOGIN_SUCCESS"
                          ).length
                        }
                        )
                      </button>
                      <button
                        type="button"
                        onClick={() => setAuthEventFilter("LOGIN_FAILED")}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          authEventFilter === "LOGIN_FAILED"
                            ? "bg-rose-700 text-white"
                            : "bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200"
                        }`}
                      >
                        ✕ Login Failed (
                        {
                          (analyticsSummary?.recent_auth_events || []).filter(
                            (e) => e.event_type === "LOGIN_FAILED"
                          ).length
                        }
                        )
                      </button>
                      <button
                        type="button"
                        onClick={() => setAuthEventFilter("SIGNUP_SUCCESS")}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          authEventFilter === "SIGNUP_SUCCESS"
                            ? "bg-indigo-700 text-white"
                            : "bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200"
                        }`}
                      >
                        🎁 Signups (
                        {
                          (analyticsSummary?.recent_auth_events || []).filter(
                            (e) => e.event_type === "SIGNUP_SUCCESS"
                          ).length
                        }
                        )
                      </button>
                    </div>

                    {(!analyticsSummary?.recent_auth_events ||
                      analyticsSummary.recent_auth_events.length === 0) ? (
                      <p className="text-xs text-slate-400 p-4 text-center">
                        No recent authentication events recorded.
                      </p>
                    ) : (
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-slate-100 font-bold text-slate-700 border-b border-slate-200">
                          <tr>
                            <th className="p-2.5">Event</th>
                            <th className="p-2.5">Aspirant Email</th>
                            <th className="p-2.5">IP Address</th>
                            <th className="p-2.5">Failure Reason</th>
                            <th className="p-2.5">Timestamp (IST)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(analyticsSummary.recent_auth_events || [])
                            .filter((ev) => {
                              if (authEventFilter === "ALL") return true;
                              return ev.event_type === authEventFilter;
                            })
                            .map((ev) => (
                              <tr key={ev.id} className="hover:bg-slate-50/80">
                                <td className="p-2.5 whitespace-nowrap">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                      ev.event_type === "LOGIN_SUCCESS"
                                        ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                        : ev.event_type === "LOGIN_FAILED"
                                        ? "bg-rose-100 text-rose-800 border border-rose-300 animate-pulse"
                                        : "bg-indigo-100 text-indigo-800 border border-indigo-300"
                                    }`}
                                  >
                                    {ev.event_type}
                                  </span>
                                </td>
                                <td className="p-2.5 font-mono text-[11px] text-slate-900">
                                  {ev.email}
                                </td>
                                <td className="p-2.5 font-mono text-[11px] text-slate-500">
                                  {ev.ip_address || "—"}
                                </td>
                                <td className="p-2.5">
                                  {ev.failure_reason ? (
                                    <span className="text-rose-700 font-semibold bg-rose-50 px-2 py-0.5 rounded border border-rose-200 text-[10px]">
                                      {ev.failure_reason}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 text-xs">—</span>
                                  )}
                                </td>
                                <td className="p-2.5 text-slate-600 whitespace-nowrap text-[11px]">
                                  {formatKolkataTime(ev.created_at)}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PROMOTIONS (COUPONS & ANNOUNCEMENT BANNERS) */}
          {activeTab === "COUPONS" && (
            <div className="space-y-4">
              {/* Sub-Tab Navigation */}
              <div className="flex flex-col sm:grid sm:grid-cols-3 gap-2.5 border-b border-slate-200 pb-3">
                <button
                  type="button"
                  onClick={() => setPromoTab("COUPONS")}
                  className={`flex items-center justify-between sm:justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    promoTab === "COUPONS"
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Tag className="w-4 h-4 shrink-0" />
                    <span className="truncate">Promo Coupons &amp; Vouchers</span>
                  </span>
                  <span className="text-xs font-bold opacity-85 shrink-0">({couponList.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPromoTab("BANNERS")}
                  className={`flex items-center justify-between sm:justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    promoTab === "BANNERS"
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Megaphone className="w-4 h-4 shrink-0" />
                    <span className="truncate">Homepage Announcement Banners</span>
                  </span>
                  <span className="text-xs font-bold opacity-85 shrink-0">({bannerList.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPromoTab("PLANS");
                    loadSubscriptionPlans();
                  }}
                  className={`flex items-center justify-between sm:justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    promoTab === "PLANS"
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Coins className="w-4 h-4 shrink-0" />
                    <span className="truncate">Subscription Plans &amp; Pricing</span>
                  </span>
                  <span className="text-xs font-bold opacity-85 shrink-0">
                    ({subscriptionPlans.length || 3})
                  </span>
                </button>
              </div>

              {promoTab === "COUPONS" && (
                <Card className="p-6 space-y-4 bg-white rounded-2xl border border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center space-x-2">
                        <Tag className="w-5 h-5 text-indigo-600" />
                        <h2 className="text-sm font-bold text-slate-900">
                          Promotional Coupons &amp; Credit Vouchers ({couponList.length})
                        </h2>
                      </div>
                      <p className="text-xs text-slate-500 pt-0.5">
                        Generate discount codes and free mock credit vouchers for student acquisition campaigns
                      </p>
                    </div>

                    <div className="flex items-center space-x-2">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => setIsCreateCouponModalOpen(true)}
                        className="text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        Create New Coupon
                      </Button>
                    </div>
                  </div>

                  {/* Summary Stats */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-600">Total Coupons</span>
                      <span className="text-base font-black text-slate-900">{couponList.length}</span>
                    </div>
                    <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-800">Active Coupons</span>
                      <span className="text-base font-black text-emerald-700">
                        {couponList.filter((c) => c.is_active).length}
                      </span>
                    </div>
                    <div className="bg-indigo-50 border border-indigo-200 p-3 rounded-xl flex items-center justify-between">
                      <span className="text-xs font-bold text-indigo-800">Total Redemptions</span>
                      <span className="text-base font-black text-indigo-700">
                        {couponList.reduce((acc, c) => acc + (c.times_used || 0), 0)}
                      </span>
                    </div>
                  </div>

                  {isLoadingCoupons ? (
                    <div className="py-12 text-center text-xs text-slate-500">
                      Loading promotional coupons...
                    </div>
                  ) : couponList.length === 0 ? (
                    <div className="py-12 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 space-y-3">
                      <Tag className="w-8 h-8 text-slate-400 mx-auto" />
                      <p className="text-xs font-bold text-slate-600">No promotional coupons created yet</p>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => setIsCreateCouponModalOpen(true)}
                        className="text-xs font-bold bg-indigo-600 hover:bg-indigo-700"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        Create First Coupon
                      </Button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[10px]">
                          <tr>
                            <th className="p-3">Coupon Code</th>
                            <th className="p-3">Description</th>
                            <th className="p-3">Benefit</th>
                            <th className="p-3 text-center">Redemptions</th>
                            <th className="p-3">Valid Until</th>
                            <th className="p-3 text-center">Status</th>
                            <th className="p-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {couponList.map((c) => (
                            <tr key={c.id} className="hover:bg-slate-50/50 transition-colors">
                              <td className="p-3">
                                <span className="font-mono font-extrabold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-md border border-indigo-200 text-xs">
                                  {c.code}
                                </span>
                              </td>
                              <td className="p-3 text-slate-600 max-w-xs truncate">
                                {c.description || "—"}
                              </td>
                              <td className="p-3">
                                {c.discount_type === "FREE_CREDITS" ? (
                                  <Badge variant="warning" size="sm" className="font-bold">
                                    +{c.credit_bonus} Free Credits
                                  </Badge>
                                ) : c.discount_type === "PERCENTAGE" ? (
                                  <Badge variant="info" size="sm" className="font-bold">
                                    {c.discount_value}% Discount
                                  </Badge>
                                ) : (
                                  <Badge variant="info" size="sm" className="font-bold">
                                    ₹{c.discount_value} Flat Off
                                  </Badge>
                                )}
                              </td>
                              <td className="p-3 text-center font-bold text-slate-700">
                                {c.times_used} / {c.usage_limit_total ? c.usage_limit_total : "∞"}
                              </td>
                              <td className="p-3 text-slate-500 whitespace-nowrap text-[11px]">
                                {new Date(c.valid_until).toLocaleDateString("en-IN", {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                  timeZone: "Asia/Kolkata",
                                })}
                              </td>
                              <td className="p-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleToggleCouponActive(c.id, c.is_active)}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer border transition-colors ${
                                    c.is_active
                                      ? "bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200"
                                      : "bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200"
                                  }`}
                                  title="Click to toggle status"
                                >
                                  {c.is_active ? "ACTIVE" : "INACTIVE"}
                                </button>
                              </td>
                              <td className="p-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCoupon(c.id, c.code)}
                                  className="text-slate-400 hover:text-red-600 transition-colors p-1"
                                  title="Delete/disable coupon"
                                >
                                  <Trash2 className="w-4 h-4 inline" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              )}

              {promoTab === "BANNERS" && (
                <Card className="p-6 space-y-4 bg-white rounded-2xl border border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center space-x-2">
                        <Megaphone className="w-5 h-5 text-indigo-600" />
                        <h2 className="text-sm font-bold text-slate-900">
                          Homepage &amp; Catalog Announcement Banners ({bannerList.length})
                        </h2>
                      </div>
                      <p className="text-xs text-slate-500 pt-0.5">
                        Promote live exams, flash sales, discount coupons, or platform news across top ribbons
                      </p>
                    </div>

                    <div className="flex items-center space-x-2">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => setIsCreateBannerModalOpen(true)}
                        className="text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        Create New Banner
                      </Button>
                    </div>
                  </div>

                  {/* Summary Stats */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-600">Total Banners</span>
                      <span className="text-base font-black text-slate-900">{bannerList.length}</span>
                    </div>
                    <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-800">Active Banners</span>
                      <span className="text-base font-black text-emerald-700">
                        {bannerList.filter((b) => b.is_active).length}
                      </span>
                    </div>
                    <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-800">Target Locations</span>
                      <span className="text-base font-black text-amber-700">Home &bull; Catalog &bull; All</span>
                    </div>
                  </div>

                  {isLoadingBanners ? (
                    <div className="py-12 text-center text-xs text-slate-500">
                      Loading announcement banners...
                    </div>
                  ) : bannerList.length === 0 ? (
                    <div className="py-12 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 space-y-3">
                      <Megaphone className="w-8 h-8 text-slate-400 mx-auto" />
                      <p className="text-xs font-bold text-slate-600">No announcement banners created yet</p>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => setIsCreateBannerModalOpen(true)}
                        className="text-xs font-bold bg-indigo-600 hover:bg-indigo-700"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        Create First Banner
                      </Button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[10px]">
                          <tr>
                            <th className="p-3">Banner Title</th>
                            <th className="p-3">English Message</th>
                            <th className="p-3">Type &amp; Style</th>
                            <th className="p-3">Target &amp; CTA</th>
                            <th className="p-3">Valid Window</th>
                            <th className="p-3 text-center">Status</th>
                            <th className="p-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {bannerList.map((b) => (
                            <tr key={b.id} className="hover:bg-slate-50/50 transition-colors">
                              <td className="p-3">
                                <span className="font-bold text-slate-900 block">{b.title}</span>
                                {b.coupon_code && (
                                  <span className="font-mono text-[10px] text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200 inline-block mt-0.5 font-bold">
                                    Code: {b.coupon_code}
                                  </span>
                                )}
                              </td>
                              <td className="p-3 text-slate-600 max-w-xs truncate" title={b.message_en}>
                                {b.message_en}
                              </td>
                              <td className="p-3 whitespace-nowrap">
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-800 mr-1.5">
                                  {b.banner_type}
                                </span>
                                {b.discount_percent && b.discount_percent > 0 ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-black bg-amber-100 text-amber-800 mr-1.5">
                                    {b.discount_percent}% OFF
                                  </span>
                                ) : null}
                                <span className="text-[10px] font-mono text-slate-500">
                                  {b.theme_style}
                                </span>
                              </td>
                              <td className="p-3 text-[11px] text-slate-600">
                                <div className="font-medium text-slate-800">{b.page_target}</div>
                                {b.cta_link && (
                                  <a
                                    href={b.cta_link}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-indigo-600 hover:underline text-[10px] inline-flex items-center gap-0.5 font-semibold"
                                  >
                                    <span>{b.cta_text_en}</span>
                                    <span>&rarr;</span>
                                  </a>
                                )}
                              </td>
                              <td className="p-3 text-slate-500 whitespace-nowrap text-[11px]">
                                <div>
                                  {new Date(b.starts_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })} &ndash; {new Date(b.ends_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
                                </div>
                                <div className="text-[10px] text-slate-400">Priority: {b.priority}</div>
                              </td>
                              <td className="p-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleToggleBannerActive(b.id, b.is_active)}
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer border transition-colors ${
                                    b.is_active
                                      ? "bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200"
                                      : "bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200"
                                  }`}
                                  title="Click to toggle status"
                                >
                                  {b.is_active ? "ACTIVE" : "INACTIVE"}
                                </button>
                              </td>
                              <td className="p-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteBanner(b.id, b.title)}
                                  className="text-slate-400 hover:text-red-600 transition-colors p-1 cursor-pointer"
                                  title="Delete banner"
                                >
                                  <Trash2 className="w-4 h-4 inline" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              )}

              {promoTab === "PLANS" && (
                <Card className="p-6 space-y-5 bg-white rounded-2xl border border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center space-x-2">
                        <Coins className="w-5 h-5 text-indigo-600" />
                        <h2 className="text-sm font-bold text-slate-900">
                          Subscription Plans &amp; Pricing Control
                        </h2>
                      </div>
                      <p className="text-xs text-slate-500 pt-0.5">
                        Configure base prices (₹) for Monthly Pro and Annual Pass. Active sale banners automatically slash these base prices on /pricing and checkout.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {activeSaleDiscountPct > 0 && (
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black bg-rose-100 text-rose-800 border border-rose-200">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Active Sale: {activeSaleDiscountPct}% OFF</span>
                        </span>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={loadSubscriptionPlans}
                        className="text-xs font-bold"
                      >
                        <RotateCcw className="w-3.5 h-3.5 mr-1" />
                        Refresh
                      </Button>
                    </div>
                  </div>

                  {isLoadingPlans ? (
                    <div className="py-12 text-center text-xs text-slate-500">
                      Loading subscription plan catalog...
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {subscriptionPlans.map((plan) => {
                        const isFreePlan = plan.plan_code === "FREE_STARTER";
                        const draftPriceNum = parseInt(
                          planDraftPrices[plan.plan_code] ?? String(plan.base_price_inr),
                          10
                        );
                        const validDraftPrice = Number.isNaN(draftPriceNum) ? 0 : Math.max(0, draftPriceNum);
                        const previewSalePrice =
                          !isFreePlan && activeSaleDiscountPct > 0
                            ? Math.round(validDraftPrice * (1 - activeSaleDiscountPct / 100))
                            : validDraftPrice;

                        return (
                          <div
                            key={plan.plan_code}
                            className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between space-y-4"
                          >
                            <div className="space-y-3">
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <span className="text-[10px] font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                                    {plan.plan_code}
                                  </span>
                                  <h3 className="text-sm font-extrabold text-slate-900 mt-1.5">
                                    {plan.name_en}
                                  </h3>
                                </div>
                                <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={planDraftActive[plan.plan_code] ?? plan.is_active}
                                    onChange={(e) =>
                                      setPlanDraftActive((prev) => ({
                                        ...prev,
                                        [plan.plan_code]: e.target.checked,
                                      }))
                                    }
                                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                                  />
                                  <span>Active</span>
                                </label>
                              </div>

                              <div>
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                  Base Price (INR ₹)
                                </label>
                                <input
                                  type="number"
                                  min={isFreePlan ? 0 : 1}
                                  max={isFreePlan ? 0 : 100000}
                                  disabled={isFreePlan}
                                  value={planDraftPrices[plan.plan_code] ?? String(plan.base_price_inr)}
                                  onChange={(e) =>
                                    setPlanDraftPrices((prev) => ({
                                      ...prev,
                                      [plan.plan_code]: e.target.value,
                                    }))
                                  }
                                  className={`w-full text-sm font-black p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none ${
                                    isFreePlan
                                      ? "bg-slate-100 text-slate-500 cursor-not-allowed"
                                      : "bg-white"
                                  }`}
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                  Tagline (English)
                                </label>
                                <input
                                  type="text"
                                  value={planDraftTaglinesEn[plan.plan_code] ?? plan.tagline_en}
                                  onChange={(e) =>
                                    setPlanDraftTaglinesEn((prev) => ({
                                      ...prev,
                                      [plan.plan_code]: e.target.value,
                                    }))
                                  }
                                  className="w-full text-xs font-medium p-2 rounded-lg border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                  Tagline (বাংলা)
                                </label>
                                <input
                                  type="text"
                                  value={planDraftTaglinesBn[plan.plan_code] ?? (plan.tagline_bn || "")}
                                  onChange={(e) =>
                                    setPlanDraftTaglinesBn((prev) => ({
                                      ...prev,
                                      [plan.plan_code]: e.target.value,
                                    }))
                                  }
                                  className="w-full text-xs font-bengali p-2 rounded-lg border border-slate-300 bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                                />
                              </div>

                              {/* Live Final Price Preview */}
                              <div className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between text-xs">
                                <span className="text-slate-500 font-medium">Live /pricing price:</span>
                                <span className="font-black text-slate-900">
                                  {!isFreePlan && activeSaleDiscountPct > 0 ? (
                                    <span className="flex items-center gap-1.5">
                                      <span className="line-through text-slate-400 font-semibold">
                                        ₹{validDraftPrice}
                                      </span>
                                      <span className="text-rose-700">₹{previewSalePrice}</span>
                                    </span>
                                  ) : (
                                    `₹${validDraftPrice}`
                                  )}
                                </span>
                              </div>
                            </div>

                            <Button
                              size="sm"
                              variant="primary"
                              disabled={savingPlanCode === plan.plan_code}
                              onClick={() => handleSaveSubscriptionPlan(plan)}
                              className="w-full text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
                            >
                              {savingPlanCode === plan.plan_code ? "Saving..." : "Save Changes"}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
              )}
            </div>
          )}
        </>
      )}

      {/* Aspirant Activity & Telemetry Inspector Drawer / Modal */}
      {inspectingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-lg shadow-xs">
                  {(inspectingUser.full_name || inspectingUser.email || "U")
                    .charAt(0)
                    .toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="text-base font-black text-slate-900">
                      {inspectingUser.full_name || "Aspirant"}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        inspectingUser.is_active !== false
                          ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                          : "bg-rose-100 text-rose-800 border border-rose-300"
                      }`}
                    >
                      {inspectingUser.is_active !== false ? "Active Account" : "Suspended"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                      {inspectingUser.role}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-mono">{inspectingUser.email}</p>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => handleToggleUserActive(inspectingUser)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer flex items-center gap-1.5 ${
                    inspectingUser.is_active !== false
                      ? "bg-rose-50 text-rose-700 hover:bg-rose-100 border-rose-300"
                      : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-300"
                  }`}
                >
                  {inspectingUser.is_active !== false ? (
                    <>
                      <UserX className="w-3.5 h-3.5" />
                      <span>Suspend Account</span>
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Activate Account</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInspectingUser(null);
                    setInspectorActivity(null);
                  }}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6">
              {/* KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Remaining Balance
                  </span>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-lg font-black text-amber-700">
                      {inspectingUser.mock_credits ?? 25} Mocks
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAdjustUserCredits(inspectingUser)}
                      className="px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-300 rounded cursor-pointer"
                    >
                      ± Adjust
                    </button>
                  </div>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Tests Attempted
                  </span>
                  <span className="text-lg font-black text-slate-900 mt-1 block">
                    {inspectingUser.attempt_count}
                  </span>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Avg Accuracy
                  </span>
                  <span
                    className={`text-lg font-black mt-1 block ${
                      (inspectingUser.avg_accuracy_pct ?? 0) >= 60
                        ? "text-emerald-700"
                        : "text-slate-800"
                    }`}
                  >
                    {inspectingUser.avg_accuracy_pct != null
                      ? `${inspectingUser.avg_accuracy_pct}%`
                      : "—"}
                  </span>
                </div>

                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Last Login (IST)
                  </span>
                  <span className="text-xs font-bold text-slate-800 mt-1 block truncate">
                    {inspectingUser.last_login_at
                      ? formatKolkataTime(inspectingUser.last_login_at)
                      : "Never"}
                  </span>
                </div>
              </div>

              {/* User Metadata Overview */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <span className="text-slate-500 font-semibold block">Phone Number:</span>
                  <span className="font-bold text-slate-900">
                    {inspectingUser.phone_number || "None provided"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold block">
                    Subscription Tier / Batch:
                  </span>
                  <span className="font-bold text-slate-900">
                    {inspectingUser.subscription_tier} •{" "}
                    {inspectingUser.batch_name || "General 2025 Aspirant Batch"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold block">Registered On:</span>
                  <span className="font-bold text-slate-900">
                    {formatKolkataTime(inspectingUser.created_at)}
                  </span>
                </div>
              </div>

              {isLoadingInspector ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Loading candidate history &amp; telemetry...
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Recent Exam Attempts Section */}
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                        <BookOpen className="w-4 h-4 text-indigo-600" />
                        <span>
                          Recent Exam Attempts (
                          {inspectorActivity?.recent_attempts?.length ?? 0})
                        </span>
                      </h4>
                    </div>

                    {!inspectorActivity?.recent_attempts ||
                    inspectorActivity.recent_attempts.length === 0 ? (
                      <div className="p-6 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-500">
                        No exam attempts submitted yet by this aspirant.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-xl overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-slate-100 font-bold text-slate-700 border-b border-slate-200">
                            <tr>
                              <th className="p-2.5">Exam Title</th>
                              <th className="p-2.5">Mode / Status</th>
                              <th className="p-2.5 text-center">Score</th>
                              <th className="p-2.5 text-center">Accuracy</th>
                              <th className="p-2.5 text-right">Submitted At (IST)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {inspectorActivity.recent_attempts.map((att) => (
                              <tr key={att.attempt_id} className="hover:bg-slate-50">
                                <td className="p-2.5 font-bold text-slate-900">{att.exam_title}</td>
                                <td className="p-2.5 text-slate-600 font-medium">
                                  {att.attempt_mode || att.status}
                                </td>
                                <td className="p-2.5 text-center font-bold text-indigo-700">
                                  {att.score != null
                                    ? `${att.score} / ${att.total_marks}`
                                    : "—"}
                                </td>
                                <td className="p-2.5 text-center">
                                  {att.accuracy_percentage != null ? (
                                    <span
                                      className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                                        att.accuracy_percentage >= 60
                                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                          : "bg-slate-100 text-slate-700"
                                      }`}
                                    >
                                      {att.accuracy_percentage}%
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 italic">—</span>
                                  )}
                                </td>
                                <td className="p-2.5 text-right text-slate-600 whitespace-nowrap text-[11px]">
                                  {formatKolkataTime(att.submitted_at || att.started_at)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Recent Auth Events Section */}
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                        <Activity className="w-4 h-4 text-indigo-600" />
                        <span>
                          Recent Auth Events for Aspirant (
                          {inspectorActivity?.recent_auth_events?.length ?? 0})
                        </span>
                      </h4>
                    </div>

                    {!inspectorActivity?.recent_auth_events ||
                    inspectorActivity.recent_auth_events.length === 0 ? (
                      <div className="p-6 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-500">
                        No recent authentication events recorded for this user.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-xl overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-slate-100 font-bold text-slate-700 border-b border-slate-200">
                            <tr>
                              <th className="p-2.5">Event</th>
                              <th className="p-2.5">IP Address</th>
                              <th className="p-2.5">Failure Reason</th>
                              <th className="p-2.5 text-right">Timestamp (IST)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {inspectorActivity.recent_auth_events.map((ev) => (
                              <tr key={ev.id} className="hover:bg-slate-50">
                                <td className="p-2.5 whitespace-nowrap">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                      ev.event_type === "LOGIN_SUCCESS"
                                        ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                        : ev.event_type === "LOGIN_FAILED"
                                        ? "bg-rose-100 text-rose-800 border border-rose-300"
                                        : "bg-indigo-100 text-indigo-800 border border-indigo-300"
                                    }`}
                                  >
                                    {ev.event_type}
                                  </span>
                                </td>
                                <td className="p-2.5 font-mono text-[11px] text-slate-600">
                                  {ev.ip_address || "—"}
                                </td>
                                <td className="p-2.5">
                                  {ev.failure_reason ? (
                                    <span className="text-rose-700 font-semibold bg-rose-50 px-2 py-0.5 rounded border border-rose-200 text-[10px]">
                                      {ev.failure_reason}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 text-xs">—</span>
                                  )}
                                </td>
                                <td className="p-2.5 text-right text-slate-600 whitespace-nowrap text-[11px]">
                                  {formatKolkataTime(ev.created_at)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setInspectingUser(null);
                  setInspectorActivity(null);
                }}
                className="text-xs font-bold"
              >
                Close Inspector
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Dedicated Exam Tags Management Modal */}
      <ManageCategoriesModal
        isOpen={isManageCategoriesModalOpen}
        onClose={() => setIsManageCategoriesModalOpen(false)}
        onCategoriesChanged={() => {
          loadExams();
        }}
      />

      {/* Dedicated Topic / Chapter Management Modal */}
      <ManageTopicsModal
        isOpen={isManageTopicsModalOpen}
        onClose={() => setIsManageTopicsModalOpen(false)}
        onTopicsChanged={() => {
          loadExams();
        }}
      />

      {/* AI PDF Question Extractor (GPT-4o-mini) Modal */}
      <AdminPdfExtractorModal
        isOpen={isPdfExtractorModalOpen}
        onClose={() => setIsPdfExtractorModalOpen(false)}
        examList={examList}
        onSuccess={(examId, count) => {
          notifyStatus({
            type: "success",
            text: `Successfully imported ${count} questions from PDF with verified bilingual solutions!`,
          });
          loadExams();
        }}
      />

      {/* Promotional Coupon Creation Modal */}
      <AdminCouponModal
        isOpen={isCreateCouponModalOpen}
        onClose={() => setIsCreateCouponModalOpen(false)}
        onCouponCreated={(newCoupon) => {
          setCouponList((prev) => [newCoupon, ...prev]);
          notifyStatus({
            type: "success",
            text: `Coupon "${newCoupon.code}" created and activated successfully!`,
          });
        }}
      />

      {/* Promotional Announcement Banner Creation Modal */}
      <AdminBannerModal
        isOpen={isCreateBannerModalOpen}
        onClose={() => setIsCreateBannerModalOpen(false)}
        onBannerCreated={(newBanner) => {
          setBannerList((prev) => [newBanner, ...prev]);
          notifyStatus({
            type: "success",
            text: `Announcement banner "${newBanner.title}" created and published successfully!`,
          });
        }}
      />

      {/* AI Provider & Engine Settings Modal */}
      <AdminAiSettingsModal
        isOpen={isAiSettingsModalOpen}
        onClose={() => setIsAiSettingsModalOpen(false)}
        onSaved={() => {
          notifyStatus({
            type: "success",
            text: "AI engine configuration updated and verified successfully!",
          });
        }}
      />
    </div>
  );
}
