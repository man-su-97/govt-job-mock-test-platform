export type Language = "en" | "bn";

export interface UserProfile {
  id: string;
  email: string;
  phone_number?: string | null;
  full_name: string | null;
  role: "STUDENT" | "ADMIN" | "MODERATOR";
  preferred_language: Language;
  mock_credits?: number;
  created_at: string;
}

export type User = UserProfile;

export interface ExamCategory {
  id: string;
  slug: string;
  name_en: string;
  name_bn?: string | null;
}

export interface ExamListItem {
  id: string;
  slug: string;
  title_en: string;
  title_bn: string;
  description_en: string | null;
  description_bn: string | null;
  category?: ExamCategory | null;
  categories?: ExamCategory[];
  is_featured?: boolean;
  subject?: string | null;
  chapter?: string | null;
  suitable_for?: string[];
  exam_type: "FULL_MOCK" | "SECTIONAL" | "TOPIC_PRACTICE";
  duration_minutes: number;
  total_marks: number;
  positive_marks_per_question: number;
  negative_marks_per_question: number;
  pass_percentage: number;
  is_published: boolean;
  is_free: boolean;
  question_count: number;
  is_scheduled_event?: boolean;
  scheduled_start_at?: string | null;
  scheduled_end_at?: string | null;
  syllabus_notes?: string | null;
}

export interface ExamOption {
  id: string;
  option_key: "A" | "B" | "C" | "D";
  text_en: string;
  text_bn: string | null;
  is_correct?: boolean;
}

export interface ExamOptionReview extends ExamOption {
  is_correct: boolean;
}

export interface SavedAnswerState {
  selected_option_id: string | null;
  is_marked_for_review: boolean;
  version: number;
}

export interface ExamQuestionAttempt {
  question_id: string;
  order_index: number;
  statement_en: string;
  statement_bn: string | null;
  explanation_en?: string | null;
  explanation_bn?: string | null;
  options: ExamOption[];
  saved_answer: SavedAnswerState;
}

export interface AttemptSession {
  attempt_id: string;
  exam_id: string;
  status: "IN_PROGRESS" | "SUBMITTED" | "EXPIRED" | "CANCELLED";
  attempt_mode?: "EXAM" | "PRACTICE";
  duration_minutes: number;
  started_at: string;
  expires_at?: string | null;
  server_time: string;
  questions: ExamQuestionAttempt[];
}

export interface QuestionReviewDetail {
  question_id: string;
  order_index: number;
  statement_en: string;
  statement_bn: string | null;
  explanation_en: string | null;
  explanation_bn: string | null;
  options: ExamOptionReview[];
  user_selected_option_id: string | null;
  is_correct_selection: boolean | null;
  is_marked_for_review?: boolean;
}

export interface AttemptResultDetail {
  attempt_id: string;
  exam_id: string;
  exam_title_en: string;
  exam_title_bn: string;
  status: string;
  attempt_mode?: "EXAM" | "PRACTICE";
  score: number;
  total_marks: number;
  total_questions: number;
  attempted_count: number;
  correct_count: number;
  incorrect_count: number;
  unattempted_count: number;
  accuracy_percentage: number;
  positive_marks_per_question?: number;
  negative_marks_per_question?: number;
  rank?: number | null;
  total_candidates?: number | null;
  percentile?: number | null;
  started_at: string | null;
  submitted_at: string | null;
  time_taken_seconds: number;
  questions: QuestionReviewDetail[];
}

// ── Fixed Major Taxonomy Subjects for WBPSC ─────────────────────────────────
export type MajorSubject = "Math" | "English" | "Reasoning" | "GK";

// ── Category Hierarchy for Syllabus ─────────────────────────────────────────
export interface TopicItem {
  id?: string | null;
  slug: string;
  name_en: string;
  name_bn?: string | null;
  subject?: string | null;
  exam_count?: number;
}

export interface SubjectItem {
  id: string;
  slug: string;
  name_en: string;
  name_bn: string;
  topics: TopicItem[];
}

export interface CategoryHierarchy {
  id: string;
  slug: string;
  name_en: string;
  name_bn?: string | null;
  description_en: string | null;
  is_active: boolean;
  subjects: SubjectItem[];
}

// ── Dashboard Summary Types ─────────────────────────────────────────────────
export interface InProgressAttemptSummary {
  attempt_id: string;
  exam_id: string;
  exam_title_en: string;
  exam_title_bn: string;
  attempt_mode?: "EXAM" | "PRACTICE";
  started_at: string;
  expires_at?: string | null;
  answered_count: number;
  total_questions: number;
}

