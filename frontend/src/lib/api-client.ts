import {
  ActivePromotionsResponse,
  AdminSubscriptionPlanUpdateRequest,
  AdminSubscriptionPlansResponse,
  AdvancedStudentAnalytics,
  AttemptResultDetail,
  AttemptSession,
  BusinessAnalyticsOverviewResponse,
  CategoryHierarchy,
  CouponRedeemResponse,
  DashboardSummary,
  ExamListItem,
  LeaderboardResponse,
  QuestionAiHintResponse,
  StudentAnalytics,
  StudentMistakeItem,
  SubscriptionCheckoutOrderResponse,
  SubscriptionPlanItem,
  SubscriptionPlansResponse,
  TestHistoryItem,
  TopicItem,
  User,
} from "@/types";

function isValidApiPrefix(val: string): boolean {
  return val.startsWith("/") || /^https?:\/\//i.test(val);
}

function normalizeApiV1Url(rawUrl: string): string {
  const cleaned = rawUrl
    .trim()
    .replace(/^['"]+|['"]+$/g, "")
    .replace(/\/+$/, "");
  if (!cleaned || !isValidApiPrefix(cleaned)) {
    return "/api/v1";
  }
  const withoutDuplicateSuffix = cleaned.replace(/(\/api\/v1)+$/i, "");
  if (!withoutDuplicateSuffix) {
    return "/api/v1";
  }
  return `${withoutDuplicateSuffix}/api/v1`;
}

export function getApiBaseUrl(): string {
  // In browser, always route through same-origin Next.js proxy (/api/v1) to avoid
  // cross-origin CORS preflights, unless explicitly opted into direct cross-origin calls.
  if (typeof window !== "undefined") {
    const directOptIn =
      process.env.NEXT_PUBLIC_DIRECT_API === "true" ||
      process.env.NEXT_PUBLIC_USE_DIRECT_API === "true";
    const envUrl = process.env.NEXT_PUBLIC_API_URL;
    if (directOptIn && envUrl && /^https?:\/\//i.test(envUrl.trim())) {
      return normalizeApiV1Url(envUrl);
    }
    return "/api/v1";
  }

  const candidates = [
    process.env.BACKEND_API_URL,
    process.env.INTERNAL_API_URL,
    process.env.NEXT_PUBLIC_API_URL,
  ];
  for (const raw of candidates) {
    const cleaned = raw?.trim().replace(/^['"]+|['"]+$/g, "").replace(/\/+$/, "");
    if (cleaned && /^https?:\/\//i.test(cleaned)) {
      return normalizeApiV1Url(cleaned);
    }
  }

  if (process.env.HOSTNAME) {
    return "http://backend:8000/api/v1";
  }
  if (process.env.VERCEL || process.env.NODE_ENV === "production") {
    return "https://parikshagrid-api.onrender.com/api/v1";
  }
  return "http://localhost:8000/api/v1";
}

export function buildApiUrl(path: string): URL {
  const base = getApiBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (base.startsWith("http://") || base.startsWith("https://")) {
    return new URL(`${base}${normalizedPath}`);
  }
  if (typeof window !== "undefined") {
    return new URL(`${base}${normalizedPath}`, window.location.origin);
  }
  return new URL(`http://localhost:3000${base}${normalizedPath}`);
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

class ApiClient {
  private token: string | null = null;

  setAuthToken(token: string | null) {
    this.token = token;
    if (typeof window !== "undefined") {
      if (token) {
        localStorage.setItem("auth_token", token);
      } else {
        localStorage.removeItem("auth_token");
      }
    }
  }

  getAuthToken(): string | null {
    if (this.token) return this.token;
    if (typeof window !== "undefined") {
      return localStorage.getItem("auth_token");
    }
    return null;
  }

  isAuthenticated(): boolean {
    return !!this.getAuthToken();
  }

  logout() {
    this.setAuthToken(null);
  }

  private getHeaders(): HeadersInit {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const activeToken = this.getAuthToken();
    if (activeToken) {
      headers["Authorization"] = `Bearer ${activeToken}`;
    }
    return headers;
  }

  private async throwApiError(res: Response, fallbackMsg: string): Promise<never> {
    const err = await res.json().catch(() => ({}));
    if (res.status === 401) {
      this.logout();
    }
    const detail = typeof err?.detail === "string" ? err.detail : undefined;
    const error = new Error(detail || fallbackMsg) as any;
    error.status = res.status;
    error.detail = detail;
    if (res.status === 409 && detail) {
      const match = detail.match(/(?:current version|existing)\s+(\d+)/i);
      if (match) {
        error.currentVersion = Number(match[1]);
      }
    }
    throw error;
  }

  // --- Auth API ---
  async login(email: string, password: string): Promise<AuthResponse> {
    const url = `${getApiBaseUrl()}/auth/login`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Invalid email or password");
    }
    const data: AuthResponse = await res.json();
    this.setAuthToken(data.access_token);
    return data;
  }

  async signup(
    email: string,
    password: string,
    phoneNumber: string,
    fullName?: string,
    preferredLanguage: "en" | "bn" = "en"
  ): Promise<AuthResponse> {
    const url = `${getApiBaseUrl()}/auth/signup`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.trim(),
        password,
        phone_number: phoneNumber.trim(),
        full_name: fullName?.trim() || undefined,
        preferred_language: preferredLanguage,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Registration failed");
    }
    const data: AuthResponse = await res.json();
    this.setAuthToken(data.access_token);
    return data;
  }

  async getMe(): Promise<User> {
    const res = await fetch(`${getApiBaseUrl()}/auth/me`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Failed to fetch user profile");
    }
    return res.json();
  }

  async updateProfile(data: {
    full_name?: string;
    phone_number?: string;
    preferred_language?: string;
  }): Promise<User> {
    const res = await fetch(`${getApiBaseUrl()}/auth/me`, {
      method: "PATCH",
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Failed to update profile");
    }
    return res.json();
  }

  async getWalletHistory(): Promise<{
    current_balance: number;
    transactions: Array<{
      id: string;
      amount: number;
      balance_before: number;
      balance_after: number;
      transaction_type: string;
      reference_id?: string | null;
      description: string;
      created_at: string;
    }>;
  }> {
    const res = await fetch(`${getApiBaseUrl()}/users/me/wallet`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Failed to load wallet history");
    }
    return res.json();
  }

  async redeemCoupon(
    code: string,
    idempotencyKey?: string
  ): Promise<CouponRedeemResponse> {
    const generatedKey =
      idempotencyKey ||
      (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `redeem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);

    const res = await fetch(`${getApiBaseUrl()}/coupons/redeem`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({
        code: code.trim().toUpperCase(),
        idempotency_key: generatedKey,
      }),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Failed to redeem voucher code");
    }
    return res.json();
  }

  // --- Exams API ---
  async getExams(
    params?:
      | {
          categorySlug?: string;
          subject?: string;
          chapter?: string;
          examType?: string;
          isFree?: boolean;
          isFeatured?: boolean;
          limit?: number;
        }
      | string
  ): Promise<{ items: ExamListItem[]; total: number }> {
    const url = buildApiUrl("/exams");
    if (typeof params === "string") {
      url.searchParams.append("category_slug", params);
    } else if (params) {
      if (params.categorySlug) url.searchParams.append("category_slug", params.categorySlug);
      if (params.subject && params.subject.toLowerCase() !== "all") {
        url.searchParams.append("subject", params.subject);
      }
      if (params.chapter && params.chapter.toLowerCase() !== "all") {
        url.searchParams.append("chapter", params.chapter);
      }
      if (params.examType) url.searchParams.append("exam_type", params.examType);
      if (params.isFree !== undefined) url.searchParams.append("is_free", String(params.isFree));
      if (params.isFeatured !== undefined) url.searchParams.append("is_featured", String(params.isFeatured));
      if (params.limit !== undefined) url.searchParams.append("limit", String(params.limit));
    }
    const res = await fetch(url.toString(), {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      throw new Error(`Failed to load exams: ${res.statusText}`);
    }
    return res.json();
  }

  async getChapters(subject?: string): Promise<string[]> {
    const url = buildApiUrl("/exams/chapters");
    if (subject && subject.toLowerCase() !== "all") {
      url.searchParams.append("subject", subject);
    }
    const res = await fetch(url.toString(), {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      return [];
    }
    return res.json();
  }

  async getCategories(): Promise<CategoryHierarchy[]> {
    const res = await fetch(`${getApiBaseUrl()}/categories`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      return [];
    }
    return res.json();
  }

  async createCategory(payload: {
    slug?: string;
    name_en: string;
    name_bn?: string | null;
    description_en?: string;
    icon_name?: string;
  }): Promise<CategoryHierarchy> {
    const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
    const res = await fetch(`${getApiBaseUrl()}/admin/categories`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to create exam category");
    }
    return res.json();
  }

  async updateCategory(
    categoryIdentifier: string,
    payload: {
      name_en?: string;
      name_bn?: string | null;
      slug?: string;
      description_en?: string;
    }
  ): Promise<CategoryHierarchy> {
    const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
    const res = await fetch(
      `${getApiBaseUrl()}/admin/categories/${encodeURIComponent(categoryIdentifier)}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to update exam category");
    }
    return res.json();
  }

  async deleteCategory(categoryIdentifier: string): Promise<void> {
    const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
    const res = await fetch(
      `${getApiBaseUrl()}/admin/categories/${encodeURIComponent(categoryIdentifier)}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to delete exam category");
    }
  }

  async getAdminTopics(subject?: string): Promise<TopicItem[]> {
    const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
    const url = buildApiUrl("/admin/topics");
    if (subject && subject.toLowerCase() !== "all") {
      url.searchParams.append("subject", subject);
    }
    const res = await fetch(url.toString(), {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      return [];
    }
    return res.json();
  }

  async createAdminTopic(payload: {
    name_en: string;
    name_bn?: string | null;
    subject?: string | null;
    slug?: string;
  }): Promise<TopicItem> {
    const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
    const res = await fetch(`${getApiBaseUrl()}/admin/topics`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to create topic");
    }
    return res.json();
  }

  async deleteAdminTopic(topicIdentifier: string): Promise<any> {
    const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
    const res = await fetch(
      `${getApiBaseUrl()}/admin/topics/${encodeURIComponent(topicIdentifier)}`,
      {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to delete topic");
    }
    return res.json();
  }

  async toggleExamFeatured(examId: string, isFeatured?: boolean): Promise<ExamListItem> {
    const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
    const url = buildApiUrl(`/admin/exams/${examId}/featured`);
    if (isFeatured !== undefined) {
      url.searchParams.append("is_featured", String(isFeatured));
    }
    const res = await fetch(url.toString(), {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to toggle featured status");
    }
    return res.json();
  }

  async getMyDashboardSummary(): Promise<DashboardSummary> {
    const res = await fetch(`${getApiBaseUrl()}/attempts/my-summary`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Failed to load dashboard summary");
    }
    return res.json();
  }

  async getExamDetail(examId: string): Promise<ExamListItem> {
    const res = await fetch(`${getApiBaseUrl()}/exams/${examId}`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      throw new Error(`Failed to load exam: ${res.statusText}`);
    }
    return res.json();
  }

  async checkGuestEligibility(examId: string): Promise<{
    eligible: boolean;
    is_authenticated?: boolean;
    is_resuming?: boolean;
    attempts_remaining?: number | null;
    reason?: string;
  }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/exams/${examId}/guest-eligibility`, {
        headers: this.getHeaders(),
        credentials: "include",
      });
      if (!res.ok) {
        return { eligible: false, is_resuming: false, attempts_remaining: 0, reason: "GUEST_LIMIT_REACHED" };
      }
      return await res.json();
    } catch {
      return { eligible: true, is_resuming: false, attempts_remaining: 1 };
    }
  }

  async getPublicExamSession(examId: string, mode?: "EXAM" | "PRACTICE"): Promise<AttemptSession> {
    const url = mode
      ? `${getApiBaseUrl()}/exams/${examId}/session?mode=${mode}`
      : `${getApiBaseUrl()}/exams/${examId}/session`;
    const res = await fetch(url, {
      headers: this.getHeaders(),
      credentials: "include",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const error: any = new Error(err.detail || `Failed to load exam session: ${res.statusText}`);
      error.status = res.status;
      error.detail = err.detail;
      throw error;
    }
    return res.json();
  }

  async gradeGuestAttempt(
    examId: string,
    payload: {
      time_taken_seconds: number;
      mode?: "EXAM" | "PRACTICE";
      answers: { question_id: string; selected_option_id: string | null }[];
    }
  ): Promise<AttemptResultDetail> {
    const res = await fetch(`${getApiBaseUrl()}/exams/${examId}/grade-guest`, {
      method: "POST",
      headers: this.getHeaders(),
      credentials: "include",
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const error: any = new Error(err.detail || `Failed to grade attempt: ${res.statusText}`);
      error.status = res.status;
      error.detail = err.detail;
      throw error;
    }
    return res.json();
  }

  // --- Attempts Engine API ---
  async startOrResumeAttempt(examId: string, mode?: "EXAM" | "PRACTICE"): Promise<AttemptSession> {
    const res = await fetch(`${getApiBaseUrl()}/attempts/start`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({ exam_id: examId, mode: mode || "EXAM" }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const error = new Error(err.detail || `Failed to start attempt: ${res.statusText}`) as any;
      error.status = res.status;
      throw error;
    }
    return res.json();
  }

  async autosaveAnswer(
    attemptId: string,
    payload: {
      question_id: string;
      selected_option_id: string | null;
      is_marked_for_review: boolean;
      version: number;
      time_spent_seconds: number;
    }
  ) {
    const res = await fetch(`${getApiBaseUrl()}/attempts/${attemptId}/answers`, {
      method: "PUT",
      headers: this.getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Autosave failed");
    }
    return res.json();
  }

  async submitAttempt(attemptId: string) {
    const res = await fetch(`${getApiBaseUrl()}/attempts/${attemptId}/submit`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({ client_submit_time: new Date().toISOString() }),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Submission failed");
    }
    return res.json();
  }

  async getAttemptResult(attemptId: string): Promise<AttemptResultDetail> {
    const res = await fetch(`${getApiBaseUrl()}/attempts/${attemptId}/results`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Failed to load results");
    }
    return res.json();
  }

  // --- Student Profile, History, Mistakes & Analytics ---
  async getMyHistory(): Promise<TestHistoryItem[]> {
    const res = await fetch(`${getApiBaseUrl()}/attempts/my-history`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Failed to load attempt history");
    }
    return res.json();
  }

  async getMyMistakes(subject?: string): Promise<StudentMistakeItem[]> {
    const url = buildApiUrl("/attempts/my-mistakes");
    if (subject && subject.toLowerCase() !== "all") {
      url.searchParams.append("subject", subject);
    }
    const res = await fetch(url.toString(), {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Failed to load mistakes");
    }
    return res.json();
  }

  async getAnalytics(): Promise<StudentAnalytics> {
    const res = await fetch(`${getApiBaseUrl()}/attempts/analytics`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Failed to load performance analytics");
    }
    return res.json();
  }

  async getLeaderboard(): Promise<LeaderboardResponse> {
    const res = await fetch(`${getApiBaseUrl()}/leaderboard`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Failed to load leaderboard");
    }
    return res.json();
  }

  // --- AI Solution Hint & Advanced Analytics ---
  async getQuestionAiHint(questionId: string, examId?: string): Promise<QuestionAiHintResponse> {
    const url = examId
      ? `${getApiBaseUrl()}/exams/${examId}/questions/${questionId}/ai-hint`
      : `${getApiBaseUrl()}/questions/${questionId}/ai-hint`;
    const res = await fetch(url, {
      method: "POST",
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Failed to generate AI solution hint");
    }
    return res.json();
  }

  async getMyAdvancedAnalytics(): Promise<AdvancedStudentAnalytics> {
    const res = await fetch(`${getApiBaseUrl()}/users/me/analytics`, {
      headers: this.getHeaders(),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Failed to load advanced analytics");
    }
    return res.json();
  }

  // --- Offline Batch Sync & Guest Claim ---
  async batchSyncAnswers(attemptId: string, answers: any[]) {
    const res = await fetch(`${getApiBaseUrl()}/attempts/${attemptId}/batch-sync`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({ answers }),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Batch sync failed");
    }
    return res.json();
  }

  async claimGuestAttempt(payload: {
    exam_id: string;
    mode?: "EXAM" | "PRACTICE";
    time_taken_seconds: number;
    answers: { question_id: string; selected_option_id: string | null }[];
    started_at?: string;
    submitted_at?: string;
  }) {
    const res = await fetch(`${getApiBaseUrl()}/attempts/claim-guest`, {
      method: "POST",
      headers: this.getHeaders(),
      credentials: "include",
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Failed to claim guest attempt");
    }
    return res.json();
  }

  async getBusinessAnalytics(
    timeframe: "24h" | "7d" | "30d" | "all" = "7d"
  ): Promise<BusinessAnalyticsOverviewResponse> {
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("admin_token") || localStorage.getItem("auth_token") || ""
        : "";
    const url = buildApiUrl(`/admin/analytics/business?timeframe=${encodeURIComponent(timeframe)}`);
    const res = await fetch(url.toString(), {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to load business analytics");
    }
    return res.json();
  }

  async getActivePromotions(
    page: "ALL" | "DASHBOARD" | "EXAM_CATALOG" = "ALL"
  ): Promise<ActivePromotionsResponse> {
    const url = buildApiUrl(`/promotions/active?page=${encodeURIComponent(page)}`);
    const res = await fetch(url.toString(), { cache: "no-store" });
    if (!res.ok) {
      throw new Error("Failed to fetch active promotions");
    }
    return res.json();
  }

  async getSubscriptionPlans(): Promise<SubscriptionPlansResponse> {
    const url = buildApiUrl("/subscriptions/plans");
    const res = await fetch(url.toString(), { cache: "no-store" });
    if (!res.ok) {
      throw new Error("Failed to fetch subscription plans");
    }
    return res.json();
  }

  async createSubscriptionCheckoutOrder(
    planId: "monthly" | "annual"
  ): Promise<SubscriptionCheckoutOrderResponse> {
    const res = await fetch(`${getApiBaseUrl()}/subscriptions/checkout/order`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({ plan_id: planId }),
    });
    if (!res.ok) {
      await this.throwApiError(res, "Failed to initialize checkout order");
    }
    return res.json();
  }

  async getAdminSubscriptionPlans(): Promise<AdminSubscriptionPlansResponse> {
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("admin_token") || localStorage.getItem("auth_token") || ""
        : "";
    const url = buildApiUrl("/admin/subscriptions/plans");
    const res = await fetch(url.toString(), {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to load subscription plans");
    }
    return res.json();
  }

  async updateAdminSubscriptionPlan(
    planCode: string,
    payload: AdminSubscriptionPlanUpdateRequest
  ): Promise<SubscriptionPlanItem> {
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("admin_token") || localStorage.getItem("auth_token") || ""
        : "";
    const url = buildApiUrl(`/admin/subscriptions/plans/${encodeURIComponent(planCode)}`);
    const res = await fetch(url.toString(), {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to update subscription plan");
    }
    return res.json();
  }
}

export const apiClient = new ApiClient();
