"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BookOpen, ArrowLeft, Target, Sparkles, ChevronLeft, ChevronRight } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { ExamListItem } from "@/types";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ExamCard } from "@/components/exam/ExamCard";

export const ExamCatalogView: React.FC = () => {
  const searchParams = useSearchParams();
  const typeParam = searchParams.get("type"); // e.g. "TOPIC_PRACTICE"

  const [activeTab, setActiveTab] = useState<"ALL" | "FULL_MOCK" | "TOPIC_PRACTICE">(
    typeParam === "TOPIC_PRACTICE" ? "TOPIC_PRACTICE" : "ALL"
  );
  const [exams, setExams] = useState<ExamListItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [categories, setCategories] = useState<{
    slug: string;
    label: string;
    labelBn?: string | null;
  }[]>([
    { slug: "all", label: "All Exams", labelBn: "সকল পরীক্ষা" },
  ]);

  // ── Drag & Horizontal Scrolling State for Exam Categories ────────────────
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isMouseDown, setIsMouseDown] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeftState, setScrollLeftState] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkScrollability = useCallback(() => {
    if (!scrollRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
    setCanScrollLeft(scrollLeft > 2);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 2);
  }, []);

  useEffect(() => {
    checkScrollability();
    const handleResize = () => checkScrollability();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [categories, checkScrollability]);

  // Global mouseup release to catch fast dragging outside the element
  useEffect(() => {
    if (!isMouseDown) return;
    const handleGlobalMouseUp = () => {
      setIsMouseDown(false);
      setTimeout(() => setIsDragging(false), 50);
      checkScrollability();
    };
    window.addEventListener("mouseup", handleGlobalMouseUp);
    return () => window.removeEventListener("mouseup", handleGlobalMouseUp);
  }, [isMouseDown, checkScrollability]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!scrollRef.current) return;
    setIsMouseDown(true);
    setIsDragging(false);
    setStartX(e.pageX - scrollRef.current.offsetLeft);
    setScrollLeftState(scrollRef.current.scrollLeft);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isMouseDown || !scrollRef.current) return;
    const x = e.pageX - scrollRef.current.offsetLeft;
    const walk = (x - startX) * 1.2;
    if (Math.abs(walk) > 4) {
      setIsDragging(true);
      scrollRef.current.scrollLeft = scrollLeftState - walk;
      checkScrollability();
    }
  };

  const handleMouseUp = () => {
    setIsMouseDown(false);
    setTimeout(() => {
      setIsDragging(false);
    }, 50);
    checkScrollability();
  };

  const handleMouseLeave = () => {
    setIsMouseDown(false);
    setTimeout(() => {
      setIsDragging(false);
    }, 50);
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (!scrollRef.current) return;
    if (Math.abs(e.deltaX) < Math.abs(e.deltaY)) {
      scrollRef.current.scrollLeft += e.deltaY;
      checkScrollability();
    }
  };

  const scrollByAmount = (amount: number) => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: amount, behavior: "smooth" });
  };

  useEffect(() => {
    if (typeParam === "TOPIC_PRACTICE") {
      setActiveTab("TOPIC_PRACTICE");
    }
  }, [typeParam]);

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

  useEffect(() => {
    async function fetchCatalog() {
      setIsLoading(true);
      try {
        const res = await apiClient.getExams({
          categorySlug: selectedCategory === "all" ? undefined : selectedCategory,
          examType: activeTab === "ALL" ? undefined : activeTab,
        });

        // Fallback: If filtering by TOPIC_PRACTICE and 0 records found with exact TOPIC_PRACTICE enum,
        // show tests that have chapter or subject drills so practice mode is accessible
        if (activeTab === "TOPIC_PRACTICE" && (!res.items || res.items.length === 0)) {
          const allRes = await apiClient.getExams({
            categorySlug: selectedCategory === "all" ? undefined : selectedCategory,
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
  }, [selectedCategory, activeTab]);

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
            Official government examination mocks &amp; chapter practice drills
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
              onClick={() => scrollByAmount(-180)}
              disabled={!canScrollLeft}
              aria-label="Scroll left"
              className={`w-5 h-5 rounded-md flex items-center justify-center transition-all ${
                canScrollLeft
                  ? "bg-slate-200 hover:bg-brand-primary text-slate-700 hover:text-white cursor-pointer"
                  : "bg-slate-100 text-slate-300 cursor-not-allowed opacity-40"
              }`}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => scrollByAmount(180)}
              disabled={!canScrollRight}
              aria-label="Scroll right"
              className={`w-5 h-5 rounded-md flex items-center justify-center transition-all ${
                canScrollRight
                  ? "bg-slate-200 hover:bg-brand-primary text-slate-700 hover:text-white cursor-pointer"
                  : "bg-slate-100 text-slate-300 cursor-not-allowed opacity-40"
              }`}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-hidden -mx-4 px-4 sm:mx-0 sm:px-0">
          <div
            ref={scrollRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseLeave}
            onWheel={handleWheel}
            onScroll={checkScrollability}
            className="flex flex-row overflow-x-auto gap-2.5 pb-2 pt-1 w-full no-scrollbar [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] touch-pan-x cursor-grab active:cursor-grabbing select-none"
          >
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat.slug;
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => {
                    if (isDragging) return;
                    setSelectedCategory(cat.slug);
                  }}
                  className={`flex-shrink-0 whitespace-nowrap px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all touch-target min-h-[36px] cursor-pointer select-none active:scale-95 ${
                    isSelected
                      ? "bg-brand-primary text-white shadow-xs font-bold"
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
        </div>
      </div>

      {/* List */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-36 bg-slate-100 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : exams.length === 0 ? (
        <Card className="p-8 text-center space-y-2 bg-white">
          <p className="text-sm font-bold text-slate-800">No mock tests found</p>
          <p className="text-xs text-slate-500 max-w-xs mx-auto">
            {activeTab === "TOPIC_PRACTICE"
              ? "No specific topic practice drills in this category yet. You can attempt any test in Practice Mode!"
              : "No examinations currently available in this category."}
          </p>
          {activeTab === "TOPIC_PRACTICE" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActiveTab("ALL")}
              className="text-xs font-bold mt-2"
            >
              Show All Mock Tests
            </Button>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 auto-rows-fr items-stretch">
          {exams.map((exam) => {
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
