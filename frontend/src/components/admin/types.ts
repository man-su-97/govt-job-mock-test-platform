export interface QuestionRow {
  question_id?: string;
  statement_en: string | null;
  statement_bn: string | null;
  option_a_en: string | null;
  option_a_bn: string | null;
  option_b_en: string | null;
  option_b_bn: string | null;
  option_c_en: string | null;
  option_c_bn: string | null;
  option_d_en: string | null;
  option_d_bn: string | null;
  correct_option: string; // "A" | "B" | "C" | "D"
  explanation_en: string | null;
  explanation_bn: string | null;
  difficulty: "EASY" | "MEDIUM" | "HARD" | string;
  needs_review?: boolean;
  subject?: string | null;
}

export type SourceLanguageMode = "BILINGUAL" | "ENGLISH_ONLY" | "BENGALI_ONLY";

export interface MockTestFormData {
  id?: string;
  title_en: string;
  title_bn: string;
  category_slug?: string;
  category_slugs?: string[];
  category_ids?: string[];
  is_featured?: boolean;
  slug?: string;
  description_en?: string;
  description_bn?: string;
  subject?: string;
  chapter?: string;
  suitable_for?: string[];
  exam_type: "FULL_MOCK" | "SECTIONAL" | "TOPIC_PRACTICE";
  duration_minutes: number;
  total_marks: number;
  positive_marks_per_question: number;
  negative_marks_per_question: number;
  pass_percentage: number;
  is_published: boolean;
  is_free: boolean;
  is_scheduled_event?: boolean;
  scheduled_start_at?: string | null;
  scheduled_end_at?: string | null;
  syllabus_notes?: string | null;
}
