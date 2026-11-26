"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  ArrowLeft,
  Target,
  Sparkles,
  Filter,
  Layers,
  Calculator,
  Languages,
  BrainCircuit,
  Globe,
  RotateCcw,
  Tag,
  Check,
  X,
  Search,
  SlidersHorizontal,
  ShieldCheck,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { ExamListItem } from "@/types";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ExamCard } from "@/components/exam/ExamCard";
import { PromoAnnouncementBar } from "@/components/common/PromoAnnouncementBar";
import { useLanguage } from "@/context/LanguageContext";
import { translateSubject } from "@/i18n/translations";

type ExamTab = "ALL" | "FULL_MOCK" | "TOPIC_PRACTICE";
type AccessFilter = "all" | "free";
type FilterGroupKey = "exam" | "subject" | "topic" | "access";

interface FilterState {
  category: string;
  subject: string;
  topic: string;
  access: AccessFilter;
}

interface CategoryOption {
  slug: string;
  label: string;
  labelBn?: string | null;
}

const MAJOR_SUBJECTS = [
  { key: "all", label: "All Subjects", labelBn: "সব বিষয়", icon: Layers },
  { key: "Math", label: "Math", labelBn: "গণিত", icon: Calculator },
  { key: "English", label: "English", labelBn: "ইংরেজি", icon: Languages },
  { key: "Reasoning", label: "Reasoning", labelBn: "রিজনিং", icon: BrainCircuit },
  { key: "GK", label: "GK", labelBn: "সাধারণ জ্ঞান", icon: Globe },
];

const CURATED_MATH_TOPICS = [
  "Compound Interest",
  "Simple Interest",
  "Percentage",
  "Profit & Loss",
  "Time & Work",
  "Ratio & Proportion",
  "Number System",
  "Time, Speed & Distance",
  "Simplification",
];

const CURATED_ENGLISH_TOPICS = [
  "Vocabulary",
  "Grammar & Sentence Structure",
  "Idioms & Phrases",
  "Synonyms & Antonyms",
  "Sentence Correction",
  "One Word Substitution",
  "Reading Comprehension",
];

const CURATED_REASONING_TOPICS = [
  "Coding-Decoding",
  "Blood Relations",
  "Number & Letter Series",
  "Direction Sense",
  "Analogy & Classification",
  "Syllogism",
  "Seating Arrangement",
];

const CURATED_GK_TOPICS = [
  "Indian History",
  "Indian Polity & Constitution",
  "Geography of West Bengal",
  "Indian Economy",
  "General Science",
  "Current Affairs & Static GK",
];

const ALL_CURATED_TOPICS = Array.from(
  new Set([
    ...CURATED_MATH_TOPICS,
    ...CURATED_ENGLISH_TOPICS,
    ...CURATED_REASONING_TOPICS,
    ...CURATED_GK_TOPICS,
  ])
);

function examMatchesCategory(exam: ExamListItem, categorySlug: string): boolean {
  if (categorySlug === "all") return true;
  const target = categorySlug.toLowerCase().trim();
  if (exam.category?.slug?.toLowerCase() === target) return true;
  if (exam.categories && exam.categories.some((c) => c.slug?.toLowerCase() === target)) {
    return true;
  }
  return false;
}

function examMatchesSubject(exam: ExamListItem, subject: string): boolean {
  if (subject === "all") return true;
  const subjectNorm = subject.toLowerCase().trim();
  const examSubjectNorm = (exam.subject || "").toLowerCase().trim();
  const examTitleEn = (exam.title_en || "").toLowerCase();
  const examChapterNorm = (exam.chapter || "").toLowerCase();
  return (
    examSubjectNorm === subjectNorm ||
    examTitleEn.includes(subjectNorm) ||
    examChapterNorm.includes(subjectNorm)
  );
}

function examMatchesTopic(exam: ExamListItem, topic: string): boolean {
  if (topic === "all") return true;
  const topicNorm = topic.toLowerCase().trim();
  const examChapterNorm = (exam.chapter || "").toLowerCase().trim();
  const examTitleEn = (exam.title_en || "").toLowerCase();
  const examTitleBn = (exam.title_bn || "").toLowerCase();
  const syllabusNotes = (exam.syllabus_notes || "").toLowerCase();
  return (
    examChapterNorm === topicNorm ||
    examTitleEn.includes(topicNorm) ||
    examTitleBn.includes(topicNorm) ||
    syllabusNotes.includes(topicNorm)
  );
}

function examMatchesAccess(exam: ExamListItem, access: AccessFilter): boolean {
  if (access === "all") return true;
  return Boolean(exam.is_free);
}

function filterExams(list: ExamListItem[], filters: FilterState): ExamListItem[] {
  return list.filter(
    (exam) =>
      examMatchesCategory(exam, filters.category) &&
      examMatchesSubject(exam, filters.subject) &&
      examMatchesTopic(exam, filters.topic) &&
      examMatchesAccess(exam, filters.access)
  );
}

