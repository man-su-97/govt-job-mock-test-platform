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
  Languages,
  X,
  FileSpreadsheet,
  Download,
  Phone,
  Coins,
  Star,
  Tag,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { apiClient, getApiBaseUrl } from "@/lib/api-client";
import { ExamListItem } from "@/types";
import { AdminMockEditor } from "@/components/admin/AdminMockEditor";
import { ManageCategoriesModal } from "@/components/admin/ManageCategoriesModal";
import { QuestionRow, MockTestFormData } from "@/components/admin/types";

interface AdminUser {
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
  attempt_count: number;
}

export default function ProtectedAdminPage() {
  const router = useRouter();
  const [isAdminAuth, setIsAdminAuth] = useState(false);

  // Top-Level Navigation Tabs (Industry Standard Flow)
  const [activeTab, setActiveTab] = useState<"MOCKS" | "USERS" | "BILINGUAL_SIMULATOR">("MOCKS");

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
  const [isManageCategoriesModalOpen, setIsManageCategoriesModalOpen] = useState(false);

  // Registered Users State
  const [userList, setUserList] = useState<AdminUser[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);

  // Notifications
  const [statusMsg, setStatusMsg] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const getAdminHeaders = () => {
    const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : "";
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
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
        setUserList(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoadingUsers(false);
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
        setStatusMsg({
          type: "success",
          text: `Updated aspirant ${field.replace("_", " ")} to "${value}" successfully!`,
        });
      } else {
        await loadUsers();
      }
    } catch (err: any) {
      setStatusMsg({ type: "error", text: "Failed to update user settings." });
      await loadUsers();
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

      setStatusMsg({
        type: "success",
        text: targetPublished
          ? `Mock test "${exam.title_en}" is now LIVE! Students can attempt this exam.`
          : `Mock test "${exam.title_en}" has been taken down and is now in DRAFT mode.`,
      });
    } catch (err: any) {
      setExamList((prev) =>
        prev.map((e) => (e.id === exam.id ? { ...e, is_published: exam.is_published } : e))
      );
      setStatusMsg({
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

      setStatusMsg({
        type: "success",
        text: targetFeatured
          ? `Mock test "${exam.title_en}" is now featured on the Front Page ⭐`
          : `Mock test "${exam.title_en}" removed from Front Page highlights.`,
      });
    } catch (err: any) {
      setExamList((prev) =>
        prev.map((e) => (e.id === exam.id ? { ...e, is_featured: exam.is_featured } : e))
      );
      setStatusMsg({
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
      const res = await fetch(`${getApiBaseUrl()}/admin/exams/${examId}`, {
        method: "DELETE",
        headers: getAdminHeaders(),
      });
      if (res.ok || res.status === 204) {
        setExamList((prev) => prev.filter((e) => e.id !== examId));
        setStatusMsg({ type: "success", text: `Mock test "${title}" deleted.` });
        await loadExams();
      }
    } catch (err) {
      setStatusMsg({ type: "error", text: "Failed to delete exam." });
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
      setStatusMsg({
        type: "success",
        text: `Exported questions for "${title}" to CSV.`,
      });
    } catch (err: any) {
      setStatusMsg({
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
        },
        questions: qRows,
      });

      setEditorMode("EDIT");
    } catch (e: any) {
      setStatusMsg({ type: "error", text: e.message || "Failed to load exam for editing." });
    }
  };

  const handleAdminLogout = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("admin_token");
      localStorage.removeItem("admin_role");
    }
    router.push("/admin/login");
  };

  if (!isAdminAuth) return null;

  return (
    <div className="min-h-screen bg-slate-100 pb-28 pt-4 px-3 sm:px-6 max-w-7xl mx-auto space-y-4">
      {/* Top Admin Header */}
      <div className="bg-slate-900 text-white p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-md">
        <div>
          <div className="flex items-center space-x-2">
            <Shield className="w-5 h-5 text-amber-400" />
            <h1 className="text-base font-bold">Admin Examination &amp; Operations Console</h1>
            <Badge variant="warning" size="sm">
              Staff Protected
            </Badge>
          </div>
          <p className="text-xs text-slate-400 pt-0.5">
            Manage mock tests, ingest questions from spreadsheets/PDFs, oversee aspirants &amp; batches
          </p>
        </div>

        <div className="flex items-center space-x-2">
          {editorMode === "CATALOG" && (
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setSelectedExamForEdit(null);
                setEditorMode("CREATE");
              }}
              className="text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-900 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              Create New Mock Test
            </Button>
          )}

          <Button size="sm" variant="danger" onClick={handleAdminLogout} className="text-xs">
            <LogOut className="w-3.5 h-3.5 mr-1" />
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
            setStatusMsg({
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
          <div className="flex space-x-2 border-b-2 border-slate-200 bg-white p-2 rounded-xl shadow-xs overflow-x-auto">
            <button
              onClick={() => setActiveTab("MOCKS")}
              className={`py-2 px-4 text-xs font-black rounded-lg transition-colors flex items-center space-x-2 whitespace-nowrap ${
                activeTab === "MOCKS"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-950 hover:bg-slate-100"
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Mock Tests ({examList.length})</span>
            </button>

            <button
              onClick={() => setActiveTab("USERS")}
              className={`py-2 px-4 text-xs font-black rounded-lg transition-colors flex items-center space-x-2 whitespace-nowrap ${
                activeTab === "USERS"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-950 hover:bg-slate-100"
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Aspirants &amp; Batches ({userList.length})</span>
            </button>

            <button
              onClick={() => setActiveTab("BILINGUAL_SIMULATOR")}
              className={`py-2 px-4 text-xs font-black rounded-lg transition-colors flex items-center space-x-2 whitespace-nowrap ${
                activeTab === "BILINGUAL_SIMULATOR"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-700 hover:text-slate-950 hover:bg-slate-100"
              }`}
            >
              <Languages className="w-4 h-4" />
              <span>Bilingual Script Simulator</span>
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

          {/* TAB 1: MOCK TESTS CATALOG & QUICK CONTROLS */}
          {activeTab === "MOCKS" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200">
                <div className="flex items-center space-x-2">
                  <BookOpen className="w-4 h-4 text-primary-600" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Mock Tests Catalog ({examList.length})
                  </h2>
                </div>

                {/* Filters & Create Action */}
                <div className="flex items-center space-x-2 text-xs">
                  <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                    <button
                      onClick={() => setExamFilter("ALL")}
                      className={`px-3 py-1 rounded-lg font-black transition-colors ${
                        examFilter === "ALL"
                          ? "bg-slate-900 text-white shadow-xs"
                          : "text-slate-700 hover:text-slate-950"
                      }`}
                    >
                      All ({examList.length})
                    </button>
                    <button
                      onClick={() => setExamFilter("LIVE")}
                      className={`px-3 py-1 rounded-lg font-black transition-colors ${
                        examFilter === "LIVE"
                          ? "bg-emerald-700 text-white shadow-xs"
                          : "text-emerald-800 hover:bg-emerald-100"
                      }`}
                    >
                      Live ({examList.filter((e) => e.is_published).length})
                    </button>
                    <button
                      onClick={() => setExamFilter("DRAFT")}
                      className={`px-3 py-1 rounded-lg font-black transition-colors ${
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
                    className="text-xs font-black bg-slate-100 hover:bg-slate-200 text-slate-800 border-2 border-slate-300 shadow-xs px-3.5 py-2 rounded-xl flex items-center space-x-1.5 transition-all cursor-pointer"
                    title="Manage and organize exam tags (WBCS, Clerkship, Police, etc.)"
                  >
                    <Tag className="w-4 h-4 text-slate-600" />
                    <span>Manage Exam Tags</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedExamForEdit(null);
                      setEditorMode("CREATE");
                    }}
                    className="text-xs font-black bg-blue-700 hover:bg-blue-800 text-white shadow-xs px-3.5 py-2 rounded-xl flex items-center space-x-1.5 transition-all cursor-pointer"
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
                      if (examFilter === "LIVE") return exam.is_published;
                      if (examFilter === "DRAFT") return !exam.is_published;
                      return true;
                    })
                    .map((exam) => (
                      <Card
                        key={exam.id}
                        className={`p-5 space-y-3.5 bg-white transition-all border-2 rounded-2xl flex flex-col justify-between ${
                          exam.is_published
                            ? "border-emerald-500 ring-2 ring-emerald-400/20 shadow-sm"
                            : "border-slate-300 bg-slate-50/50"
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center space-x-1.5 flex-wrap gap-1">
                              {exam.categories && exam.categories.length > 0 ? (
                                exam.categories.map((cat) => (
                                  <span
                                    key={cat.id || cat.slug}
                                    className="text-xs font-black bg-slate-200 text-slate-900 border border-slate-300 px-2 py-0.5 rounded-md"
                                  >
                                    {cat.name_en}
                                  </span>
                                ))
                              ) : (
                                <span className="text-xs font-black bg-slate-200 text-slate-900 border border-slate-300 px-2 py-0.5 rounded-md">
                                  {exam.category?.name_en || "General"}
                                </span>
                              )}

                              {exam.subject && (
                                <span className="text-xs font-black bg-blue-100 text-blue-950 border border-blue-300 px-2.5 py-0.5 rounded-md">
                                  {exam.subject}
                                </span>
                              )}

                              {exam.is_published ? (
                                <span className="bg-emerald-700 text-white font-black text-xs px-2.5 py-0.5 rounded-full shadow-xs flex items-center gap-1.5">
                                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                                  LIVE
                                </span>
                              ) : (
                                <span className="bg-amber-600 text-white font-black text-xs px-2.5 py-0.5 rounded-full shadow-xs flex items-center gap-1.5">
                                  <span className="w-1.5 h-1.5 rounded-full bg-white" />
                                  DRAFT
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleToggleFeatured(exam)}
                              disabled={updatingExamId === exam.id}
                              className={`shrink-0 px-2 py-1 rounded-lg border transition-all flex items-center gap-1 text-[11px] font-black cursor-pointer ${
                                exam.is_featured
                                  ? "bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100 shadow-2xs"
                                  : "bg-slate-100 border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-slate-200"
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

                          <div>
                            <h3 className="text-sm font-black text-slate-950 leading-snug">
                              {exam.title_en}
                            </h3>
                            <p className="text-xs text-slate-600 font-bengali font-bold leading-[1.68]">
                              {exam.title_bn}
                            </p>
                          </div>

                          {exam.chapter && (
                            <p className="text-[11px] font-bold text-slate-600">
                              Chapter: <strong className="text-slate-900">{exam.chapter}</strong>
                            </p>
                          )}
                        </div>

                        {/* Exam Stats Grid */}
                        <div className="grid grid-cols-3 gap-2 text-xs text-slate-700 bg-slate-100 p-2.5 rounded-xl border border-slate-200">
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
                        <div className="flex items-center justify-between pt-3 border-t-2 border-slate-100 text-xs">
                          <div className="flex items-center space-x-2">
                            <button
                              type="button"
                              onClick={() => handleOpenExamForEdit(exam.id)}
                              className="text-xs px-3 py-1.5 font-black text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs flex items-center space-x-1 transition-all"
                            >
                              <Edit3 className="w-3.5 h-3.5 mr-1" />
                              <span>Edit &amp; Ingest</span>
                            </button>

                            {exam.is_published ? (
                              <button
                                type="button"
                                onClick={() => handleToggleExamPublish(exam)}
                                disabled={updatingExamId === exam.id}
                                className="text-xs px-3 py-1.5 font-black bg-rose-100 hover:bg-rose-200 text-rose-950 border-2 border-rose-400 rounded-lg shadow-xs flex items-center space-x-1 transition-all"
                              >
                                <ArrowDownCircle className="w-3.5 h-3.5 text-rose-800" />
                                <span>{updatingExamId === exam.id ? "Taking Down..." : "Take Down"}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleToggleExamPublish(exam)}
                                disabled={updatingExamId === exam.id}
                                className="text-xs px-3 py-1.5 font-black bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg shadow-xs flex items-center space-x-1 transition-all"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>{updatingExamId === exam.id ? "Publishing..." : "Go Live"}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleExportExamCsv(exam.id, exam.title_en)}
                              className="text-xs px-2.5 py-1.5 font-black text-slate-800 hover:text-slate-950 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg shadow-2xs flex items-center space-x-1 transition-all"
                              title="Export questions to CSV"
                            >
                              <Download className="w-3.5 h-3.5 text-slate-700" />
                              <span>CSV</span>
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDeleteExam(exam.id, exam.title_en)}
                            className="text-rose-600 hover:text-white hover:bg-rose-600 p-1.5 rounded-lg border border-transparent hover:border-rose-400 transition-colors"
                            title="Delete Mock Test"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </Card>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: REGISTERED ASPIRANTS & BATCHES */}
          {activeTab === "USERS" && (
            <Card className="p-6 space-y-4 bg-white rounded-2xl border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Aspirants &amp; Cohort Management ({userList.length} Registered)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Oversee student subscriptions, batch allocations, and access privileges.
                  </p>
                </div>
              </div>

              {isLoadingUsers ? (
                <div className="p-8 text-center text-xs text-slate-400">Loading aspirants...</div>
              ) : userList.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No registered aspirants found.
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-100 font-bold text-slate-700 border-b border-slate-200">
                      <tr>
                        <th className="p-3">Aspirant / Email</th>
                        <th className="p-3">Phone Number (Lead)</th>
                        <th className="p-3 text-center">Mock Credits</th>
                        <th className="p-3">Role</th>
                        <th className="p-3">Subscription Tier</th>
                        <th className="p-3">Assigned Batch</th>
                        <th className="p-3">Account Status</th>
                        <th className="p-3 text-center">Attempts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {userList.map((user) => (
                        <tr key={user.id} className="hover:bg-slate-50">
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

                          <td className="p-3 text-center whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 font-extrabold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full text-xs">
                              <Coins className="w-3 h-3 text-amber-500" />
                              <span>{user.mock_credits ?? 20}</span>
                            </span>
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
                              className="px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white w-48"
                            />
                          </td>

                          <td className="p-3">
                            <select
                              value={user.subscription_status}
                              onChange={(e) =>
                                handleUpdateUser(user.id, "subscription_status", e.target.value)
                              }
                              className="px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                            >
                              <option value="ACTIVE">ACTIVE</option>
                              <option value="SUSPENDED">SUSPENDED</option>
                              <option value="EXPIRED">EXPIRED</option>
                            </select>
                          </td>

                          <td className="p-3 text-center font-bold text-slate-700">
                            {user.attempt_count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* TAB 3: BILINGUAL SCRIPT & FONT RENDERING SIMULATOR */}
          {activeTab === "BILINGUAL_SIMULATOR" && (
            <Card className="p-6 space-y-6 bg-white rounded-2xl border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex items-center space-x-2">
                    <Languages className="w-5 h-5 text-teal-700" />
                    <h2 className="text-base font-extrabold text-slate-900">
                      Bilingual Script &amp; Font Typography Laboratory
                    </h2>
                    <Badge variant="success" size="sm">
                      Noto Sans Bengali + SolaimanLipi
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 pt-0.5">
                    Audit complex Bengali conjuncts (যুক্তাক্ষর - juktakkhor), mathematical formula
                    baselines, and dynamic language switching without layout shift.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                    ✓ Font Stack: Noto Sans Bengali &gt; SolaimanLipi
                  </span>
                  <span className="text-[10px] font-bold text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-full">
                    ✓ Line-Height: 1.68 (Ascender/Descender Safe)
                  </span>
                  <span className="text-[10px] font-bold text-blue-800 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-full">
                    ✓ PostgreSQL: UTF-8 Client Encoding
                  </span>
                </div>
              </div>

              {/* Interactive Simulator Playground */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* English Version Card */}
                <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                    <div className="flex items-center space-x-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                      <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                        English Script (LTR Baseline)
                      </h3>
                    </div>
                    <span className="text-[10px] font-mono bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-600">
                      font-sans · line-height: 1.5
                    </span>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">
                      Question Statement
                    </span>
                    <p className="text-sm text-slate-900 font-semibold leading-relaxed">
                      If Rs. 12,000 is invested for 2 years at 20% per annum compound interest
                      (compounded annually), what will be the total compound interest earned?
                    </p>
                  </div>

                  <div className="space-y-2 pt-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Options</span>
                    <div className="p-2.5 bg-emerald-50 border-2 border-emerald-500 rounded-xl text-xs font-bold text-emerald-950 flex items-center justify-between">
                      <span>A. Rs. 5,280</span>
                      <span className="text-[10px] bg-emerald-200 text-emerald-900 px-1.5 py-0.5 rounded font-extrabold">
                        Correct Key
                      </span>
                    </div>
                    <div className="p-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700">
                      <span>B. Rs. 4,280</span>
                    </div>
                    <div className="p-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700">
                      <span>C. Rs. 4,800</span>
                    </div>
                    <div className="p-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700">
                      <span>D. Rs. 5,640</span>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
                    <span className="font-bold text-slate-800 block">
                      Step-by-Step Derivation &amp; Formula:
                    </span>
                    <div className="bg-slate-50 p-2 rounded-lg font-mono text-[11px] text-indigo-900 font-bold border border-slate-200">
                      CI = P[(1 + R/100)^T - 1] = 12000 * [(1.2)^2 - 1] = 12000 * 0.44 = 5280
                    </div>
                  </div>
                </div>

                {/* Bengali Version Card */}
                <div className="bg-emerald-50/40 rounded-2xl border border-emerald-200 p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-emerald-200 pb-2.5">
                    <div className="flex items-center space-x-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                      <h3 className="text-xs font-extrabold text-emerald-950 uppercase tracking-wider font-bengali">
                        বাংলা হরফ ও ব্যাকরণ (Noto Sans Bengali)
                      </h3>
                    </div>
                    <span className="text-[10px] font-mono bg-white px-2 py-0.5 rounded border border-emerald-200 text-emerald-800">
                      font-bengali · line-height: 1.68
                    </span>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-emerald-700 uppercase font-bengali">
                      প্রশ্ন বিবরণী (যুক্তাক্ষর পরীক্ষা)
                    </span>
                    <p className="text-sm text-slate-900 font-semibold leading-[1.68] font-bengali">
                      যদি বার্ষিক ২০% চক্রবৃদ্ধি সুদের হারে ১২,০০০ টাকা ২ বছরের জন্য বিনিয়োগ করা হয়,
                      তাহলে মোট সুদের পরিমাণ কত টাকা হবে?
                    </p>
                  </div>

                  <div className="space-y-2 pt-1 font-bengali leading-[1.68]">
                    <span className="text-[10px] font-bold text-emerald-700 uppercase">
                      বিকল্পসমূহ
                    </span>
                    <div className="p-2.5 bg-emerald-100/80 border-2 border-emerald-600 rounded-xl text-xs font-bold text-emerald-950 flex items-center justify-between">
                      <span>ক. ৫,২৮০ টাকা</span>
                      <span className="text-[10px] bg-emerald-600 text-white px-1.5 py-0.5 rounded font-extrabold">
                        সঠিক উত্তর
                      </span>
                    </div>
                    <div className="p-2.5 bg-white border border-emerald-200 rounded-xl text-xs text-slate-700">
                      <span>খ. ৪,২৮০ টাকা</span>
                    </div>
                    <div className="p-2.5 bg-white border border-emerald-200 rounded-xl text-xs text-slate-700">
                      <span>গ. ৪,৮০০ টাকা</span>
                    </div>
                    <div className="p-2.5 bg-white border border-emerald-200 rounded-xl text-xs text-slate-700">
                      <span>ঘ. ৫,৬৪০ টাকা</span>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
                    <span className="font-bold text-slate-800 block font-bengali">
                      ধাপে ধাপে সমাধান ও সূত্র:
                    </span>
                    <div className="bg-emerald-50 p-2 rounded-lg font-mono text-[11px] text-emerald-950 font-bold border border-emerald-200" dir="ltr">
                      সুদ = P[(1 + R/100)^T - 1] = ১২০০০ * [(১.২)^২ - ১] = ১২০০০ * ০.৪৪ = ৫২৮০ টাকা
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          )}
        </>
      )}

      {/* Dedicated Exam Tags Management Modal */}
      <ManageCategoriesModal
        isOpen={isManageCategoriesModalOpen}
        onClose={() => setIsManageCategoriesModalOpen(false)}
        onCategoriesChanged={() => {
          loadExams();
        }}
      />
    </div>
  );
}
