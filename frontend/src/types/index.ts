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
  id: string;
  slug: string;
  name_en: string;
  name_bn: string;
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
  exam_title: string;
  date: string;
  score: number;
  total_marks: number;
  percentage: number;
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