function getBaseTopicSuggestions(subject: string): string[] {
  if (subject === "Math") return CURATED_MATH_TOPICS;
  if (subject === "English") return CURATED_ENGLISH_TOPICS;
  if (subject === "Reasoning") return CURATED_REASONING_TOPICS;
  if (subject === "GK") return CURATED_GK_TOPICS;
  return ALL_CURATED_TOPICS;
}

export const ExamCatalogView: React.FC = () => {
  const { lang, t, pickLang } = useLanguage();
  const searchParams = useSearchParams();
  const typeParam = searchParams.get("type");
  const categoryParam = searchParams.get("category");
  const topicParam = searchParams.get("topic") || searchParams.get("chapter");
  const subjectParam = searchParams.get("subject");
  const accessParam = searchParams.get("access");

  const [activeTab, setActiveTab] = useState<ExamTab>(
    typeParam === "TOPIC_PRACTICE" ? "TOPIC_PRACTICE" : "ALL"
  );
  const [exams, setExams] = useState<ExamListItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>(categoryParam || "all");
  const [selectedSubject, setSelectedSubject] = useState<string>(subjectParam || "all");
  const [selectedTopic, setSelectedTopic] = useState<string>(topicParam || "all");
  const [selectedAccess, setSelectedAccess] = useState<AccessFilter>(
    accessParam === "free" ? "free" : "all"
  );

  const [remoteChaptersBySubject, setRemoteChaptersBySubject] = useState<
    Record<string, string[]>
  >({});
  const [isLoading, setIsLoading] = useState(true);
  const [categories, setCategories] = useState<CategoryOption[]>([
    { slug: "all", label: "All Exams", labelBn: "সব পরীক্ষা" },
  ]);

  // Desktop & Drawer topic search state
  const [desktopTopicSearch, setDesktopTopicSearch] = useState("");
  const [drawerTopicSearch, setDrawerTopicSearch] = useState("");

  // Mobile/Tablet Two-Pane Split Filter Drawer state
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [activeDrawerGroup, setActiveDrawerGroup] = useState<FilterGroupKey>("exam");
  const [draftFilters, setDraftFilters] = useState<FilterState>({
    category: "all",
    subject: "all",
    topic: "all",
    access: "all",
  });

  // Sync URL query params
  useEffect(() => {
    if (typeParam === "TOPIC_PRACTICE") setActiveTab("TOPIC_PRACTICE");
    else if (typeParam === "FULL_MOCK") setActiveTab("FULL_MOCK");
  }, [typeParam]);

  useEffect(() => {
    if (categoryParam) setSelectedCategory(categoryParam);
  }, [categoryParam]);

  useEffect(() => {
    if (topicParam) setSelectedTopic(topicParam);
  }, [topicParam]);

  useEffect(() => {
    if (subjectParam) setSelectedSubject(subjectParam);
  }, [subjectParam]);

  useEffect(() => {
    if (accessParam === "free") setSelectedAccess("free");
  }, [accessParam]);

  // Lock body scroll & bind Escape key when filter drawer is open
  useEffect(() => {
    if (!isFilterDrawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsFilterDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isFilterDrawerOpen]);

  // Load Exam Categories
  useEffect(() => {
    async function loadCategories() {
      try {
        const remoteCats = await apiClient.getCategories();
        if (remoteCats && remoteCats.length > 0) {
          setCategories([
            { slug: "all", label: "All Exams", labelBn: "সব পরীক্ষা" },
            ...remoteCats.map((c) => ({
              slug: c.slug,
              label: c.name_en,
              labelBn: c.name_bn,
            })),
          ]);
        }
      } catch (err) {
        console.warn("Failed to load categories:", err);
      }
    }
    loadCategories();
  }, []);

  // Load remote chapters scoped to active subject (cached per subject key)
  useEffect(() => {
    const activeSubjects = Array.from(
      new Set([
        "all",
        selectedSubject,
        ...(isFilterDrawerOpen ? [draftFilters.subject] : []),
      ])
    );

    activeSubjects.forEach(async (subj) => {
      const cacheKey = subj.toLowerCase();
      if (remoteChaptersBySubject[cacheKey]) return;
      try {
        const remoteChapters = await apiClient.getChapters(
          subj !== "all" ? subj : undefined
        );
        setRemoteChaptersBySubject((prev) => ({
          ...prev,
          [cacheKey]: remoteChapters || [],
        }));
      } catch (err) {
        console.warn("Failed to load topic chapters:", err);
      }
    });
  }, [selectedSubject, draftFilters.subject, isFilterDrawerOpen, remoteChaptersBySubject]);

  // Fetch Exam Catalog for active tab (allows instant live faceted counts across all 4 filter groups)
  useEffect(() => {
    async function fetchCatalog() {
      setIsLoading(true);
      try {
        const res = await apiClient.getExams({
          examType: activeTab === "ALL" ? undefined : activeTab,
          limit: 100,
        });

        if (activeTab === "TOPIC_PRACTICE" && (!res.items || res.items.length === 0)) {
          const allRes = await apiClient.getExams({ limit: 100 });
          const drills = (allRes.items || []).filter(
            (e) =>
              e.exam_type === "TOPIC_PRACTICE" ||
              e.exam_type === "SECTIONAL" ||
              (e.chapter && e.chapter !== "All")
          );
          setExams(drills);
        } else {
          setExams(res.items || []);
        }
      } catch (err) {
        console.warn("Failed to fetch exam catalog:", err);
        setExams([]);
      } finally {
        setIsLoading(false);
      }
    }
    fetchCatalog();
  }, [activeTab]);

  const appliedFilters: FilterState = useMemo(
    () => ({
      category: selectedCategory,
      subject: selectedSubject,
      topic: selectedTopic,
      access: selectedAccess,
    }),
    [selectedCategory, selectedSubject, selectedTopic, selectedAccess]
  );

  const filteredExams = useMemo(
    () => filterExams(exams, appliedFilters),
    [exams, appliedFilters]
  );

  const stagedExams = useMemo(
    () => filterExams(exams, draftFilters),
    [exams, draftFilters]
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedCategory !== "all") count += 1;
    if (selectedSubject !== "all") count += 1;
    if (selectedTopic !== "all") count += 1;
    if (selectedAccess !== "all") count += 1;
    return count;
  }, [selectedCategory, selectedSubject, selectedTopic, selectedAccess]);

  const isAnyFilterActive = activeFilterCount > 0;

  const handleResetFilters = useCallback(() => {
    setSelectedCategory("all");
    setSelectedSubject("all");
    setSelectedTopic("all");
    setSelectedAccess("all");
    setDesktopTopicSearch("");
  }, []);

  // Faceted count helpers parameterized by active filter state (shared between desktop sidebar & mobile drawer)
  const getCategoryCount = useCallback(
    (slug: string, state: FilterState) => {
      return filterExams(exams, { ...state, category: slug }).length;
    },
    [exams]
  );

  const getSubjectCount = useCallback(
    (subjectKey: string, state: FilterState) => {
      return filterExams(exams, { ...state, subject: subjectKey }).length;
    },
    [exams]
  );

  const getTopicCount = useCallback(
    (topicName: string, state: FilterState) => {
      return filterExams(exams, { ...state, topic: topicName }).length;
    },
    [exams]
  );

  const getAccessCount = useCallback(
    (access: AccessFilter, state: FilterState) => {
      return filterExams(exams, { ...state, access }).length;
    },
    [exams]
  );

  const getTopicsForSubject = useCallback(
    (subjectKey: string) => {
      const normalizedSubject = subjectKey.toLowerCase().trim();
      const remoteList =
        normalizedSubject === "all"
          ? remoteChaptersBySubject["all"] || []
          : remoteChaptersBySubject[normalizedSubject] || [];

      const scopedExams =
        normalizedSubject === "all"
          ? exams
          : exams.filter((e) => examMatchesSubject(e, subjectKey));

      const examChapters = scopedExams
        .map((e) => e.chapter)
        .filter((c): c is string => Boolean(c && c.trim() && c.toLowerCase() !== "all"));

      const baseSuggestions = getBaseTopicSuggestions(subjectKey);

      const seen = new Set<string>();
      const merged: string[] = [];
      for (const raw of [...remoteList, ...examChapters, ...baseSuggestions]) {
        const trimmed = (raw || "").trim();
        if (!trimmed || trimmed.toLowerCase() === "all") continue;
        const key = trimmed.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(trimmed);
        }
      }
      return merged;
    },
    [remoteChaptersBySubject, exams]
  );

  const buildVisibleTopics = useCallback(
    (state: FilterState, query: string) => {
      const normalizedQuery = query.trim().toLowerCase();
      const subjectTopics = getTopicsForSubject(state.subject);
      return subjectTopics
        .filter((topic) => {
          const count = getTopicCount(topic, state);
          if (count === 0 && state.topic.toLowerCase() !== topic.toLowerCase()) {
            return false;
          }
          if (normalizedQuery && !topic.toLowerCase().includes(normalizedQuery)) {
            return false;
          }
          return true;
        })
        .sort((a, b) => getTopicCount(b, state) - getTopicCount(a, state));
    },
    [getTopicsForSubject, getTopicCount]
  );

  const buildVisibleCategories = useCallback(
    (state: FilterState) => {
      return categories.filter((cat) => {
        if (cat.slug === "all") return true;
        if (state.category === cat.slug) return true;
        return getCategoryCount(cat.slug, state) > 0;
      });
    },
    [categories, getCategoryCount]
  );

  const desktopVisibleCategories = useMemo(
    () => buildVisibleCategories(appliedFilters),
    [buildVisibleCategories, appliedFilters]
  );

  const drawerVisibleCategories = useMemo(
    () => buildVisibleCategories(draftFilters),
    [buildVisibleCategories, draftFilters]
  );

  const desktopVisibleTopics = useMemo(
    () => buildVisibleTopics(appliedFilters, desktopTopicSearch),
    [buildVisibleTopics, appliedFilters, desktopTopicSearch]
  );

  const drawerVisibleTopics = useMemo(
    () => buildVisibleTopics(draftFilters, drawerTopicSearch),
    [buildVisibleTopics, draftFilters, drawerTopicSearch]
  );

  const resolveTopicForSubject = useCallback(
    (currentTopic: string, nextSubject: string, state: FilterState): string => {
      if (currentTopic === "all") return "all";
      const nextTopics = getTopicsForSubject(nextSubject);
      const existsInSubject = nextTopics.some(
        (t) => t.toLowerCase() === currentTopic.toLowerCase()
      );
      if (!existsInSubject) return "all";
      const nextCount = getTopicCount(currentTopic, {
        ...state,
        subject: nextSubject,
      });
      return nextCount > 0 ? currentTopic : "all";
    },
    [getTopicsForSubject, getTopicCount]
  );

  const handleDesktopSubjectSelect = useCallback(
    (nextSubject: string) => {
      setSelectedSubject(nextSubject);
      setSelectedTopic((prevTopic) =>
        resolveTopicForSubject(prevTopic, nextSubject, appliedFilters)
      );
    },
    [resolveTopicForSubject, appliedFilters]
  );

  const handleDrawerSubjectSelect = useCallback(
    (nextSubject: string) => {
      setDraftFilters((prev) => ({
        ...prev,
        subject: nextSubject,
        topic: resolveTopicForSubject(prev.topic, nextSubject, prev),
      }));
    },
    [resolveTopicForSubject]
  );

  const selectedCategoryLabel = useMemo(() => {
    if (selectedCategory === "all") return null;
    const cat = categories.find((c) => c.slug === selectedCategory);
    return cat ? pickLang(cat.label, cat.labelBn) : selectedCategory;
  }, [categories, selectedCategory, pickLang]);

  const openFilterDrawer = () => {
    setDraftFilters({
      category: selectedCategory,
      subject: selectedSubject,
      topic: selectedTopic,
      access: selectedAccess,
    });
    setDrawerTopicSearch("");
    setIsFilterDrawerOpen(true);
  };

  const applyDrawerFilters = () => {
    setSelectedCategory(draftFilters.category);
    setSelectedSubject(draftFilters.subject);
    setSelectedTopic(draftFilters.topic);
    setSelectedAccess(draftFilters.access);
    setIsFilterDrawerOpen(false);
  };

  const clearDrawerFilters = () => {
    setDraftFilters({
      category: "all",
      subject: "all",
      topic: "all",
      access: "all",
    });
    setDrawerTopicSearch("");
  };

  // Active chips list shared between mobile toolbar and desktop active summary
  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onClear: () => void }> = [];
    if (selectedCategory !== "all" && selectedCategoryLabel) {
      chips.push({
        key: "category",
        label: selectedCategoryLabel,
        onClear: () => setSelectedCategory("all"),
      });
    }
    if (selectedSubject !== "all") {
      chips.push({
        key: "subject",
        label: translateSubject(selectedSubject, lang),
        onClear: () => setSelectedSubject("all"),
      });
    }
    if (selectedTopic !== "all") {
      chips.push({
        key: "topic",
        label: selectedTopic,
        onClear: () => setSelectedTopic("all"),
      });
    }
    if (selectedAccess === "free") {
      chips.push({
        key: "access",
        label: t("catalog.freeOnly"),
        onClear: () => setSelectedAccess("all"),
      });
    }
    return chips;
  }, [selectedCategory, selectedCategoryLabel, selectedSubject, selectedTopic, selectedAccess, lang, t]);

  const drawerGroups: Array<{
    key: FilterGroupKey;
    label: string;
    hasActive: boolean;
  }> = [
    { key: "exam", label: t("catalog.targetExam"), hasActive: draftFilters.category !== "all" },
    { key: "subject", label: t("catalog.subject"), hasActive: draftFilters.subject !== "all" },
    { key: "topic", label: t("catalog.topic"), hasActive: draftFilters.topic !== "all" },
    { key: "access", label: t("catalog.access"), hasActive: draftFilters.access !== "all" },
  ];

  return (
    <div className="min-h-screen bg-slate-50/80 space-y-4 sm:space-y-5 pb-24 lg:pb-10 pt-4 px-4 sm:px-6 lg:px-8 w-full max-w-3xl lg:max-w-6xl mx-auto">
      {/* ── Active Sale / Promotional Announcement Ribbon ────────────────── */}
      <PromoAnnouncementBar page="EXAM_CATALOG" />

      {/* ── Top Header ─────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center space-x-2 min-w-0">
          <Link
            href="/dashboard"
            className="md:hidden p-1 -ml-1 text-slate-600 hover:text-slate-900 touch-target shrink-0"
            aria-label="Back to dashboard"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="min-w-0">
            <h1 className={`text-base md:text-lg font-bold text-slate-900 truncate ${lang === "bn" ? "font-bengali" : ""}`}>
              {t("catalog.title")}
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-500 truncate">
              {t("catalog.subtitle")}
            </p>
          </div>
        </div>

        <span className="hidden lg:inline-flex items-center px-3 py-1 rounded-full bg-slate-100 text-xs font-semibold text-slate-600 shrink-0">
          {filteredExams.length} {filteredExams.length === 1 ? t("catalog.testSingular") : t("catalog.testPlural")}
        </span>
      </div>

      {/* ── Mode Switcher Tabs: All vs Full Mocks vs Practice Drills ───────── */}
      <div className="flex items-center gap-1.5 p-1.5 bg-slate-100 rounded-xl border border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab("ALL")}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === "ALL"
              ? "bg-white text-slate-900 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {t("catalog.allTests")}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("FULL_MOCK")}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === "FULL_MOCK"
              ? "bg-white text-brand-primary-dark shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span>{t("catalog.fullMocks")}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("TOPIC_PRACTICE")}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === "TOPIC_PRACTICE"
              ? "bg-brand-primary text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Target className="w-3.5 h-3.5 shrink-0" />
          <span>{t("catalog.practiceDrills")}</span>
        </button>
      </div>

      {/* Practice Mode Informational Banner */}
      {activeTab === "TOPIC_PRACTICE" && (
        <div className="p-3 sm:p-4 bg-emerald-50 border border-emerald-300 rounded-xl flex items-start gap-2.5 text-xs text-emerald-950">
          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-bold block">{t("catalog.practiceBannerTitle")}</span>
            <p className="text-emerald-800 text-[11px] leading-relaxed">
              {t("catalog.practiceBannerDesc")}
            </p>
          </div>
        </div>
      )}

      {/* ── Mobile & Tablet Compact Filter Toolbar (< lg) ──────────────────── */}
      <div className="lg:hidden flex items-center gap-2 py-1">
        <button
          type="button"
          onClick={openFilterDrawer}
          data-testid="mobile-filter-trigger"
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors shrink-0 min-h-[40px] cursor-pointer ${
            isAnyFilterActive
              ? "bg-indigo-50 border-brand-primary/40 text-brand-primary"
              : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50"
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span>{t("catalog.filters")}</span>
          {activeFilterCount > 0 && (
            <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-brand-primary text-white text-[10px] font-black leading-none">
              {activeFilterCount}
            </span>
          )}
        </button>

        {/* Horizontal Dismissible Active Chips */}
        <div className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onClear}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-indigo-50 text-brand-primary border border-indigo-200 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer hover:bg-indigo-100 transition-colors"
            >
              <span>{chip.label}</span>
              <X className="w-3 h-3 shrink-0" />
            </button>
          ))}
        </div>

        {/* Compact Matching Test Count */}
        <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap shrink-0">
          {filteredExams.length} {filteredExams.length === 1 ? t("catalog.testSingular") : t("catalog.testPlural")}
        </span>
      </div>

      {/* ── Main Desktop Split Layout (Sticky Left Sidebar + 2-Col Grid) ───── */}
      <div className="lg:grid lg:grid-cols-[260px_1fr] lg:gap-6 lg:items-start">
        {/* Desktop Sticky Left Filter Sidebar (lg+) */}
        <aside
          aria-label="Catalog Filters"
          className="hidden lg:block sticky top-20 bg-white rounded-2xl border border-slate-200 p-4 space-y-5 max-h-[calc(100vh-6rem)] overflow-y-auto no-scrollbar overscroll-contain"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-brand-primary" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                {t("catalog.filters")}
              </h2>
              {activeFilterCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-brand-primary text-white text-[10px] font-black">
                  {activeFilterCount}
                </span>
              )}
            </div>
            {isAnyFilterActive && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-[11px] font-semibold text-brand-primary hover:text-brand-primary-dark cursor-pointer"
              >
                {t("catalog.clearAll")}
              </button>
            )}
          </div>

          {/* 1. Access Filter */}
          <div className="space-y-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>{t("catalog.access")}</span>
            </h3>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { key: "all", label: t("catalog.all"), count: getAccessCount("all", appliedFilters) },
                  { key: "free", label: t("catalog.freeOnly"), count: getAccessCount("free", appliedFilters) },
                ] as const
              ).map((opt) => {
                const isSelected = selectedAccess === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setSelectedAccess(opt.key)}
                    className={`flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-indigo-50 border-brand-primary text-brand-primary font-bold"
                        : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="text-[10px] text-slate-500">{opt.count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Target Exam Filter */}
          <div className="space-y-2 border-t border-slate-100 pt-4">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-indigo-600" />
              <span>{t("catalog.targetExam")}</span>
            </h3>
            <div className="space-y-1 max-h-48 overflow-y-auto no-scrollbar overscroll-contain pr-1">
              {desktopVisibleCategories.map((cat) => {
                const isSelected = selectedCategory === cat.slug;
                const count = getCategoryCount(cat.slug, appliedFilters);
                const catLabel =
                  cat.slug === "all" ? t("catalog.allExams") : pickLang(cat.label, cat.labelBn);
                return (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => setSelectedCategory(cat.slug)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors text-left cursor-pointer ${
                      isSelected
                        ? "bg-indigo-50 text-brand-primary font-bold"
                        : "text-slate-700 hover:bg-slate-50 font-medium"
                    }`}
                  >
                    <span className="truncate">{catLabel}</span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] text-slate-400">{count}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-brand-primary" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Subject Filter */}
          <div className="space-y-2 border-t border-slate-100 pt-4">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-indigo-600" />
              <span>{t("catalog.subject")}</span>
            </h3>
            <div className="space-y-1">
              {MAJOR_SUBJECTS.map((subj) => {
                const isSelected = selectedSubject.toLowerCase() === subj.key.toLowerCase();
                const Icon = subj.icon;
                const count = getSubjectCount(subj.key, appliedFilters);
                const isZero = subj.key !== "all" && count === 0;
                const subjLabel = pickLang(subj.label, subj.labelBn);
                return (
                  <button
                    key={subj.key}
                    type="button"
                    disabled={isZero}
                    onClick={() => handleDesktopSubjectSelect(subj.key)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                      isZero
                        ? "opacity-50 cursor-not-allowed text-slate-400 font-medium"
                        : isSelected
                        ? "bg-indigo-50 text-brand-primary font-bold cursor-pointer"
                        : "text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${isSelected ? "text-brand-primary" : "text-slate-400"}`} />
                      <span className="truncate">{subjLabel}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] text-slate-400">{count}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-brand-primary" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Chapter / Topic Filter */}
          <div className="space-y-2 border-t border-slate-100 pt-4">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-indigo-600" />
              <span>{t("catalog.topic")}</span>
            </h3>

            {/* Quick Topic Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={desktopTopicSearch}
                onChange={(e) => setDesktopTopicSearch(e.target.value)}
                placeholder={t("catalog.searchTopics")}
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-primary text-slate-800 placeholder:text-slate-400"
              />
              {desktopTopicSearch && (
                <button
                  type="button"
                  onClick={() => setDesktopTopicSearch("")}
                  aria-label="Clear topic search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="space-y-1 max-h-56 overflow-y-auto no-scrollbar overscroll-contain pr-1">
              <button
                type="button"
                onClick={() => setSelectedTopic("all")}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors text-left cursor-pointer ${
                  selectedTopic === "all"
                    ? "bg-indigo-50 text-brand-primary font-bold"
                    : "text-slate-700 hover:bg-slate-50 font-medium"
                }`}
              >
                <span>{t("catalog.allTopics")}</span>
                {selectedTopic === "all" && <Check className="w-3.5 h-3.5 text-brand-primary shrink-0" />}
              </button>

              {desktopVisibleTopics.map((topic) => {
                const isSelected = selectedTopic.toLowerCase() === topic.toLowerCase();
                const count = getTopicCount(topic, appliedFilters);
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => setSelectedTopic(isSelected ? "all" : topic)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors text-left cursor-pointer ${
                      isSelected
                        ? "bg-indigo-50 text-brand-primary font-bold"
                        : "text-slate-700 hover:bg-slate-50 font-medium"
                    }`}
                  >
                    <span className="truncate">{topic}</span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] text-slate-400">{count}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-brand-primary" />}
                    </span>
                  </button>
                );
              })}

              {desktopVisibleTopics.length === 0 && (
                <p className="text-[11px] text-slate-400 px-2 py-2">{t("catalog.noMatchingTopics")}</p>
              )}
            </div>
          </div>
        </aside>

        {/* Right Catalog Content Column */}
        <div className="min-w-0 space-y-4">
          {/* Desktop Active Chips Bar */}
          {isAnyFilterActive && (
            <div className="hidden lg:flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500 mr-1">{t("catalog.active")}</span>
                {activeChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.onClear}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-brand-primary border border-indigo-200 text-[11px] font-semibold cursor-pointer hover:bg-indigo-50 transition-colors"
                  >
                    <span>{chip.label}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 underline cursor-pointer"
              >
                {t("catalog.resetAll")}
              </button>
            </div>
          )}

          {/* ── Mock Tests Grid ────────────────────────────────────────────── */}
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-44 bg-slate-100 rounded-2xl animate-pulse" />
              ))}
            </div>
          ) : filteredExams.length === 0 ? (
            <Card className="p-8 text-center space-y-3 bg-white rounded-2xl border-slate-200">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Filter className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-800">
                  {t("dash.noTestsFound")}
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 leading-relaxed">
                  {isAnyFilterActive
                    ? t("catalog.emptyWithFilter")
                    : activeTab === "TOPIC_PRACTICE"
                    ? t("catalog.emptyPractice")
                    : t("catalog.emptyCategory")}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                {isAnyFilterActive && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleResetFilters}
                    className="text-xs font-bold"
                  >
                    <RotateCcw className="w-3 h-3 mr-1" />
                    {t("catalog.resetAllFilters")}
                  </Button>
                )}

                {activeTab === "TOPIC_PRACTICE" && !isAnyFilterActive && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveTab("ALL")}
                    className="text-xs font-bold"
                  >
                    {t("dash.showAllTests")}
                  </Button>
                )}
              </div>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 md:auto-rows-fr items-stretch">
              {filteredExams.map((exam) => {
                const isDrill =
                  exam.exam_type === "TOPIC_PRACTICE" ||
                  (activeTab === "TOPIC_PRACTICE" && exam.exam_type !== "FULL_MOCK");

                return (
                  <ExamCard
                    key={exam.id}
                    exam={exam}
                    isDrill={isDrill}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Mobile/Tablet Two-Pane Split Filter Modal (< lg) ───────────────── */}
      {isFilterDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-[60] flex flex-col justify-end sm:justify-center sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={t("catalog.filters")}
        >
          {/* Backdrop */}
          <div
            onClick={() => setIsFilterDrawerOpen(false)}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
          />

          {/* Slide-up / Full-Height Two-Pane Sheet */}
          <div className="relative z-10 w-full sm:max-w-lg h-[88vh] sm:h-[80vh] bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 shrink-0">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-brand-primary" />
                <h2 className="text-sm font-bold text-slate-900">{t("catalog.filters")}</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsFilterDrawerOpen(false)}
                aria-label="Close filters"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Two-Pane Body: 35% Left Category Rail + 65% Right Options Pane */}
            <div className="flex-1 min-h-0 flex overflow-hidden">
              {/* Left Category Sidebar (35%, bg-slate-50) */}
              <div className="w-[35%] bg-slate-50 border-r border-slate-200 overflow-y-auto no-scrollbar overscroll-contain">
                {drawerGroups.map((grp) => {
                  const isActiveGroup = activeDrawerGroup === grp.key;
                  return (
                    <button
                      key={grp.key}
                      type="button"
                      onClick={() => setActiveDrawerGroup(grp.key)}
                      className={`w-full px-3 py-4 text-left text-xs border-b border-slate-200/70 flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                        isActiveGroup
                          ? "bg-white text-brand-primary font-bold border-l-4 border-l-brand-primary"
                          : "text-slate-700 font-medium hover:bg-slate-100/70"
                      }`}
                    >
                      <span className="leading-snug">{grp.label}</span>
                      {grp.hasActive && (
                        <span className="w-2 h-2 rounded-full bg-brand-primary shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Right Options Pane (65%, bg-white) */}
              <div className="w-[65%] bg-white overflow-y-auto no-scrollbar overscroll-contain p-3 space-y-1.5">
                {activeDrawerGroup === "exam" &&
                  drawerVisibleCategories.map((cat) => {
                    const isSelected = draftFilters.category === cat.slug;
                    const count = getCategoryCount(cat.slug, draftFilters);
                    const catLabel =
                      cat.slug === "all" ? t("catalog.allExams") : pickLang(cat.label, cat.labelBn);
                    return (
                      <button
                        key={cat.slug}
                        type="button"
                        onClick={() =>
                          setDraftFilters((prev) => ({ ...prev, category: cat.slug }))
                        }
                        className={`w-full min-h-[44px] px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-indigo-50 text-brand-primary font-bold"
                            : "text-slate-700 hover:bg-slate-50 font-medium"
                        }`}
                      >
                        <span className="truncate">{catLabel}</span>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-slate-400">{count}</span>
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                              isSelected
                                ? "bg-brand-primary border-brand-primary text-white"
                                : "border-slate-300"
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                        </span>
                      </button>
                    );
                  })}

                {activeDrawerGroup === "subject" &&
                  MAJOR_SUBJECTS.map((subj) => {
                    const isSelected =
                      draftFilters.subject.toLowerCase() === subj.key.toLowerCase();
                    const Icon = subj.icon;
                    const count = getSubjectCount(subj.key, draftFilters);
                    const isZero = subj.key !== "all" && count === 0;
                    const subjLabel = pickLang(subj.label, subj.labelBn);
                    return (
                      <button
                        key={subj.key}
                        type="button"
                        disabled={isZero}
                        onClick={() => handleDrawerSubjectSelect(subj.key)}
                        className={`w-full min-h-[44px] px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                          isZero
                            ? "opacity-50 cursor-not-allowed text-slate-400 font-medium"
                            : isSelected
                            ? "bg-indigo-50 text-brand-primary font-bold cursor-pointer"
                            : "text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              isSelected ? "text-brand-primary" : "text-slate-400"
                            }`}
                          />
                          <span className="truncate">{subjLabel}</span>
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-slate-400">{count}</span>
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                              isSelected
                                ? "bg-brand-primary border-brand-primary text-white"
                                : "border-slate-300"
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                        </span>
                      </button>
                    );
                  })}

                {activeDrawerGroup === "topic" && (
                  <div className="space-y-2">
                    {/* Quick Topic Search Input */}
                    <div className="sticky top-0 bg-white pb-1.5 z-10">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={drawerTopicSearch}
                          onChange={(e) => setDrawerTopicSearch(e.target.value)}
                          placeholder={t("catalog.searchTopicFull")}
                          className="w-full pl-8 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-primary text-slate-800 placeholder:text-slate-400"
                        />
                        {drawerTopicSearch && (
                          <button
                            type="button"
                            onClick={() => setDrawerTopicSearch("")}
                            aria-label="Clear topic search"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setDraftFilters((prev) => ({ ...prev, topic: "all" }))
                      }
                      className={`w-full min-h-[44px] px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                        draftFilters.topic === "all"
                          ? "bg-indigo-50 text-brand-primary font-bold"
                          : "text-slate-700 hover:bg-slate-50 font-medium"
                      }`}
                    >
                      <span>{t("catalog.allTopics")}</span>
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          draftFilters.topic === "all"
                            ? "bg-brand-primary border-brand-primary text-white"
                            : "border-slate-300"
                        }`}
                      >
                        {draftFilters.topic === "all" && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                    </button>

                    {drawerVisibleTopics.map((topic) => {
                      const isSelected =
                        draftFilters.topic.toLowerCase() === topic.toLowerCase();
                      const count = getTopicCount(topic, draftFilters);
                      return (
                        <button
                          key={topic}
                          type="button"
                          onClick={() =>
                            setDraftFilters((prev) => ({
                              ...prev,
                              topic: isSelected ? "all" : topic,
                            }))
                          }
                          className={`w-full min-h-[44px] px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-indigo-50 text-brand-primary font-bold"
                              : "text-slate-700 hover:bg-slate-50 font-medium"
                          }`}
                        >
                          <span className="truncate">{topic}</span>
                          <span className="flex items-center gap-2 shrink-0">
                            <span className="text-[11px] text-slate-400">{count}</span>
                            <span
                              className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                isSelected
                                  ? "bg-brand-primary border-brand-primary text-white"
                                  : "border-slate-300"
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                          </span>
                        </button>
                      );
                    })}

                    {drawerVisibleTopics.length === 0 && (
                      <p className="text-xs text-slate-400 text-center py-6">
                        {t("catalog.noMatchingTopicsFull")}
                      </p>
                    )}
                  </div>
                )}

                {activeDrawerGroup === "access" &&
                  (
                    [
                      {
                        key: "all",
                        label: t("catalog.allFreeAndCredit"),
                        count: getAccessCount("all", draftFilters),
                      },
                      {
                        key: "free",
                        label: t("catalog.freeTestsOnly"),
                        count: getAccessCount("free", draftFilters),
                      },
                    ] as const
                  ).map((opt) => {
                    const isSelected = draftFilters.access === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() =>
                          setDraftFilters((prev) => ({ ...prev, access: opt.key }))
                        }
                        className={`w-full min-h-[44px] px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-indigo-50 text-brand-primary font-bold"
                            : "text-slate-700 hover:bg-slate-50 font-medium"
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-slate-400">{opt.count}</span>
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                              isSelected
                                ? "bg-brand-primary border-brand-primary text-white"
                                : "border-slate-300"
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Live Sticky Footer */}
            <div className="border-t border-slate-200 bg-white px-4 py-3 flex items-center gap-3 shrink-0 safe-area-bottom">
              <button
                type="button"
                onClick={clearDrawerFilters}
                className="px-4 py-3 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors min-h-[44px] cursor-pointer"
              >
                {t("catalog.clearAll")}
              </button>
              <button
                type="button"
                onClick={applyDrawerFilters}
                className="flex-1 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold text-white bg-brand-primary hover:bg-brand-primary-dark shadow-sm transition-colors min-h-[44px] cursor-pointer"
              >
                {t("catalog.show")} {stagedExams.length}{" "}
                {stagedExams.length === 1
                  ? t("catalog.testLabelSingular")
                  : t("catalog.testLabelPlural")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
