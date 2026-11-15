"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Clock, BookOpen, Search, ArrowLeft } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { ExamListItem } from "@/types";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export const ExamCatalogView: React.FC = () => {
  const [exams, setExams] = useState<ExamListItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [categories, setCategories] = useState<{ slug: string; label: string }[]>([
    { slug: "all", label: "All Exams" },
  ]);

  useEffect(() => {
    async function loadCategories() {
      try {
        const remoteCats = await apiClient.getCategories();
        if (remoteCats && remoteCats.length > 0) {
          setCategories([
            { slug: "all", label: "All Exams" },
            ...remoteCats.map((c) => ({ slug: c.slug, label: c.name_en })),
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
        const res = await apiClient.getExams(
          selectedCategory === "all" ? undefined : selectedCategory
        );
        setExams(res.items || []);
      } catch (err) {
        console.warn("Failed to fetch exam catalog:", err);
        setExams([]);
      } finally {
        setIsLoading(false);
      }
    }
    fetchCatalog();
  }, [selectedCategory]);

  return (
    <div className="space-y-6 pb-24 pt-4 px-4 sm:px-6 md:px-8 w-full max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center space-x-2">
        <Link href="/dashboard" className="p-1 -ml-1 text-slate-600 hover:text-slate-900 touch-target">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-base md:text-lg font-bold text-slate-900">Examination Catalog</h1>
      </div>

      {/* Category Pills (Horizontal Scroll) */}
      <div className="overflow-hidden -mx-4 px-4 sm:mx-0 sm:px-0">
        <div className="flex flex-row overflow-x-auto gap-3 pb-4 pt-1 w-full snap-x snap-mandatory [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat.slug;
            return (
              <button
                key={cat.slug}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`flex-shrink-0 whitespace-nowrap px-4 py-2 rounded-full text-xs md:text-sm font-semibold transition-all touch-target min-h-[40px] cursor-pointer snap-start ${
                  isSelected
                    ? "bg-primary-600 text-white shadow-sm"
                    : "bg-white text-slate-600 border border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* List */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 bg-slate-100 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : exams.length === 0 ? (
        <div className="text-center py-12 text-slate-500 text-sm">
          No examinations found in this category.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {exams.map((exam) => (
            <Card key={exam.id} className="space-y-3 flex flex-col justify-between p-4 md:p-5">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge variant="success" size="sm" className="mb-1.5">
                      {exam.category.name_en}
                    </Badge>
                    <h2 className="text-sm md:text-base font-bold text-slate-900 leading-snug">
                      {exam.title_en}
                    </h2>
                    <p className="text-xs text-slate-500 font-bengali">
                    {exam.title_bn}
                  </p>
                </div>
                {exam.is_free && (
                  <Badge variant="neutral" size="sm">
                    FREE
                  </Badge>
                )}
              </div>

              <div className="flex items-center space-x-4 text-xs text-slate-500 pt-1 border-t border-slate-100">
                <div className="flex items-center space-x-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>{exam.duration_minutes} mins</span>
                </div>
                <div className="flex items-center space-x-1">
                  <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                  <span>{exam.total_marks} Marks</span>
                </div>
                <div className="text-red-600 font-medium text-[11px]">
                  -{exam.negative_marks_per_question} neg
                </div>
              </div>
            </div>

            <Link href={`/exam/${exam.id}`} className="block">
              <Button variant="primary" size="sm" className="w-full text-xs">
                Attempt Test
              </Button>
            </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
