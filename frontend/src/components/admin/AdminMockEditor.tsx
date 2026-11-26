"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  ArrowLeft,
  Upload,
  FileSpreadsheet,
  Sparkles,
  Plus,
  Download,
  Save,
  CheckCircle,
  AlertCircle,
  Clock,
  Layers,
  HelpCircle,
  X,
  FileText,
  Loader2,
  Star,
  Edit2,
  Radio,
  Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { getApiBaseUrl, apiClient } from "@/lib/api-client";
import { QuestionRow, MockTestFormData, SourceLanguageMode } from "./types";
import { QuestionPreviewTable } from "./QuestionPreviewTable";
import { SingleQuestionEditModal } from "./SingleQuestionEditModal";
import { AiPreGenProgressModal } from "./AiPreGenProgressModal";
import { CategoryMultiSelect, CategoryOption } from "./CategoryMultiSelect";
import { TopicSelect } from "./TopicSelect";
import { ManageTopicsModal } from "./ManageTopicsModal";
import { toast } from "@/components/ui/Toast";

interface AdminMockEditorProps {
  initialData?: Partial<MockTestFormData>;
  initialQuestions?: QuestionRow[];
  isEditingExisting?: boolean;
  onSaveSuccess: (createdOrUpdatedExam: any) => void;
  onCancel: () => void;
}

// Converts an ISO UTC date string (or Date object) into YYYY-MM-DDTHH:mm local datetime string in Asia/Kolkata
export function formatToKolkataDatetimeLocal(dateInput?: string | Date | null): string {
  if (!dateInput) return "";
  try {
    const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
    if (isNaN(d.getTime())) return "";
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    const parts = formatter.formatToParts(d);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    let hour = parts.find((p) => p.type === "hour")?.value || "00";
    if (hour === "24") hour = "00";
    const min = parts.find((p) => p.type === "minute")?.value || "00";
    return `${y}-${m}-${day}T${hour}:${min}`;
  } catch {
    return "";
  }
}