export interface RecentAttemptSummary {
  attempt_id: string;
  exam_id: string;
  exam_title_en: string;
  exam_title_bn: string;
  status: "SUBMITTED" | "EXPIRED";
  attempt_mode?: "EXAM" | "PRACTICE";
  submitted_at: string | null;
  score: number | null;
  total_marks: number;
  accuracy_percentage: number | null;
}

export interface DashboardSummary {
  in_progress: InProgressAttemptSummary | null;
  recent_attempts: RecentAttemptSummary[];
  monthly_attempts_used: number;
  monthly_free_quota: number;
  mock_credits?: number;
}

export interface QuestionAiHintResponse {
  question_id: string;
  explanation_en: string | null;
  explanation_bn: string | null;
  hint_en?: string | null;
  hint_bn?: string | null;
  cached: boolean;
}

export interface TopicAccuracyItem {
  topic: string;
  subject?: string | null;
  correct: number;
  total: number;
  accuracy: number;
}

export interface ScoreTrendItem {
  attempt_id: string;
  exam_id?: string;
  exam_title: string;
  date: string;
  score: number;
  total_marks: number;
  percentage: number;
}

export interface CouponRedeemResponse {
  success: boolean;
  code: string;
  credits_granted: number;
  new_balance: number;
  message: string;
  redeemed_at: string;
}

export interface SpeedMetrics {
  avg_seconds_per_question: number;
  total_time_spent_seconds: number;
  total_questions_attempted: number;
}

export interface AdvancedStudentAnalytics {
  mock_credits: number;
  total_credits: number;
  total_tests_completed: number;
  overall_accuracy: number;
  topic_accuracy: TopicAccuracyItem[];
  speed: SpeedMetrics;
  trends: ScoreTrendItem[];
  weak_topics: string[];
  strong_topics: string[];
}

// ── Detailed Test History ───────────────────────────────────────────────────
export interface TestHistoryItem {
  attempt_id: string;
  exam_id: string;
  exam_title_en: string;
  exam_title_bn: string;
  subject?: string | null;
  chapter?: string | null;
  status: string;
  started_at: string | null;
  submitted_at: string | null;
  duration_minutes: number;
  score: number | null;
  total_marks: number;
  accuracy_percentage: number | null;
  attempted_count: number;
  correct_count: number;
  incorrect_count: number;
  unattempted_count: number;
}

// ── Mistakes Notebook ───────────────────────────────────────────────────────
export interface StudentMistakeItem {
  attempt_id: string;
  exam_id: string;
  exam_title: string;
  question_id: string;
  subject?: string | null;
  chapter?: string | null;
  statement_en: string;
  statement_bn: string | null;
  user_selected_key: string;
  user_selected_text_en: string;
  user_selected_text_bn: string | null;
  correct_key: string;
  correct_text_en: string;
  correct_text_bn: string | null;
  explanation_en: string | null;
  explanation_bn: string | null;
  submitted_at: string | null;
}

// ── Weak & Strong Section Analytics ─────────────────────────────────────────
export interface SectionPerformance {
  section_name: string;
  attempted_count: number;
  correct_count: number;
  incorrect_count: number;
  accuracy_percentage: number;
  status: "STRONG" | "AVERAGE" | "WEAK" | "NOT_ATTEMPTED";
}

export interface StudentAnalytics {
  total_tests_completed: number;
  total_questions_attempted: number;
  total_correct: number;
  total_incorrect: number;
  overall_accuracy: number;
  sections: SectionPerformance[];
  strong_sections: string[];
  weak_sections: string[];
}

// ── Aspirant Leaderboard ────────────────────────────────────────────────────
export interface LeaderboardEntry {
  rank: number;
  user_id: string;
  full_name: string;
  batch_name: string;
  tests_completed: number;
  total_score: number;
  average_accuracy: number;
  is_current_user: boolean;
}

export interface LeaderboardResponse {
  my_rank: number | null;
  total_participants: number;
  entries: LeaderboardEntry[];
}

// ── Business Analytics & Operations ───────────────────────────────────────────
export interface LiveActivityStats {
  live_exam_takers_now: number;
  active_last_24h: number;
  active_last_7d: number;
  active_last_30d: number;
}

export interface RegistrationStats {
  registered_today: number;
  registered_this_week: number;
  registered_this_month: number;
  total_registered: number;
}

