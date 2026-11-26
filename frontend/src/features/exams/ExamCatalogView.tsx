"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  ArrowLeft,
  Target,
  Sparkles,
  ChevronLeft,
  ChevronRight,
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
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { ExamListItem } from "@/types";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ExamCard } from "@/components/exam/ExamCard";

// Standard Subject Definitions matching platform curriculum
const MAJOR_SUBJECTS = [
  { key: "all", label: "All Subjects", labelBn: "সকল বিষয়", icon: Layers },
  { key: "Math", label: "Math", labelBn: "গণিত", icon: Calculator },
  { key: "English", label: "English", labelBn: "ইংরেজি", icon: Languages },
  { key: "Reasoning", label: "Reasoning", labelBn: "রিজনিং", icon: BrainCircuit },
  { key: "GK", label: "GK", labelBn: "সাধারণ জ্ঞান", icon: Globe },
];

// Curated Topic/Chapter Suggestions for West Bengal Competitive Exams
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

const ALL_CURATED_TOPICS = [
  "Compound Interest",
  "Percentage",
  "Profit & Loss",
  "Indian History",
  "Geography of West Bengal",
  "Indian Polity & Constitution",
  "Vocabulary",
  "Grammar & Sentence Structure",
  "Coding-Decoding",
  "General Science",
];