// Converts a YYYY-MM-DDTHH:mm datetime-local string (IST) into an ISO-8601 UTC string
export function parseKolkataInputToISO(inputVal?: string | null): string | null {
  if (!inputVal || !inputVal.trim()) return null;
  const s = inputVal.trim();
  if (s.includes("Z") || s.includes("+") || s.lastIndexOf("-") > 7) {
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }
  const formatted = s.length === 16 ? `${s}:00+05:30` : s.length === 19 ? `${s}+05:30` : `${s}+05:30`;
  const d = new Date(formatted);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

export function AdminMockEditor({
  initialData,
  initialQuestions = [],
  isEditingExisting = false,
  onSaveSuccess,
  onCancel,
}: AdminMockEditorProps) {
  // Form State
  const initialCategorySlugs =
    initialData?.category_slugs && initialData.category_slugs.length > 0
      ? initialData.category_slugs
      : initialData?.category_slug
      ? [initialData.category_slug]
      : ["wbcs"];

  const [formData, setFormData] = useState<MockTestFormData>({
    id: initialData?.id,
    title_en: initialData?.title_en || "",
    title_bn: initialData?.title_bn || "",
    category_slug: initialCategorySlugs[0] || "wbcs",
    category_slugs: initialCategorySlugs,
    is_featured: initialData?.is_featured ?? false,
    slug: initialData?.slug || "",
    description_en: initialData?.description_en || "",
    description_bn: initialData?.description_bn || "",
    subject: initialData?.subject || "Math",
    chapter: initialData?.chapter || "",
    suitable_for: initialData?.suitable_for || [
      "WBCS Prelims",
      "WBPSC Clerkship",
      "WBPSC Miscellaneous",
    ],
    exam_type: initialData?.exam_type || "FULL_MOCK",
    duration_minutes: initialData?.duration_minutes || 60,
    total_marks: initialData?.total_marks || 50,
    positive_marks_per_question: initialData?.positive_marks_per_question || 1.0,
    negative_marks_per_question: initialData?.negative_marks_per_question || 0.33,
    pass_percentage: initialData?.pass_percentage || 40,
    is_published: initialData?.is_published ?? true,
    is_free: initialData?.is_free ?? true,
    is_scheduled_event: initialData?.is_scheduled_event ?? false,
    scheduled_start_at: initialData?.scheduled_start_at
      ? formatToKolkataDatetimeLocal(initialData.scheduled_start_at)
      : "",
    scheduled_end_at: initialData?.scheduled_end_at
      ? formatToKolkataDatetimeLocal(initialData.scheduled_end_at)
      : "",
    syllabus_notes: initialData?.syllabus_notes || "",
  });

  // Staged Questions
  const [stagedQuestions, setStagedQuestions] = useState<QuestionRow[]>(initialQuestions);

  // Edit Single Question Modal State
  const [editingQuestionIndex, setEditingQuestionIndex] = useState<number | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Ingestion & Processing State
  const [isProcessing, setIsProcessing] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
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

  // Gemini AI Key (stored in localStorage — loaded via useEffect to avoid hydration mismatch)
  const [geminiApiKey, setGeminiApiKey] = useState("");

  // AI Solution Pre-Generation Pipeline State
  const [aiProgressExamId, setAiProgressExamId] = useState<string | null>(null);
  const [isAiProgressModalOpen, setIsAiProgressModalOpen] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("admin_gemini_api_key");
    if (stored) setGeminiApiKey(stored);
  }, []);

  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  // Dynamic Categories State
  const [categories, setCategories] = useState<CategoryOption[]>([
    { slug: "wbcs", name_en: "WBCS (Civil Service)", name_bn: "ডব্লিউবিসিএস" },
    { slug: "clerkship", name_en: "WBPSC Clerkship", name_bn: "ক্লার্কশিপ" },
    { slug: "wb-police", name_en: "WB Police SI & Constable", name_bn: "পশ্চিমবঙ্গ পুলিশ" },
    { slug: "primary-tet", name_en: "Primary TET", name_bn: "প্রাইমারি টেট" },
  ]);
  const [editingCategory, setEditingCategory] = useState<CategoryOption | null>(null);
  const [isNewCategoryModalOpen, setIsNewCategoryModalOpen] = useState(false);
  const [isManageTopicsModalOpen, setIsManageTopicsModalOpen] = useState(false);
  const [newCatNameEn, setNewCatNameEn] = useState("");
  const [newCatNameBn, setNewCatNameBn] = useState("");
  const [newCatSlug, setNewCatSlug] = useState("");
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);

  useEffect(() => {
    apiClient
      .getCategories()
      .then((cats) => {
        if (cats && cats.length > 0) {
          setCategories(
            cats.map((c) => ({
              id: c.id,
              slug: c.slug,
              name_en: c.name_en,
              name_bn: c.name_bn || "",
            }))
          );
        }
      })
      .catch(() => {
        // Fallback default list retained
      });
  }, []);

  const handleOpenNewCategory = () => {
    setEditingCategory(null);
    setNewCatNameEn("");
    setNewCatNameBn("");
    setNewCatSlug("");
    setIsNewCategoryModalOpen(true);
  };

  const handleOpenEditCategory = (cat: CategoryOption) => {
    setEditingCategory(cat);
    setNewCatNameEn(cat.name_en);
    setNewCatNameBn(cat.name_bn || "");
    setNewCatSlug(cat.slug);
    setIsNewCategoryModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatNameEn.trim()) return;

    const generatedSlug = (newCatSlug || newCatNameEn)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    setIsCreatingCategory(true);
    try {
      if (editingCategory) {
        const updated = await apiClient.updateCategory(editingCategory.slug || editingCategory.id!, {
          name_en: newCatNameEn.trim(),
          name_bn: newCatNameBn.trim() || null,
          slug: generatedSlug,
        });

        const updatedOption: CategoryOption = {
          id: updated.id,
          slug: updated.slug,
          name_en: updated.name_en,
          name_bn: updated.name_bn || null,
        };

        setCategories((prev) =>
          prev.map((c) => (c.slug === editingCategory.slug ? updatedOption : c))
        );

        // Update formData if the slug changed
        if (editingCategory.slug !== updated.slug) {
          setFormData((prev) => {
            const existing = prev.category_slugs || (prev.category_slug ? [prev.category_slug] : []);
            const updatedSlugs = existing.map((s) => (s === editingCategory.slug ? updated.slug : s));
            return {
              ...prev,
              category_slugs: updatedSlugs,
              category_slug: prev.category_slug === editingCategory.slug ? updated.slug : prev.category_slug,
            };
          });
        }

        notifyStatus({
          type: "success",
          text: `Category "${updated.name_en}" updated successfully!`,
        });
      } else {
        const created = await apiClient.createCategory({
          name_en: newCatNameEn.trim(),
          name_bn: newCatNameBn.trim() || null,
          slug: generatedSlug,
        });

        const newOption: CategoryOption = {
          id: created.id,
          slug: created.slug,
          name_en: created.name_en,
          name_bn: created.name_bn || null,
        };

        setCategories((prev) => [
          ...prev.filter((c) => c.slug !== created.slug),
          newOption,
        ]);

        // Auto-select the newly created category in the multi-select array
        setFormData((prev) => {
          const existing = prev.category_slugs || (prev.category_slug ? [prev.category_slug] : []);
          const updated = Array.from(new Set([...existing, created.slug]));
          return {
            ...prev,
            category_slugs: updated,
            category_slug: updated[0] || created.slug,
          };
        });

        notifyStatus({
          type: "success",
          text: `Category "${created.name_en}" created and auto-selected!`,
        });
      }

      setIsNewCategoryModalOpen(false);
      setEditingCategory(null);
      setNewCatNameEn("");
      setNewCatNameBn("");
      setNewCatSlug("");
    } catch (err: any) {
      notifyStatus({
        type: "error",
        text: err.message || (editingCategory ? "Failed to update category." : "Failed to create category."),
      });
    } finally {
      setIsCreatingCategory(false);
    }
  };

  const handleDeleteCategory = async (cat: CategoryOption) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete exam tag "${cat.name_en}"?\n\nThis will remove the tag from the system. Any mock tests currently tagged with it will remain safe and keep their other tags.`
    );
    if (!confirmed) return;

    try {
      await apiClient.deleteCategory(cat.slug || cat.id!);
      setCategories((prev) => prev.filter((c) => c.slug !== cat.slug));
      setFormData((prev) => {
        const existing = prev.category_slugs || (prev.category_slug ? [prev.category_slug] : []);
        const filtered = existing.filter((s) => s !== cat.slug);
        return {
          ...prev,
          category_slugs: filtered,
          category_slug: filtered[0] || "",
        };
      });
      notifyStatus({
        type: "success",
        text: `Category tag "${cat.name_en}" deleted successfully.`,
      });
    } catch (err: any) {
      notifyStatus({
        type: "error",
        text: err.message || "Failed to delete category.",
      });
    }
  };

  // Ingestion Source Language Selection Modal State
  const [selectedLanguageMode, setSelectedLanguageMode] =
    useState<SourceLanguageMode>("BILINGUAL");
  const [isLangModalOpen, setIsLangModalOpen] = useState(false);
  const [pendingUploadTarget, setPendingUploadTarget] = useState<"CSV" | "PDF" | null>(null);

  const handleTriggerUpload = (target: "CSV" | "PDF") => {
    setPendingUploadTarget(target);
    setIsLangModalOpen(true);
  };

  const handleSelectLanguageMode = (mode: SourceLanguageMode) => {
    setSelectedLanguageMode(mode);
    setIsLangModalOpen(false);
    if (pendingUploadTarget === "CSV") {
      csvInputRef.current?.click();
    } else if (pendingUploadTarget === "PDF") {
      pdfInputRef.current?.click();
    }
    setPendingUploadTarget(null);
  };

  const getAdminHeaders = () => {
    const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
  };

  // Helper: Enforce strict column mapping based on chosen language format
  const sanitizeQuestionsByLanguageMode = (
    rawQuestions: QuestionRow[],
    mode: SourceLanguageMode
  ): QuestionRow[] => {
    return rawQuestions.map((q) => {
      if (mode === "BENGALI_ONLY") {
        return {
          ...q,
          statement_en: null,
          option_a_en: null,
          option_b_en: null,
          option_c_en: null,
          option_d_en: null,
          explanation_en: null,
          statement_bn: q.statement_bn || q.statement_en || "",
          option_a_bn: q.option_a_bn || q.option_a_en || "",
          option_b_bn: q.option_b_bn || q.option_b_en || "",
          option_c_bn: q.option_c_bn || q.option_c_en || "",
          option_d_bn: q.option_d_bn || q.option_d_en || "",
        };
      }
      if (mode === "ENGLISH_ONLY") {
        return {
          ...q,
          statement_bn: null,
          option_a_bn: null,
          option_b_bn: null,
          option_c_bn: null,
          option_d_bn: null,
          explanation_bn: null,
          statement_en: q.statement_en || q.statement_bn || "",
          option_a_en: q.option_a_en || q.option_a_bn || "",
          option_b_en: q.option_b_en || q.option_b_bn || "",
          option_c_en: q.option_c_en || q.option_c_bn || "",
          option_d_en: q.option_d_en || q.option_d_bn || "",
        };
      }
      return q;
    });
  };

  // 1. Ingestion: Handle CSV/Excel File Upload
  const handleSheetUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setStatusMsg(null);

    const uploadFormData = new FormData();
    uploadFormData.append("file", file);
    uploadFormData.append("language_mode", selectedLanguageMode);

    try {
      const token = localStorage.getItem("admin_token");
      const res = await fetch(`${getApiBaseUrl()}/admin/upload-sheet`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: uploadFormData,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to parse question spreadsheet.");
      }

      const parsed: QuestionRow[] = await res.json();
      const sanitized = sanitizeQuestionsByLanguageMode(parsed, selectedLanguageMode);
      setStagedQuestions(sanitized);

      const cleanFileName = file.name
        .replace(/\.[^/.]+$/, "")
        .replace(/[_]+/g, " ")
        .replace(/[-]+/g, " ")
        .trim();

      setFormData((prev) => ({
        ...prev,
        title_en: prev.title_en || `${cleanFileName} Mock Test`,
        title_bn: prev.title_bn || `${cleanFileName} মক টেস্ট`,
        total_marks: sanitized.length * (prev.positive_marks_per_question || 1),
        duration_minutes: Math.max(15, Math.round(sanitized.length * 1.2)),
      }));

      notifyStatus({
        type: "success",
        text: `Successfully imported ${sanitized.length} questions from "${file.name}" in ${selectedLanguageMode} mode!`,
      });
    } catch (err: any) {
      notifyStatus({
        type: "error",
        text: err.message || "Failed to process question spreadsheet.",
      });
    } finally {
      if (csvInputRef.current) csvInputRef.current.value = "";
      setIsProcessing(false);
    }
  };

  // 2. Ingestion: Handle AI PDF Upload
  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setStatusMsg(null);

    const uploadFormData = new FormData();
    uploadFormData.append("file", file);
    uploadFormData.append("language_mode", selectedLanguageMode);

    try {
      const token = localStorage.getItem("admin_token");
      const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
      if (geminiApiKey.trim()) {
        headers["X-Gemini-Key"] = geminiApiKey.trim();
        localStorage.setItem("admin_gemini_api_key", geminiApiKey.trim());
      }

      let extracted: QuestionRow[] = [];
      // Primary: OpenAI gpt-4o-mini chunked bilingual parser preview
      const previewRes = await fetch(`${getApiBaseUrl()}/admin/ingest-pdf/preview`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: uploadFormData,
      });

      if (previewRes.ok) {
        const previewData = await previewRes.json();
        extracted = previewData.questions || [];
      } else {
        // Fallback to extract-pdf endpoint
        const res = await fetch(`${getApiBaseUrl()}/admin/ai/extract-pdf`, {
          method: "POST",
          headers,
          body: uploadFormData,
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || "Failed to extract questions from PDF.");
        }

        extracted = await res.json();
      }

      const sanitized = sanitizeQuestionsByLanguageMode(extracted, selectedLanguageMode);
      setStagedQuestions(sanitized);

      const cleanFileName = file.name
        .replace(/\.[^/.]+$/, "")
        .replace(/[_.]+$/, "")
        .replace(/[-_]+/g, " ")
        .trim();

      setFormData((prev) => ({
        ...prev,
        title_en: prev.title_en || `${cleanFileName} (PYQ Exam)`,
        title_bn: prev.title_bn || `${cleanFileName} (বিগত বছরের প্রশ্নপত্র)`,
        total_marks: sanitized.length * (prev.positive_marks_per_question || 1),
        duration_minutes: Math.max(15, Math.round(sanitized.length * 1.2)),
      }));

      const reviewCount = sanitized.filter((q) => q.needs_review).length;
      notifyStatus({
        type: "success",
        text: `AI extracted ${sanitized.length} questions from "${file.name}"!${
          reviewCount > 0 ? ` (${reviewCount} flagged for review)` : " Verified bilingual."
        }`,
      });
    } catch (err: any) {
      notifyStatus({
        type: "error",
        text: err.message || "Failed to extract questions using AI.",
      });
    } finally {
      if (pdfInputRef.current) pdfInputRef.current.value = "";
      setIsProcessing(false);
    }
  };

  // 3. Ingestion: Add Question Manually
  const handleAddQuestionManually = () => {
    const newQ: QuestionRow = {
      statement_en: "New Question Statement",
      statement_bn: "",
      option_a_en: "Option A",
      option_a_bn: "",
      option_b_en: "Option B",
      option_b_bn: "",
      option_c_en: "Option C",
      option_c_bn: "",
      option_d_en: "Option D",
      option_d_bn: "",
      correct_option: "A",
      explanation_en: "",
      explanation_bn: "",
      difficulty: "MEDIUM",
    };

    const newIndex = stagedQuestions.length;
    setStagedQuestions([...stagedQuestions, newQ]);
    setEditingQuestionIndex(newIndex);
    setIsEditModalOpen(true);
  };

  // 4. Download Sample CSV Template
  const handleDownloadTemplate = async () => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/template/csv`, {
        headers: getAdminHeaders(),
      });
      if (!res.ok) throw new Error("Failed to download template");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "wbpsc_question_template.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      notifyStatus({ type: "error", text: "Could not download CSV template." });
    }
  };

  // Row Edit & Delete Handlers
  const handleOpenEditRow = (index: number) => {
    setEditingQuestionIndex(index);
    setIsEditModalOpen(true);
  };

  const handleSaveQuestionRow = (updatedQuestion: QuestionRow, index: number) => {
    const updated = [...stagedQuestions];
    updated[index] = updatedQuestion;
    setStagedQuestions(updated);
    setIsEditModalOpen(false);
    setEditingQuestionIndex(null);
    notifyStatus({
      type: "success",
      text: `Saved changes to Question #${index + 1}.`,
    });
  };

  const handleDeleteRow = (index: number) => {
    if (!confirm(`Are you sure you want to delete Question #${index + 1}?`)) return;
    const updated = stagedQuestions.filter((_, i) => i !== index);
    setStagedQuestions(updated);
  };

  const handleBulkDelete = (indices: number[]) => {
    if (indices.length === 0) return;
    if (!confirm(`Are you sure you want to delete ${indices.length} selected question(s)?`)) return;
    const indicesSet = new Set(indices);
    setStagedQuestions((prev) => prev.filter((_, i) => !indicesSet.has(i)));
    notifyStatus({
      type: "success",
      text: `Deleted ${indices.length} question(s).`,
    });
  };

  const handleBulkSetDifficulty = (
    indices: number[],
    difficulty: "EASY" | "MEDIUM" | "HARD"
  ) => {
    if (indices.length === 0) return;
    const indicesSet = new Set(indices);
    setStagedQuestions((prev) =>
      prev.map((q, i) => (indicesSet.has(i) ? { ...q, difficulty } : q))
    );
    notifyStatus({
      type: "success",
      text: `Updated difficulty to ${difficulty} for ${indices.length} question(s).`,
    });
  };

  const handleExportQuestionsCsv = () => {
    if (stagedQuestions.length === 0) {
      notifyStatus({ type: "error", text: "No questions to export." });
      return;
    }
    const headers = [
      "statement_en",
      "statement_bn",
      "option_a_en",
      "option_a_bn",
      "option_b_en",
      "option_b_bn",
      "option_c_en",
      "option_c_bn",
      "option_d_en",
      "option_d_bn",
      "correct_option",
      "explanation_en",
      "explanation_bn",
      "difficulty",
    ];

    const escapeCsv = (val: string | null | undefined) => {
      if (val === null || val === undefined) return '""';
      const s = String(val).replace(/"/g, '""');
      return `"${s}"`;
    };

    const rows = stagedQuestions.map((q) =>
      [
        escapeCsv(q.statement_en),
        escapeCsv(q.statement_bn),
        escapeCsv(q.option_a_en),
        escapeCsv(q.option_a_bn),
        escapeCsv(q.option_b_en),
        escapeCsv(q.option_b_bn),
        escapeCsv(q.option_c_en),
        escapeCsv(q.option_c_bn),
        escapeCsv(q.option_d_en),
        escapeCsv(q.option_d_bn),
        escapeCsv(q.correct_option),
        escapeCsv(q.explanation_en),
        escapeCsv(q.explanation_bn),
        escapeCsv(q.difficulty),
      ].join(",")
    );

    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const fileName = (formData.slug || formData.title_en || "questions")
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "_");
    a.download = `${fileName}_export.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);

    notifyStatus({
      type: "success",
      text: `Exported ${stagedQuestions.length} questions to CSV (UTF-8 BOM).`,
    });
  };

  // Final Form Submission
  const handleFormSubmit = async (publishLive: boolean) => {
    if (!formData.title_en.trim()) {
      notifyStatus({ type: "error", text: "Please provide an English title for the mock test." });
      return;
    }

    if (publishLive && stagedQuestions.length === 0) {
      notifyStatus({
        type: "error",
        text: "Please add or import at least 1 question before publishing this mock test live.",
      });
      return;
    }

    // Validation for scheduled live event
    let startIso: string | null = null;
    let endIso: string | null = null;

    if (formData.is_scheduled_event) {
      if (!formData.scheduled_start_at || !formData.scheduled_start_at.trim()) {
        notifyStatus({
          type: "error",
          text: "Live Window Start date and time is required when 'Schedule as Live Event' is enabled.",
        });
        return;
      }
      if (!formData.scheduled_end_at || !formData.scheduled_end_at.trim()) {
        notifyStatus({
          type: "error",
          text: "Live Window End date and time is required when 'Schedule as Live Event' is enabled.",
        });
        return;
      }

      startIso = parseKolkataInputToISO(formData.scheduled_start_at);
      endIso = parseKolkataInputToISO(formData.scheduled_end_at);

      if (!startIso || !endIso) {
        notifyStatus({
          type: "error",
          text: "Invalid start or end date/time format. Please select valid dates.",
        });
        return;
      }

      if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
        notifyStatus({
          type: "error",
          text: "Live Window End time must be later than Live Window Start time.",
        });
        return;
      }
    }

    setIsProcessing(true);
    setStatusMsg(null);

    try {
      const selectedCategories =
        formData.category_slugs && formData.category_slugs.length > 0
          ? formData.category_slugs
          : [formData.category_slug || "wbcs"];

      const payload = {
        ...formData,
        category_slug: selectedCategories[0] || "wbcs",
        category_slugs: selectedCategories,
        is_published: publishLive,
        is_featured: formData.is_featured ?? false,
        is_scheduled_event: Boolean(formData.is_scheduled_event),
        scheduled_start_at: formData.is_scheduled_event ? startIso : null,
        scheduled_end_at: formData.is_scheduled_event ? endIso : null,
        syllabus_notes: formData.syllabus_notes || null,
        questions: stagedQuestions,
      };

      const res = await fetch(`${getApiBaseUrl()}/admin/mock-tests/setup`, {
        method: "POST",
        headers: getAdminHeaders(),
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to save mock test.");
      }

      const created = await res.json();
      onSaveSuccess(created);
    } catch (err: any) {
      notifyStatus({
        type: "error",
        text: err.message || "Failed to save mock test to database.",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleTriggerAiPreGeneration = async () => {
    if (stagedQuestions.length === 0) {
      notifyStatus({
        type: "error",
        text: "Please import or add questions before triggering AI solution generation.",
      });
      return;
    }

    setIsProcessing(true);
    setStatusMsg(null);

    try {
      const payload: any = {
        id: formData.id || undefined,
        title_en: formData.title_en || "Mock Test (Draft)",
        title_bn: formData.title_bn || "মক টেস্ট (খসড়া)",
        category_slug: formData.category_slug || "wbcs",
        slug: formData.slug || undefined,
        description_en: formData.description_en,
        description_bn: formData.description_bn,
        subject: formData.subject,
        chapter: formData.chapter,
        suitable_for: formData.suitable_for,
        exam_type: formData.exam_type,
        duration_minutes: formData.duration_minutes,
        total_marks: formData.total_marks,
        positive_marks_per_question: formData.positive_marks_per_question,
        negative_marks_per_question: formData.negative_marks_per_question,
        pass_percentage: formData.pass_percentage,
        is_published: false,
        is_free: formData.is_free,
        pregenerate_ai_solutions: true,
        questions: stagedQuestions,
      };

      const res = await fetch(`${getApiBaseUrl()}/admin/mock-tests/setup`, {
        method: "POST",
        headers: getAdminHeaders(),
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to initialize AI solution pre-generation.");
      }

      const created = await res.json();
      setFormData((prev) => ({ ...prev, id: created.id, slug: created.slug }));
      setAiProgressExamId(created.id);
      setIsAiProgressModalOpen(true);
    } catch (err: any) {
      notifyStatus({
        type: "error",
        text: err.message || "Failed to start AI solution pre-generation.",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAiPreGenComplete = async () => {
    setIsAiProgressModalOpen(false);
    if (!aiProgressExamId) return;

    try {
      const res = await fetch(`${getApiBaseUrl()}/admin/exams/${aiProgressExamId}`, {
        headers: getAdminHeaders(),
      });
      if (res.ok) {
        const detail = await res.json();
        if (detail.questions && Array.isArray(detail.questions)) {
          const reloaded: QuestionRow[] = detail.questions.map((q: any) => ({
            question_id: q.question_id,
            statement_en: q.statement_en,
            statement_bn: q.statement_bn,
            option_a_en: q.options?.find((o: any) => o.option_key === "A")?.text_en || "",
            option_a_bn: q.options?.find((o: any) => o.option_key === "A")?.text_bn || "",
            option_b_en: q.options?.find((o: any) => o.option_key === "B")?.text_en || "",
            option_b_bn: q.options?.find((o: any) => o.option_key === "B")?.text_bn || "",
            option_c_en: q.options?.find((o: any) => o.option_key === "C")?.text_en || "",
            option_c_bn: q.options?.find((o: any) => o.option_key === "C")?.text_bn || "",
            option_d_en: q.options?.find((o: any) => o.option_key === "D")?.text_en || "",
            option_d_bn: q.options?.find((o: any) => o.option_key === "D")?.text_bn || "",
            correct_option: q.correct_option_key || "A",
            explanation_en: q.explanation_en,
            explanation_bn: q.explanation_bn,
            difficulty: q.difficulty,
          }));
          setStagedQuestions(reloaded);
        }
      }
      notifyStatus({
        type: "success",
        text: "✨ AI solutions generated and missing bilingual translations filled! Review updated questions below before publishing live.",
      });
    } catch (err) {
      console.error("Failed to reload exam questions:", err);
    }
  };

  const handleTranslateMissingLanguages = async () => {
    if (stagedQuestions.length === 0) {
      notifyStatus({
        type: "error",
        text: "Please import or add questions before translating missing languages.",
      });
      return;
    }

    setIsTranslating(true);
    setStatusMsg(null);

    try {
      let examId = formData.id;

      // If exam hasn't been saved yet, auto-save staged questions first as draft
      if (!examId) {
        const setupPayload: any = {
          title_en: formData.title_en || "Mock Test (Draft)",
          title_bn: formData.title_bn || "মক টেস্ট (খসড়া)",
          category_slug: formData.category_slug || "wbcs",
          slug: formData.slug || undefined,
          description_en: formData.description_en,
          description_bn: formData.description_bn,
          subject: formData.subject,
          chapter: formData.chapter,
          suitable_for: formData.suitable_for,
          exam_type: formData.exam_type,
          duration_minutes: formData.duration_minutes,
          total_marks: formData.total_marks,
          positive_marks_per_question: formData.positive_marks_per_question,
          negative_marks_per_question: formData.negative_marks_per_question,
          pass_percentage: formData.pass_percentage,
          is_published: false,
          is_free: formData.is_free,
          questions: stagedQuestions,
        };

        const setupRes = await fetch(`${getApiBaseUrl()}/admin/mock-tests/setup`, {
          method: "POST",
          headers: getAdminHeaders(),
          body: JSON.stringify(setupPayload),
        });

        if (!setupRes.ok) {
          const err = await setupRes.json().catch(() => ({}));
          throw new Error(err.detail || "Failed to stage draft test before translation.");
        }

        const created = await setupRes.json();
        examId = created.id;
        setFormData((prev) => ({ ...prev, id: created.id, slug: created.slug }));
      }

      // Call the new translate-missing endpoint
      const headers = getAdminHeaders();
      const res = await fetch(`${getApiBaseUrl()}/admin/exams/${examId}/translate-missing`, {
        method: "POST",
        headers,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to translate missing languages.");
      }

      const result = await res.json();

      // Trigger data re-fetch so data table updates immediately to show populated bilingual text
      const fetchRes = await fetch(`${getApiBaseUrl()}/admin/exams/${examId}`, {
        headers: getAdminHeaders(),
      });

      if (fetchRes.ok) {
        const detail = await fetchRes.json();
        if (detail.questions && Array.isArray(detail.questions)) {
          const reloaded: QuestionRow[] = detail.questions.map((q: any) => ({
            question_id: q.question_id,
            statement_en: q.statement_en,
            statement_bn: q.statement_bn,
            option_a_en: q.options?.find((o: any) => o.option_key === "A")?.text_en || "",
            option_a_bn: q.options?.find((o: any) => o.option_key === "A")?.text_bn || "",
            option_b_en: q.options?.find((o: any) => o.option_key === "B")?.text_en || "",
            option_b_bn: q.options?.find((o: any) => o.option_key === "B")?.text_bn || "",
            option_c_en: q.options?.find((o: any) => o.option_key === "C")?.text_en || "",
            option_c_bn: q.options?.find((o: any) => o.option_key === "C")?.text_bn || "",
            option_d_en: q.options?.find((o: any) => o.option_key === "D")?.text_en || "",
            option_d_bn: q.options?.find((o: any) => o.option_key === "D")?.text_bn || "",
            correct_option: q.correct_option_key || "A",
            explanation_en: q.explanation_en,
            explanation_bn: q.explanation_bn,
            difficulty: q.difficulty,
          }));
          setStagedQuestions(reloaded);
        }
      }

      notifyStatus({
        type: "success",
        text: `✨ ${result.message || `Translated ${result.translated_count} questions into missing languages.`}`,
      });
    } catch (err: any) {
      notifyStatus({
        type: "error",
        text: err.message || "Failed to translate missing languages.",
      });
    } finally {
      setIsTranslating(false);
    }
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Hidden File Inputs */}
      <input
        type="file"
        ref={csvInputRef}
        onChange={handleSheetUpload}
        accept=".csv, .xlsx, .xls"
        className="hidden"
      />
      <input
        type="file"
        ref={pdfInputRef}
        onChange={handlePdfUpload}
        accept=".pdf"
        className="hidden"
      />

      {/* Top Navigation & Status Bar: Clean White Sticky Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white border border-slate-200 shadow-sm p-4 rounded-2xl sticky top-2 z-30">
        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-black text-slate-700 hover:text-slate-950 bg-slate-100 hover:bg-slate-200 px-3.5 py-2 rounded-xl border border-slate-300 transition-colors flex items-center space-x-1 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            Back to Catalog
          </button>

          <div className="h-6 w-px bg-slate-200 shrink-0" />

          <div>
            <h1 className="text-base font-black text-slate-900">
              {isEditingExisting ? "Edit Mock Test" : "Create New Mock Test"}
            </h1>
            <p className="text-xs text-slate-500 font-medium">
              Establish metadata, import bilingual questions, and publish.
            </p>
          </div>
        </div>

        {/* Action Buttons (Right-aligned on desktop) */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 md:justify-end">
          <button
            type="button"
            disabled={isProcessing || stagedQuestions.length === 0}
            onClick={handleTriggerAiPreGeneration}
            className="text-xs font-black bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border-2 border-indigo-200 px-3.5 py-2 rounded-xl transition-all shadow-xs flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer"
            title="Generates step-by-step derivations and automatically fills missing bilingual translations"
          >
            <Sparkles className="w-4 h-4 text-indigo-600" />
            <span>Run AI (Generate Solutions &amp; Missing Translations)</span>
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => handleFormSubmit(false)}
            className="text-xs font-black bg-slate-100 hover:bg-slate-200 text-slate-800 border-2 border-slate-300 px-4 py-2 rounded-xl transition-all shadow-xs flex items-center space-x-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4 text-slate-600" />
            <span>Save as Draft</span>
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => handleFormSubmit(true)}
            className="text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-xl transition-all shadow-sm flex items-center space-x-1.5 cursor-pointer"
          >
            <CheckCircle className="w-4 h-4 stroke-[2.5]" />
            <span>Publish Mock Test Live</span>
          </button>
        </div>
      </div>

      {/* Notification Banner */}
      {statusMsg && (
        <div
          className={`p-4 rounded-xl border-2 flex items-center justify-between text-xs font-bold animate-in fade-in shadow-xs ${
            statusMsg.type === "success"
              ? "bg-emerald-100 border-emerald-500 text-emerald-950"
              : "bg-rose-100 border-rose-500 text-rose-950"
          }`}
        >
          <div className="flex items-center space-x-2">
            {statusMsg.type === "success" ? (
              <CheckCircle className="w-5 h-5 text-emerald-700 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-700 flex-shrink-0" />
            )}
            <span className="font-extrabold">{statusMsg.text}</span>
          </div>
          <button
            onClick={() => setStatusMsg(null)}
            className="p-1 hover:bg-black/10 rounded transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SECTION 1: MOCK TEST METADATA CARD */}
      <Card className="p-5 sm:p-6 bg-white border-2 border-slate-300 rounded-2xl shadow-xs space-y-5">
        <div className="flex items-center justify-between border-b-2 border-slate-200 pb-3 bg-slate-50 -mx-5 -mt-5 p-4 rounded-t-2xl">
          <div className="flex items-center space-x-2">
            <Layers className="w-5 h-5 text-blue-700" />
            <h2 className="text-sm font-black text-slate-950 uppercase tracking-wide">
              1. Mock Test Metadata &amp; Syllabus Taxonomy
            </h2>
          </div>
          <span className="text-xs font-black bg-slate-200 text-slate-800 px-2.5 py-1 rounded-md">
            Step 1 of 2
          </span>
        </div>

        {/* Title Dual-Input (English & Bengali) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-black text-slate-950 uppercase tracking-wide block mb-1">
              Test Title (English) *
            </label>
            <input
              type="text"
              required
              value={formData.title_en}
              onChange={(e) => setFormData({ ...formData, title_en: e.target.value })}
              placeholder="e.g. WBCS Prelims 2026 Speed Drill"
              className="w-full px-3 py-2 text-xs sm:text-sm font-bold border-2 border-slate-300 rounded-xl focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600 bg-white text-slate-950"
            />
          </div>

          <div>
            <label className="text-xs font-black text-slate-950 uppercase tracking-wide block mb-1 font-bengali">
              পরীক্ষার নাম (Bengali Title) *
            </label>
            <input
              type="text"
              required
              dir="ltr"
              value={formData.title_bn}
              onChange={(e) => setFormData({ ...formData, title_bn: e.target.value })}
              placeholder="যেমন: ডব্লিউবিসিএস প্রিলিমস ২০২৬ ফুল মক টেস্ট ১"
              className="w-full px-3 py-2 text-xs sm:text-sm font-bold border-2 border-slate-300 rounded-xl font-bengali leading-[1.68] focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600 bg-white text-slate-950"
            />
          </div>
        </div>

        {/* Syllabus Taxonomy & Subject Hierarchy */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-slate-100 rounded-xl border-2 border-slate-200">
          <div>
            <label className="text-xs font-black text-slate-950 uppercase tracking-wide block mb-1">
              Major Subject
            </label>
            <select
              value={formData.subject || "Math"}
              onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
              className="w-full px-3 py-2 text-xs font-black border-2 border-slate-300 rounded-lg bg-white text-slate-950 focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
            >
              <option value="Math">Math (গণিত)</option>
              <option value="English">English (ইংরেজি)</option>
              <option value="Reasoning">Reasoning (জিআই ও লজিক)</option>
              <option value="GK">General Studies / GK (সাধারণ জ্ঞান)</option>
            </select>
          </div>

          <TopicSelect
            value={formData.chapter || ""}
            subject={formData.subject || "Math"}
            onChange={(selectedTopic) =>
              setFormData({ ...formData, chapter: selectedTopic })
            }
            onOpenManageTopics={() => setIsManageTopicsModalOpen(true)}
          />

          <CategoryMultiSelect
            categories={categories}
            selectedSlugs={
              formData.category_slugs && formData.category_slugs.length > 0
                ? formData.category_slugs
                : formData.category_slug
                ? [formData.category_slug]
                : ["wbcs"]
            }
            onChange={(selected) =>
              setFormData({
                ...formData,
                category_slugs: selected,
                category_slug: selected[0] || "wbcs",
              })
            }
            onOpenNewCategory={handleOpenNewCategory}
            onEditCategory={handleOpenEditCategory}
            onDeleteCategory={handleDeleteCategory}
          />
        </div>

        {/* Exam Parameters: Duration, Total Marks, Positive, Negative, Feature */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <div>
            <label className="text-xs font-black text-slate-950 uppercase tracking-wide block mb-1">
              Duration (Minutes)
            </label>
            <input
              type="number"
              min={5}
              value={formData.duration_minutes}
              onChange={(e) =>
                setFormData({ ...formData, duration_minutes: parseInt(e.target.value) || 0 })
              }
              className="w-full px-3 py-2 text-xs font-black border-2 border-slate-300 rounded-lg bg-white text-slate-950"
            />
          </div>

          <div>
            <label className="text-xs font-black text-slate-950 uppercase tracking-wide block mb-1">
              Total Marks
            </label>
            <input
              type="number"
              step="0.5"
              value={formData.total_marks}
              onChange={(e) =>
                setFormData({ ...formData, total_marks: parseFloat(e.target.value) || 0 })
              }
              className="w-full px-3 py-2 text-xs font-black border-2 border-slate-300 rounded-lg bg-white text-slate-950"
            />
          </div>

          <div>
            <label className="text-xs font-black text-slate-950 uppercase tracking-wide block mb-1">
              Positive Mark / Question
            </label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              value={formData.positive_marks_per_question ?? 1.0}
              onChange={(e) => {
                const pos = parseFloat(e.target.value) || 1.0;
                setFormData({
                  ...formData,
                  positive_marks_per_question: pos,
                  total_marks:
                    stagedQuestions.length > 0
                      ? stagedQuestions.length * pos
                      : formData.total_marks,
                });
              }}
              className="w-full px-3 py-2 text-xs font-black border-2 border-slate-300 rounded-lg bg-white text-slate-950 focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
            />
          </div>

          <div>
            <label className="text-xs font-black text-slate-950 uppercase tracking-wide block mb-1">
              Negative Mark / Question
            </label>
            <input
              type="number"
              step="0.01"
              value={formData.negative_marks_per_question}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  negative_marks_per_question: parseFloat(e.target.value) || 0,
                })
              }
              className="w-full px-3 py-2 text-xs font-black border-2 border-slate-300 rounded-lg bg-white text-slate-950 focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600"
            />
          </div>

          <div>
            <label className="text-xs font-black text-slate-950 uppercase tracking-wide block mb-1">
              Front Page Feature
            </label>
            <button
              type="button"
              onClick={() =>
                setFormData({ ...formData, is_featured: !formData.is_featured })
              }
              className={`w-full px-3 py-2 text-xs font-black border-2 rounded-lg flex items-center justify-center gap-1.5 transition-all min-h-[38px] ${
                formData.is_featured
                  ? "bg-amber-100 text-amber-950 border-amber-500 shadow-2xs font-black"
                  : "bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200"
              }`}
            >
              <Star
                className={`w-3.5 h-3.5 ${
                  formData.is_featured
                    ? "text-amber-600 fill-amber-500"
                    : "text-slate-400"
                }`}
              />
              <span>{formData.is_featured ? "FEATURED" : "STANDARD"}</span>
            </button>
          </div>

          {/* Live & Scheduled Event Controls */}
          <div className="col-span-2 sm:col-span-5 pt-3 border-t-2 border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div>
                <label className="text-xs font-black text-slate-950 uppercase tracking-wide flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-rose-600" />
                  <span>Schedule as Live Event (Weekend Coaching / Mega Mock)</span>
                </label>
                <p className="text-[11px] text-slate-500 font-medium">
                  When enabled, this mock appears in the /live-tests arena with a live countdown and 100% free live entry.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={formData.is_scheduled_event}
                onClick={() =>
                  setFormData({
                    ...formData,
                    is_scheduled_event: !formData.is_scheduled_event,
                  })
                }
                className={`px-3 py-1.5 text-xs font-bold rounded-xl flex items-center gap-2.5 transition-all border cursor-pointer shrink-0 ${
                  formData.is_scheduled_event
                    ? "bg-rose-50 border-rose-300 text-rose-900 shadow-xs"
                    : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="text-xs font-bold">
                  {formData.is_scheduled_event ? "On — Scheduled Live Event" : "Off — Regular On-Demand Mock"}
                </span>
                <span
                  className={`w-9 h-5 rounded-full transition-colors relative flex items-center p-0.5 ${
                    formData.is_scheduled_event ? "bg-rose-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                      formData.is_scheduled_event ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </span>
              </button>
            </div>

            {formData.is_scheduled_event && (
              <div className="p-4 bg-rose-50/50 border-2 border-rose-200 rounded-xl space-y-3 animate-in fade-in duration-200">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-black text-slate-900 uppercase tracking-wide block mb-1">
                      Live Window Start (IST) <span className="text-rose-600 font-extrabold">*</span>
                    </label>
                    <input
                      type="datetime-local"
                      value={formData.scheduled_start_at || ""}
                      onChange={(e) =>
                        setFormData({ ...formData, scheduled_start_at: e.target.value })
                      }
                      className="w-full text-xs font-bold border-2 border-slate-300 rounded-lg p-2.5 focus:border-rose-500 bg-white"
                    />
                    <span className="text-[10px] text-slate-500 mt-0.5 block font-medium">
                      Indian Standard Time (Asia/Kolkata, UTC+05:30)
                    </span>
                  </div>

                  <div>
                    <label className="text-[11px] font-black text-slate-900 uppercase tracking-wide block mb-1">
                      Live Window End (IST) <span className="text-rose-600 font-extrabold">*</span>
                    </label>
                    <input
                      type="datetime-local"
                      value={formData.scheduled_end_at || ""}
                      onChange={(e) =>
                        setFormData({ ...formData, scheduled_end_at: e.target.value })
                      }
                      className="w-full text-xs font-bold border-2 border-slate-300 rounded-lg p-2.5 focus:border-rose-500 bg-white"
                    />
                    <span className="text-[10px] text-slate-500 mt-0.5 block font-medium">
                      Window closes &amp; state ranking commences
                    </span>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-black text-slate-900 uppercase tracking-wide block mb-1">
                    Weekly Syllabus Breakdown Notes (Shown on countdown card)
                  </label>
                  <textarea
                    rows={2}
                    value={formData.syllabus_notes || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, syllabus_notes: e.target.value })
                    }
                    placeholder="e.g. Week 4 Live Test: Modern Indian History (1857-1947), Indian Polity Articles 1-51A, Arithmetic Profit & Loss."
                    className="w-full text-xs font-semibold border-2 border-slate-300 rounded-lg p-2.5 focus:border-rose-500 bg-white"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* SECTION 2: QUESTION MANAGEMENT & INGESTION CARD */}
      <Card className="p-5 sm:p-6 bg-white border-2 border-slate-300 rounded-2xl shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-200 pb-3 bg-slate-50 -mx-5 -mt-5 p-4 rounded-t-2xl">
          <div className="flex items-center space-x-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
            <h2 className="text-sm font-black text-slate-950 uppercase tracking-wide">
              2. Question Management ({stagedQuestions.length} Questions)
            </h2>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handleExportQuestionsCsv}
              disabled={stagedQuestions.length === 0}
              className="text-xs font-black text-blue-800 hover:text-blue-950 bg-blue-50 hover:bg-blue-100 border-2 border-blue-200 px-3 py-1.5 rounded-lg flex items-center space-x-1 transition-colors disabled:opacity-50"
              title="Export all staged questions with UTF-8 BOM encoding for Excel/Bengali"
            >
              <Download className="w-4 h-4 mr-1 text-blue-600" />
              Export Questions (CSV)
            </button>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="text-xs font-black text-slate-800 hover:text-slate-950 bg-white hover:bg-slate-100 border-2 border-slate-300 px-3 py-1.5 rounded-lg flex items-center space-x-1 transition-colors"
            >
              <Download className="w-4 h-4 mr-1 text-slate-600" />
              Download CSV Template
            </button>
          </div>
        </div>

        {/* THE "IMPORT QUESTIONS" ACTION BAR WITH ACCESSIBLE WCAG-COMPLIANT COLORS */}
        <div className="p-4 bg-slate-100 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold text-slate-800 block">
              Import Questions into this Mock Test
            </span>
            <span className="text-[11px] text-slate-500 font-medium">
              Upload spreadsheets, run AI OCR on question paper PDFs, or add questions manually.
            </span>
          </div>

          {/* Action Buttons with Accessible Color Patterns */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Primary Action: Upload CSV / Excel (Emerald Green) */}
            <button
              type="button"
              disabled={isProcessing || isTranslating}
              onClick={() => handleTriggerUpload("CSV")}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-sm text-xs px-3.5 py-2 rounded-lg flex items-center space-x-1.5 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>📥 Upload CSV/Excel</span>
            </button>

            {/* One-Click AI Translation: Translate Missing Languages */}
            <button
              type="button"
              disabled={isProcessing || isTranslating || stagedQuestions.length === 0}
              onClick={handleTranslateMissingLanguages}
              className="bg-brand-primary/10 text-brand-primary hover:bg-brand-primary hover:text-white px-4 py-2 rounded-lg font-semibold flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed text-xs"
            >
              {isTranslating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Translating Languages...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Translate Missing Languages</span>
                </>
              )}
            </button>

            {/* Secondary Action: AI PDF Ingestion (Indigo Magic) */}
            <button
              type="button"
              disabled={isProcessing || isTranslating}
              onClick={() => handleTriggerUpload("PDF")}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium shadow-sm text-xs px-3.5 py-2 rounded-lg flex items-center space-x-1.5 transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>AI PDF Ingestion</span>
            </button>

            {/* Tertiary Action: Add Question Manually (High-Contrast Outline) */}
            <button
              type="button"
              disabled={isProcessing || isTranslating}
              onClick={handleAddQuestionManually}
              className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium shadow-sm text-xs px-3.5 py-2 rounded-lg flex items-center space-x-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Question Manually</span>
            </button>
          </div>
        </div>

        {/* Spreadsheet Preview Grid */}
        <QuestionPreviewTable
          questions={stagedQuestions}
          onEdit={handleOpenEditRow}
          onDelete={handleDeleteRow}
          onBulkDelete={handleBulkDelete}
          onBulkSetDifficulty={handleBulkSetDifficulty}
          onClearAll={() => setStagedQuestions([])}
          onAddQuestion={handleAddQuestionManually}
          onImportPdf={() => handleTriggerUpload("PDF")}
        />
      </Card>

      {/* SINGLE QUESTION FOCUS MODAL */}
      <SingleQuestionEditModal
        isOpen={isEditModalOpen}
        questionIndex={editingQuestionIndex}
        initialQuestion={
          editingQuestionIndex !== null ? stagedQuestions[editingQuestionIndex] : null
        }
        onSave={handleSaveQuestionRow}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingQuestionIndex(null);
        }}
      />

      {/* LANGUAGE FORMAT SELECTOR MODAL */}
      {isLangModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border-2 border-slate-300 overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b-2 border-slate-800">
              <div className="flex items-center space-x-2.5">
                <span className="p-2 bg-indigo-600 text-white rounded-xl shadow-xs">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-white">
                    Select Source Document Language
                  </h3>
                  <p className="text-xs text-slate-300 font-medium">
                    Choose file format before uploading {pendingUploadTarget === "PDF" ? "PDF" : "Spreadsheet"}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsLangModalOpen(false);
                  setPendingUploadTarget(null);
                }}
                className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors"
                title="Cancel"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Options */}
            <div className="p-5 space-y-3 bg-slate-50">
              <p className="text-xs font-bold text-slate-700 mb-1">
                How are the questions formatted in your document?
              </p>

              {/* Option 1: Bilingual */}
              <button
                type="button"
                onClick={() => handleSelectLanguageMode("BILINGUAL")}
                className="w-full text-left p-3.5 rounded-xl border-2 border-slate-300 bg-white hover:border-emerald-600 hover:bg-emerald-50/40 transition-all group shadow-2xs flex items-start space-x-3 cursor-pointer"
              >
                <span className="text-xl p-1.5 bg-emerald-100 rounded-lg group-hover:scale-105 transition-transform">
                  🌐
                </span>
                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-950 group-hover:text-emerald-950">
                      Bilingual (English &amp; Bengali)
                    </span>
                    <span className="text-[10px] font-black bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md border border-emerald-300">
                      Dual Columns
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 font-medium leading-relaxed">
                    Expects standard dual columns for English and Bengali. Maps statements and options directly to both language fields.
                  </p>
                </div>
              </button>

              {/* Option 2: English Only */}
              <button
                type="button"
                onClick={() => handleSelectLanguageMode("ENGLISH_ONLY")}
                className="w-full text-left p-3.5 rounded-xl border-2 border-slate-300 bg-white hover:border-blue-600 hover:bg-blue-50/40 transition-all group shadow-2xs flex items-start space-x-3 cursor-pointer"
              >
                <span className="text-xl p-1.5 bg-blue-100 rounded-lg group-hover:scale-105 transition-transform">
                  🇬🇧
                </span>
                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-950 group-hover:text-blue-950">
                      English Only
                    </span>
                    <span className="text-[10px] font-black bg-blue-100 text-blue-800 px-2 py-0.5 rounded-md border border-blue-300">
                      Monolingual EN
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 font-medium leading-relaxed">
                    Maps single-column data <span className="font-bold text-slate-900">ONLY to English fields</span>. Bengali fields will remain empty for auto-translation.
                  </p>
                </div>
              </button>

              {/* Option 3: Bengali Only */}
              <button
                type="button"
                onClick={() => handleSelectLanguageMode("BENGALI_ONLY")}
                className="w-full text-left p-3.5 rounded-xl border-2 border-slate-300 bg-white hover:border-indigo-600 hover:bg-indigo-50/40 transition-all group shadow-2xs flex items-start space-x-3 cursor-pointer"
              >
                <span className="text-xl p-1.5 bg-indigo-100 rounded-lg group-hover:scale-105 transition-transform">
                  🇮🇳
                </span>
                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-950 font-bengali group-hover:text-indigo-950">
                      বাংলা Only (Bengali Only)
                    </span>
                    <span className="text-[10px] font-black bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-md border border-indigo-300">
                      Monolingual BN
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 font-medium leading-relaxed">
                    Maps single-column data <span className="font-bold text-slate-900">ONLY to Bengali fields</span>. English fields will remain empty for auto-translation.
                  </p>
                </div>
              </button>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 bg-slate-100 border-t-2 border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsLangModalOpen(false);
                  setPendingUploadTarget(null);
                }}
                className="px-4 py-1.5 text-xs font-black text-slate-700 hover:text-slate-950 hover:bg-slate-200 border border-slate-300 rounded-xl transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INLINE CATEGORY CREATE / EDIT MODAL */}
      {isNewCategoryModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border-2 border-slate-300 overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b-2 border-slate-800">
              <div className="flex items-center space-x-2">
                {editingCategory ? (
                  <Edit2 className="w-5 h-5 text-amber-400" />
                ) : (
                  <Layers className="w-5 h-5 text-amber-400" />
                )}
                <h3 className="text-sm font-black text-white">
                  {editingCategory ? `Edit Category: ${editingCategory.name_en}` : "Create New Exam Category"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsNewCategoryModalOpen(false);
                  setEditingCategory(null);
                }}
                className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="p-5 space-y-4 bg-slate-50">
              <div>
                <label className="text-xs font-black text-slate-950 uppercase tracking-wide block mb-1">
                  Category Name (English) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. WB Food SI"
                  value={newCatNameEn}
                  onChange={(e) => {
                    setNewCatNameEn(e.target.value);
                    if (!editingCategory && !newCatSlug) {
                      setNewCatSlug(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, "-")
                          .replace(/^-|-$/g, "")
                      );
                    }
                  }}
                  className="w-full px-3 py-2 text-xs font-bold border-2 border-slate-300 rounded-xl bg-white text-slate-950 focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="text-xs font-black text-slate-950 uppercase tracking-wide block mb-1 font-bengali">
                  ক্যাটাগরি নাম (Bengali Name) (Optional)
                </label>
                <input
                  type="text"
                  placeholder="যেমন: পশ্চিমবঙ্গ ফুড এসআই (ঐচ্ছিক / Optional)"
                  value={newCatNameBn}
                  onChange={(e) => setNewCatNameBn(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold border-2 border-slate-300 rounded-xl bg-white text-slate-950 font-bengali focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="text-xs font-black text-slate-950 uppercase tracking-wide block mb-1">
                  URL Slug (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. wb-food-si (auto-generated if empty)"
                  value={newCatSlug}
                  onChange={(e) => setNewCatSlug(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold border-2 border-slate-300 rounded-xl bg-white text-slate-950 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 font-mono"
                />
              </div>

              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsNewCategoryModalOpen(false);
                    setEditingCategory(null);
                  }}
                  className="px-4 py-2 text-xs font-black text-slate-700 hover:text-slate-950 hover:bg-slate-200 border border-slate-300 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingCategory || !newCatNameEn.trim()}
                  className="px-4 py-2 text-xs font-black bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {editingCategory ? (
                    <>
                      <Edit2 className="w-4 h-4 stroke-[2.5]" />
                      <span>{isCreatingCategory ? "Updating..." : "Update Category"}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                      <span>{isCreatingCategory ? "Creating..." : "Create Category"}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Topics Modal */}
      <ManageTopicsModal
        isOpen={isManageTopicsModalOpen}
        onClose={() => setIsManageTopicsModalOpen(false)}
      />

      {/* AI Pre-Generation Progress Modal */}
      {aiProgressExamId && (
        <AiPreGenProgressModal
          examId={aiProgressExamId}
          examTitle={formData.title_en}
          isOpen={isAiProgressModalOpen}
          onComplete={handleAiPreGenComplete}
          onClose={() => setIsAiProgressModalOpen(false)}
        />
      )}
    </div>
  );
}