export interface AttemptEngagementStats {
  total_attempts: number;
  started_attempts: number;
  completed_attempts: number;
  in_progress_attempts: number;
  abandoned_attempts: number;
  completion_rate_pct: number;
  abandonment_rate_pct: number;
  avg_time_spent_per_completed_test_mins: number;
  avg_session_duration_mins: number;
  avg_tests_attempted_per_student: number;
}

export interface CategoryPopularityItem {
  category_id?: string | null;
  category_name: string;
  category_slug: string;
  attempt_count: number;
  percentage_of_total: number;
}

export interface HotLeadStudentItem {
  id: string;
  email: string;
  masked_phone: string;
  full_name?: string | null;
  mock_credits: number;
  attempt_count: number;
  created_at: string;
}

export interface RevenueAnalyticsStats {
  is_configured: boolean;
  gateway_status: string;
  total_revenue_inr: number;
  daily_revenue_inr: number;
  monthly_revenue_inr: number;
  active_paid_subscriptions: number;
  expired_subscriptions: number;
  free_tier_aspirants: number;
  successful_transactions_count: number;
  failed_transactions_count: number;
  refunds_count: number;
  avg_revenue_per_paying_student_inr: number;
  integration_notes: string;
}

export interface PlatformHealthStats {
  db_status: string;
  active_in_progress_attempts: number;
  ai_processing_pending_jobs: number;
  ai_processing_completed_jobs: number;
}

export interface BusinessAnalyticsOverviewResponse {
  timeframe: "24h" | "7d" | "30d" | "all";
  generated_at: string;
  live_activity: LiveActivityStats;
  registrations: RegistrationStats;
  engagement: AttemptEngagementStats;
  category_popularity: CategoryPopularityItem[];
  revenue: RevenueAnalyticsStats;
  hot_leads: HotLeadStudentItem[];
  platform_health: PlatformHealthStats;
}

export type PromotionalBannerType =
  | "FLASH_SALE"
  | "DISCOUNT_OFFER"
  | "ANNOUNCEMENT"
  | "EXAM_ALERT";

export type PromotionalBannerTheme =
  | "AMBER_FIRE"
  | "ROYAL_BLUE"
  | "EMERALD_GREEN"
  | "SUNSET_ORANGE"
  | "PURPLE_HAZE";

export interface PromotionalBannerItem {
  id: string;
  title: string;
  message_en: string;
  message_bn?: string | null;
  coupon_id?: string | null;
  coupon_code?: string | null;
  banner_type: PromotionalBannerType | string;
  cta_text_en: string;
  cta_text_bn?: string | null;
  cta_link: string;
  page_target: "ALL" | "DASHBOARD" | "EXAM_CATALOG" | string;
  theme_style: PromotionalBannerTheme | string;
  discount_percent: number;
  starts_at: string;
  ends_at: string;
  priority: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ActivePromotionsResponse {
  banners: PromotionalBannerItem[];
  active_sale_discount_percent: number;
  server_time_utc: string;
}

export type SubscriptionPlanCode = "FREE_STARTER" | "MONTHLY_PRO" | "ANNUAL_PASS";

export interface SubscriptionPlanItem {
  plan_code: SubscriptionPlanCode;
  id: "free" | "monthly" | "annual";
  name: string;
  name_en: string;
  name_bn?: string | null;
  tagline_en: string;
  tagline_bn?: string | null;
  billing_interval: "lifetime" | "monthly" | "annual";
  duration_days?: number | null;
  base_price_inr: number;
  discount_percent: number;
  sale_price_inr: number;
  final_price_inr: number;
  savings_inr: number;
  is_active: boolean;
  currency: string;
  updated_at?: string | null;
}

export interface SubscriptionPlansResponse {
  plans: SubscriptionPlanItem[];
  active_sale_discount_percent: number;
}

export interface AdminSubscriptionPlansResponse {
  plans: SubscriptionPlanItem[];
  active_sale_discount_percent: number;
}

export interface AdminSubscriptionPlanUpdateRequest {
  base_price_inr?: number;
  is_active?: boolean;
  tagline_en?: string;
  tagline_bn?: string | null;
}

export interface SubscriptionCheckoutOrderResponse {
  plan_id: "monthly" | "annual";
  plan_code: "MONTHLY_PRO" | "ANNUAL_PASS";
  plan_name: string;
  currency: string;
  base_price_inr: number;
  discount_percent: number;
  payable_amount_inr: number;
  payable_amount_paise: number;
  savings_inr: number;
  gateway_configured: boolean;
  status: "ORDER_CREATED" | "PAYMENT_GATEWAY_PENDING";
  razorpay_order_id?: string | null;
  razorpay_key_id?: string | null;
  message: string;
}