export const ExamCatalogView: React.FC = () => {
  const searchParams = useSearchParams();
  const typeParam = searchParams.get("type"); // e.g. "TOPIC_PRACTICE"
  const categoryParam = searchParams.get("category"); // e.g. "wbcs"
  const topicParam = searchParams.get("topic") || searchParams.get("chapter");
  const subjectParam = searchParams.get("subject");

  const [activeTab, setActiveTab] = useState<"ALL" | "FULL_MOCK" | "TOPIC_PRACTICE">(
    typeParam === "TOPIC_PRACTICE" ? "TOPIC_PRACTICE" : "ALL"
  );
  const [exams, setExams] = useState<ExamListItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>(categoryParam || "all");
  const [selectedSubject, setSelectedSubject] = useState<string>(subjectParam || "all");
  const [selectedTopic, setSelectedTopic] = useState<string>(topicParam || "all");
  const [availableTopics, setAvailableTopics] = useState<string[]>(ALL_CURATED_TOPICS);
  const [isLoading, setIsLoading] = useState(true);
  const [categories, setCategories] = useState<
    Array<{
      slug: string;
      label: string;
      labelBn?: string | null;
    }>
  >([
    { slug: "all", label: "All Exams", labelBn: "সকল পরীক্ষা" },
  ]);

  // ── Drag & Horizontal Scrolling State for Exam Categories ────────────────
  const categoryScrollRef = useRef<HTMLDivElement>(null);
  const [isCategoryMouseDown, setIsCategoryMouseDown] = useState(false);
  const [categoryStartX, setCategoryStartX] = useState(0);
  const [categoryScrollLeft, setCategoryScrollLeft] = useState(0);
  const [isCategoryDragging, setIsCategoryDragging] = useState(false);
  const [canScrollLeftCategory, setCanScrollLeftCategory] = useState(false);
  const [canScrollRightCategory, setCanScrollRightCategory] = useState(false);

  const checkCategoryScrollability = useCallback(() => {
    if (!categoryScrollRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = categoryScrollRef.current;
    setCanScrollLeftCategory(scrollLeft > 2);
    setCanScrollRightCategory(scrollLeft + clientWidth < scrollWidth - 2);
  }, []);

  useEffect(() => {
    checkCategoryScrollability();
    const handleResize = () => checkCategoryScrollability();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [categories, checkCategoryScrollability]);

  useEffect(() => {
    if (!isCategoryMouseDown) return;
    const handleGlobalMouseUp = () => {
      setIsCategoryMouseDown(false);
      setTimeout(() => setIsCategoryDragging(false), 50);
      checkCategoryScrollability();
    };
    window.addEventListener("mouseup", handleGlobalMouseUp);
    return () => window.removeEventListener("mouseup", handleGlobalMouseUp);
  }, [isCategoryMouseDown, checkCategoryScrollability]);

  const handleCategoryMouseDown = (e: React.MouseEvent) => {
    if (!categoryScrollRef.current) return;
    setIsCategoryMouseDown(true);
    setIsCategoryDragging(false);
    setCategoryStartX(e.pageX - categoryScrollRef.current.offsetLeft);
    setCategoryScrollLeft(categoryScrollRef.current.scrollLeft);
  };

  const handleCategoryMouseMove = (e: React.MouseEvent) => {
    if (!isCategoryMouseDown || !categoryScrollRef.current) return;
    const x = e.pageX - categoryScrollRef.current.offsetLeft;
    const walk = (x - categoryStartX) * 1.2;
    if (Math.abs(walk) > 4) {
      setIsCategoryDragging(true);
      categoryScrollRef.current.scrollLeft = categoryScrollLeft - walk;
      checkCategoryScrollability();
    }
  };

  const handleCategoryMouseUp = () => {
    setIsCategoryMouseDown(false);
    setTimeout(() => setIsCategoryDragging(false), 50);
    checkCategoryScrollability();
  };

  const handleCategoryMouseLeave = () => {
    setIsCategoryMouseDown(false);
    setTimeout(() => setIsCategoryDragging(false), 50);
  };

  const handleCategoryWheel = (e: React.WheelEvent) => {
    if (!categoryScrollRef.current) return;
    if (Math.abs(e.deltaX) < Math.abs(e.deltaY)) {
      categoryScrollRef.current.scrollLeft += e.deltaY;
      checkCategoryScrollability();
    }
  };

  const scrollCategoryByAmount = (amount: number) => {
    if (!categoryScrollRef.current) return;
    categoryScrollRef.current.scrollBy({ left: amount, behavior: "smooth" });
  };

  // ── Drag & Horizontal Scrolling State for Topic Filter Pills ─────────────
  const topicScrollRef = useRef<HTMLDivElement>(null);
  const [isTopicMouseDown, setIsTopicMouseDown] = useState(false);
  const [topicStartX, setTopicStartX] = useState(0);
  const [topicScrollLeft, setTopicScrollLeft] = useState(0);
  const [isTopicDragging, setIsTopicDragging] = useState(false);
  const [canScrollLeftTopic, setCanScrollLeftTopic] = useState(false);
  const [canScrollRightTopic, setCanScrollRightTopic] = useState(false);

  const checkTopicScrollability = useCallback(() => {
    if (!topicScrollRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = topicScrollRef.current;
    setCanScrollLeftTopic(scrollLeft > 2);
    setCanScrollRightTopic(scrollLeft + clientWidth < scrollWidth - 2);
  }, []);

  useEffect(() => {
    checkTopicScrollability();
    const handleResize = () => checkTopicScrollability();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [availableTopics, checkTopicScrollability]);

  useEffect(() => {
    if (!isTopicMouseDown) return;
    const handleGlobalMouseUp = () => {
      setIsTopicMouseDown(false);
      setTimeout(() => setIsTopicDragging(false), 50);
      checkTopicScrollability();
    };
    window.addEventListener("mouseup", handleGlobalMouseUp);
    return () => window.removeEventListener("mouseup", handleGlobalMouseUp);
  }, [isTopicMouseDown, checkTopicScrollability]);

  const handleTopicMouseDown = (e: React.MouseEvent) => {
    if (!topicScrollRef.current) return;
    setIsTopicMouseDown(true);
    setIsTopicDragging(false);
    setTopicStartX(e.pageX - topicScrollRef.current.offsetLeft);
    setTopicScrollLeft(topicScrollRef.current.scrollLeft);
  };

  const handleTopicMouseMove = (e: React.MouseEvent) => {
    if (!isTopicMouseDown || !topicScrollRef.current) return;
    const x = e.pageX - topicScrollRef.current.offsetLeft;
    const walk = (x - topicStartX) * 1.2;
    if (Math.abs(walk) > 4) {
      setIsTopicDragging(true);
      topicScrollRef.current.scrollLeft = topicScrollLeft - walk;
      checkTopicScrollability();
    }
  };

  const handleTopicMouseUp = () => {
    setIsTopicMouseDown(false);
    setTimeout(() => setIsTopicDragging(false), 50);
    checkTopicScrollability();
  };

  const handleTopicMouseLeave = () => {
    setIsTopicMouseDown(false);
    setTimeout(() => setIsTopicDragging(false), 50);
  };

  const handleTopicWheel = (e: React.WheelEvent) => {
    if (!topicScrollRef.current) return;
    if (Math.abs(e.deltaX) < Math.abs(e.deltaY)) {
      topicScrollRef.current.scrollLeft += e.deltaY;
      checkTopicScrollability();
    }
  };

  const scrollTopicByAmount = (amount: number) => {
    if (!topicScrollRef.current) return;
    topicScrollRef.current.scrollBy({ left: amount, behavior: "smooth" });
  };

  // ── Sync URL Query Parameters ────────────────────────────────────────────
  useEffect(() => {
    if (typeParam === "TOPIC_PRACTICE") {
      setActiveTab("TOPIC_PRACTICE");
    }
  }, [typeParam]);

  useEffect(() => {
    if (categoryParam) {
      setSelectedCategory(categoryParam);
    }
  }, [categoryParam]);

  useEffect(() => {
    if (topicParam) {
      setSelectedTopic(topicParam);
    }
  }, [topicParam]);

  useEffect(() => {
    if (subjectParam) {
      setSelectedSubject(subjectParam);
    }
  }, [subjectParam]);

  // ── Load Remote Exam Categories ──────────────────────────────────────────
  useEffect(() => {
    async function loadCategories() {
      try {
        const remoteCats = await apiClient.getCategories();
        if (remoteCats && remoteCats.length > 0) {
          setCategories([
            { slug: "all", label: "All Exams", labelBn: "সকল পরীক্ষা" },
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

  // ── Load Topics/Chapters dynamically based on Selected Subject & Exams ───
  useEffect(() => {
    async function loadChapters() {
      try {
        const remoteChapters = await apiClient.getChapters(
          selectedSubject !== "all" ? selectedSubject : undefined
        );

        // Pick relevant curated base list
        const baseSuggestions =
          selectedSubject === "Math"
            ? CURATED_MATH_TOPICS
            : selectedSubject === "English"
            ? CURATED_ENGLISH_TOPICS
            : selectedSubject === "Reasoning"
            ? CURATED_REASONING_TOPICS
            : selectedSubject === "GK"
            ? CURATED_GK_TOPICS
            : ALL_CURATED_TOPICS;

        // Also aggregate distinct chapters and subjects from loaded exams
        const examChapters = exams
          .map((e) => e.chapter)
          .filter((c): c is string => Boolean(c && c.trim() && c.toLowerCase() !== "all"));

        const combined = Array.from(
          new Set([...remoteChapters, ...examChapters, ...baseSuggestions])
        ).filter((item): item is string => Boolean(item && item.trim()));

        setAvailableTopics(combined);
      } catch (err) {
        console.warn("Failed to load topic chapters:", err);
      }
    }
    loadChapters();
  }, [selectedSubject, exams]);

  // ── Fetch Exams Catalog ──────────────────────────────────────────────────
  useEffect(() => {
    async function fetchCatalog() {
      setIsLoading(true);
      try {
        const res = await apiClient.getExams({
          categorySlug: selectedCategory === "all" ? undefined : selectedCategory,
          subject: selectedSubject === "all" ? undefined : selectedSubject,
          examType: activeTab === "ALL" ? undefined : activeTab,
        });

        // Fallback: If filtering by TOPIC_PRACTICE and 0 records found with exact TOPIC_PRACTICE enum,
        // show tests that have chapter or subject drills so practice mode is accessible
        if (activeTab === "TOPIC_PRACTICE" && (!res.items || res.items.length === 0)) {
          const allRes = await apiClient.getExams({
            categorySlug: selectedCategory === "all" ? undefined : selectedCategory,
            subject: selectedSubject === "all" ? undefined : selectedSubject,
          });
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
  }, [selectedCategory, activeTab, selectedSubject]);

  // ── Client-side Filter Safeguard (matches chapter, title, and subject) ────
  const displayedExams = useMemo(() => {
    if (selectedTopic === "all" && selectedSubject === "all") {
      return exams;
    }

    return exams.filter((exam) => {
      // 1. Topic Match
      if (selectedTopic !== "all") {
        const topicNorm = selectedTopic.toLowerCase().trim();
        const examChapterNorm = (exam.chapter || "").toLowerCase().trim();
        const examTitleEn = (exam.title_en || "").toLowerCase();
        const examTitleBn = (exam.title_bn || "").toLowerCase();
        const syllabusNotes = (exam.syllabus_notes || "").toLowerCase();

        const matchesChapter = examChapterNorm === topicNorm;
        const matchesTitle = examTitleEn.includes(topicNorm) || examTitleBn.includes(topicNorm);
        const matchesSyllabus = syllabusNotes.includes(topicNorm);

        if (!matchesChapter && !matchesTitle && !matchesSyllabus) {
          return false;
        }
      }

      // 2. Subject Match
      if (selectedSubject !== "all") {
        const subjectNorm = selectedSubject.toLowerCase().trim();
        const examSubjectNorm = (exam.subject || "").toLowerCase().trim();
        const examTitleEn = (exam.title_en || "").toLowerCase();
        const examChapterNorm = (exam.chapter || "").toLowerCase();

        const matchesSubject =
          examSubjectNorm === subjectNorm ||
          examTitleEn.includes(subjectNorm) ||
          examChapterNorm.includes(subjectNorm);

        if (!matchesSubject) {
          return false;
        }
      }

      return true;
    });
  }, [exams, selectedTopic, selectedSubject]);

  // Count tests available for a given topic
  const getTopicCount = useCallback(
    (topicName: string) => {
      const topicNorm = topicName.toLowerCase().trim();
      return exams.filter((e) => {
        const ch = (e.chapter || "").toLowerCase().trim();
        const tEn = (e.title_en || "").toLowerCase();
        const tBn = (e.title_bn || "").toLowerCase();
        return ch === topicNorm || tEn.includes(topicNorm) || tBn.includes(topicNorm);
      }).length;
    },
    [exams]
  );

  // Filter out topics with 0 published tests in current scope so students never hit empty dead-ends
  const visibleTopics = useMemo(() => {
    return availableTopics
      .filter((topic) => {
        // Keep active topic visible if currently selected so student can see/unselect it
        if (selectedTopic.toLowerCase() === topic.toLowerCase()) {
          return true;
        }
        return getTopicCount(topic) > 0;
      })
      .sort((a, b) => getTopicCount(b) - getTopicCount(a));
  }, [availableTopics, getTopicCount, selectedTopic]);

  const isAnyFilterActive = selectedTopic !== "all" || selectedSubject !== "all";

  const handleResetFilters = () => {
    setSelectedTopic("all");
    setSelectedSubject("all");
  };

  return (
    <div className="space-y-5 pb-24 pt-4 px-4 sm:px-6 md:px-8 w-full max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center space-x-2">
        <Link
          href="/dashboard"
          className="p-1 -ml-1 text-slate-600 hover:text-slate-900 touch-target"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-base md:text-lg font-bold text-slate-900">Examination Catalog</h1>
          <p className="text-[11px] sm:text-xs text-slate-500">
            Official government examination mocks &amp; topic-wise practice drills
          </p>
        </div>
      </div>

      {/* ── Mode Switcher Tabs: All vs Full Mocks vs Practice Drills ── */}
      <div className="flex items-center gap-1.5 p-1.5 bg-slate-100 rounded-xl border border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab("ALL")}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            activeTab === "ALL"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          All Tests
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("FULL_MOCK")}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === "FULL_MOCK"
              ? "bg-white text-brand-primary-dark shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Full Mocks</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("TOPIC_PRACTICE")}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === "TOPIC_PRACTICE"
              ? "bg-brand-primary text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Target className="w-3.5 h-3.5" />
          <span>Practice Drills</span>
        </button>
      </div>

      {/* Practice Mode Informational Banner */}
      {activeTab === "TOPIC_PRACTICE" && (
        <div className="p-3 sm:p-4 bg-emerald-50 border border-emerald-300 rounded-xl flex items-start gap-2.5 text-xs text-emerald-950 animate-in fade-in duration-200">
          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-bold block">Unlimited Free Practice Drills (অনুশীলন)</span>
            <p className="text-emerald-800 text-[11px] leading-relaxed">
              Self-paced drills with <strong>no negative marking</strong>, <strong>0 credit deduction</strong>, and <strong>instant step-by-step solutions &amp; hints</strong> after every question.
            </p>
          </div>
        </div>
      )}

      {/* ── Category Pills (Horizontal Scroll with Drag Gesture & No Scrollbar) ── */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Filter by Exam / পরীক্ষা ফিল্টার
          </span>

          {/* Quick Scroll Chevron Controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollCategoryByAmount(-180)}
              disabled={!canScrollLeftCategory}
              aria-label="Scroll left"
              className={`w-5 h-5 rounded-md flex items-center justify-center transition-all ${
                canScrollLeftCategory
                  ? "bg-slate-200 hover:bg-brand-primary text-slate-700 hover:text-white cursor-pointer"
                  : "bg-slate-100 text-slate-300 cursor-not-allowed opacity-40"
              }`}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => scrollCategoryByAmount(180)}
              disabled={!canScrollRightCategory}
              aria-label="Scroll right"
              className={`w-5 h-5 rounded-md flex items-center justify-center transition-all ${
                canScrollRightCategory
                  ? "bg-slate-200 hover:bg-brand-primary text-slate-700 hover:text-white cursor-pointer"
                  : "bg-slate-100 text-slate-300 cursor-not-allowed opacity-40"
              }`}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="relative overflow-hidden -mx-4 px-4 sm:mx-0 sm:px-0">
          <div
            ref={categoryScrollRef}
            onMouseDown={handleCategoryMouseDown}
            onMouseMove={handleCategoryMouseMove}
            onMouseUp={handleCategoryMouseUp}
            onMouseLeave={handleCategoryMouseLeave}
            onWheel={handleCategoryWheel}
            onScroll={checkCategoryScrollability}
            className="flex flex-row overflow-x-auto gap-2.5 pr-6 pb-2 pt-1 w-full no-scrollbar [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] touch-pan-x cursor-grab active:cursor-grabbing select-none"
          >
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat.slug;
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => {
                    if (isCategoryDragging) return;
                    setSelectedCategory(cat.slug);
                  }}
                  className={`flex-shrink-0 whitespace-nowrap px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all touch-target min-h-[36px] cursor-pointer select-none active:scale-95 ${
                    isSelected
                      ? "bg-brand-primary text-white shadow-sm font-bold"
                      : "bg-white text-slate-600 border border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <span>{cat.label}</span>
                  {cat.labelBn && cat.labelBn !== cat.label && (
                    <span className="font-bengali text-[11px] opacity-80 ml-1">
                      ({cat.labelBn})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Subtle right-edge scroll fade indicator so trailing pills don't clip abruptly */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l from-white via-white/80 to-transparent z-10 transition-opacity duration-150 ${
              canScrollRightCategory ? "opacity-100" : "opacity-0"
            }`}
          />
        </div>
      </div>

      {/* ── TOPIC & SUBJECT WISE FILTER SECTION ───────────────────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-3.5 sm:p-4 space-y-3.5">
        {/* Section Header with Active Filter Count & Reset */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-brand-primary">
              <Tag className="w-3.5 h-3.5" />
            </div>
            <div>
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Topic-Wise Filter / অধ্যায় ফিল্টার
              </h2>
              <p className="text-[10px] text-slate-500 hidden sm:block">
                Target specific chapters &amp; high-yield PYQ topics
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAnyFilterActive && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-primary hover:text-brand-primary-dark bg-indigo-50/70 hover:bg-indigo-100/70 px-2.5 py-1 rounded-full transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Topics</span>
              </button>
            )}

            {/* Quick Scroll Chevron Controls for Topics */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollTopicByAmount(-180)}
                disabled={!canScrollLeftTopic}
                aria-label="Scroll topics left"
                className={`w-5 h-5 rounded-md flex items-center justify-center transition-all ${
                  canScrollLeftTopic
                    ? "bg-slate-200 hover:bg-brand-primary text-slate-700 hover:text-white cursor-pointer"
                    : "bg-slate-100 text-slate-300 cursor-not-allowed opacity-40"
                }`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => scrollTopicByAmount(180)}
                disabled={!canScrollRightTopic}
                aria-label="Scroll topics right"
                className={`w-5 h-5 rounded-md flex items-center justify-center transition-all ${
                  canScrollRightTopic
                    ? "bg-slate-200 hover:bg-brand-primary text-slate-700 hover:text-white cursor-pointer"
                    : "bg-slate-100 text-slate-300 cursor-not-allowed opacity-40"
                }`}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* 1. Subject Selector Chips (Compact Row) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar [-ms-overflow-style:none] [scrollbar-width:none]">
          {MAJOR_SUBJECTS.map((subj) => {
            const isSelected = selectedSubject.toLowerCase() === subj.key.toLowerCase();
            const Icon = subj.icon;
            return (
              <button
                key={subj.key}
                type="button"
                onClick={() => {
                  setSelectedSubject(subj.key);
                  setSelectedTopic("all");
                }}
                className={`flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer select-none active:scale-95 ${
                  isSelected
                    ? "bg-slate-900 text-white shadow-xs font-bold"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900 border border-transparent"
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isSelected ? "text-white" : "text-slate-500"}`} />
                <span>{subj.label}</span>
                {subj.labelBn && subj.key !== "all" && (
                  <span className="font-bengali text-[10px] opacity-80 hidden sm:inline">
                    ({subj.labelBn})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* 2. Drag & Scrollable Topic / Chapter Pills */}
        <div className="relative overflow-hidden -mx-3 px-3 sm:mx-0 sm:px-0">
          <div
            ref={topicScrollRef}
            onMouseDown={handleTopicMouseDown}
            onMouseMove={handleTopicMouseMove}
            onMouseUp={handleTopicMouseUp}
            onMouseLeave={handleTopicMouseLeave}
            onWheel={handleTopicWheel}
            onScroll={checkTopicScrollability}
            className="flex flex-row overflow-x-auto gap-2 pr-6 pb-1.5 pt-0.5 w-full no-scrollbar [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] touch-pan-x cursor-grab active:cursor-grabbing select-none"
          >
            {/* All Topics Default Pill */}
            <button
              type="button"
              onClick={() => {
                if (isTopicDragging) return;
                setSelectedTopic("all");
              }}
              className={`flex-shrink-0 whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-semibold transition-all touch-target min-h-[32px] cursor-pointer select-none active:scale-95 flex items-center gap-1.5 ${
                selectedTopic === "all"
                  ? "bg-brand-primary text-white shadow-xs font-bold"
                  : "bg-slate-50 text-slate-600 border border-slate-200 hover:border-slate-300 hover:bg-slate-100"
              }`}
            >
              <span>All Topics (সকল অধ্যায়)</span>
              {selectedTopic === "all" && <Check className="w-3 h-3 text-white" />}
            </button>

            {/* Individual Topic Pills (Filtered to topics with >= 1 published test in scope) */}
            {visibleTopics.map((topic) => {
              const isSelected = selectedTopic.toLowerCase() === topic.toLowerCase();
              const matchCount = getTopicCount(topic);

              return (
                <button
                  key={topic}
                  type="button"
                  onClick={() => {
                    if (isTopicDragging) return;
                    setSelectedTopic(isSelected ? "all" : topic);
                  }}
                  className={`flex-shrink-0 whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-semibold transition-all touch-target min-h-[32px] cursor-pointer select-none active:scale-95 flex items-center gap-1.5 ${
                    isSelected
                      ? "bg-brand-primary text-white shadow-xs font-bold ring-2 ring-brand-primary/20"
                      : "bg-white text-slate-700 border border-slate-200 hover:border-brand-primary/40 hover:bg-indigo-50/40"
                  }`}
                >
                  <span>{topic}</span>
                  {matchCount > 0 && (
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-slate-100 text-slate-600 group-hover:bg-indigo-100 group-hover:text-brand-primary"
                      }`}
                    >
                      {matchCount}
                    </span>
                  )}
                  {isSelected && <Check className="w-3 h-3 text-white ml-0.5" />}
                </button>
              );
            })}
          </div>

          {/* Subtle right-edge scroll fade indicator so pills and count badges don't clip abruptly */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l from-white via-white/80 to-transparent z-10 transition-opacity duration-150 ${
              canScrollRightTopic ? "opacity-100" : "opacity-0"
            }`}
          />
        </div>

        {/* 3. Active Filter Status Tag */}
        {selectedTopic !== "all" && (
          <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-xs">
            <div className="flex items-center gap-1.5 text-slate-600">
              <span className="text-[11px] text-slate-400">Filtering:</span>
              <span className="font-bold text-brand-primary bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md flex items-center gap-1">
                {selectedTopic}
                <button
                  type="button"
                  onClick={() => setSelectedTopic("all")}
                  aria-label="Remove topic filter"
                  className="hover:text-rose-600 ml-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
              <span className="text-[11px] text-slate-500">
                ({displayedExams.length} {displayedExams.length === 1 ? "test" : "tests"} found)
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSelectedTopic("all")}
              className="text-[11px] text-slate-500 hover:text-slate-800 underline cursor-pointer"
            >
              Clear Topic
            </button>
          </div>
        )}
      </div>

      {/* ── Mock Tests Grid ──────────────────────────────────────────────── */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-36 bg-slate-100 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : displayedExams.length === 0 ? (
        <Card className="p-8 text-center space-y-3 bg-white rounded-2xl border-slate-200">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Filter className="w-6 h-6" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-800">
              {selectedTopic !== "all"
                ? `No tests found for topic "${selectedTopic}"`
                : "No mock tests found"}
            </p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 leading-relaxed">
              {selectedTopic !== "all"
                ? `There are currently no mock tests cataloged under "${selectedTopic}" in this exam category. Try resetting the topic filter to view all available tests.`
                : activeTab === "TOPIC_PRACTICE"
                ? "No specific topic practice drills in this category yet. You can attempt any test in Practice Mode!"
                : "No examinations currently available in this category."}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {selectedTopic !== "all" && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setSelectedTopic("all")}
                className="text-xs font-bold"
              >
                Clear Topic Filter
              </Button>
            )}

            {isAnyFilterActive && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleResetFilters}
                className="text-xs font-bold"
              >
                <RotateCcw className="w-3 h-3 mr-1" />
                Reset All Filters
              </Button>
            )}

            {activeTab === "TOPIC_PRACTICE" && !isAnyFilterActive && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActiveTab("ALL")}
                className="text-xs font-bold"
              >
                Show All Mock Tests
              </Button>
            )}
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 auto-rows-fr items-stretch">
          {displayedExams.map((exam) => {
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
  );
};
