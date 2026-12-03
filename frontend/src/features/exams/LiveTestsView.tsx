"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Radio,
  Clock,
  Calendar,
  CalendarDays,
  Sparkles,
  BookOpen,
  Award,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  FileText,
  Lock,
  ChevronRight,
  ChevronLeft,
  Trophy,
  Filter,
  X,
  RotateCcw,
} from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { ExamListItem } from "@/types";
import { siteConfig } from "@/config/site";
import { useLanguage } from "@/context/LanguageContext";
import { ShareExamButton } from "@/components/exam/ShareExamButton";

// Converts any ISO timestamp or Date object into a standard YYYY-MM-DD string in Asia/Kolkata timezone
export function getKolkataDateString(dateInput?: string | Date | null): string {
  if (!dateInput) return "";
  try {
    const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); // Returns "YYYY-MM-DD"
  } catch {
    return "";
  }
}

// Countdown timer hook for upcoming live events
function useLiveCountdown(targetDateStr?: string | null) {
  const [timeLeft, setTimeLeft] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    isOver: boolean;
  }>({ days: 0, hours: 0, minutes: 0, seconds: 0, isOver: false });

  useEffect(() => {
    if (!targetDateStr) return;

    function calculate() {
      const target = new Date(targetDateStr!).getTime();
      const now = Date.now();
      const diff = target - now;

      if (diff <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0, isOver: true });
        return;
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      setTimeLeft({ days, hours, minutes, seconds, isOver: false });
    }

    calculate();
    const interval = setInterval(calculate, 1000);
    return () => clearInterval(interval);
  }, [targetDateStr]);

  return timeLeft;
}

// Subcomponent for countdown display
function UpcomingCountdownCard({ exam }: { exam: ExamListItem }) {
  const { lang, pickLang } = useLanguage();
  const countdown = useLiveCountdown(exam.scheduled_start_at);

  const formattedStartTime = exam.scheduled_start_at
    ? new Date(exam.scheduled_start_at).toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Kolkata",
      }) + " IST"
    : "Sunday 10:00 AM IST";

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-soft p-5 sm:p-6 space-y-4 transition-all hover:border-brand-primary/40">
      {/* Header Badge */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200">
          <Calendar className="w-3.5 h-3.5 text-amber-600" />
          <span>Scheduled Live Test</span>
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 shrink-0">
            <Sparkles className="w-3 h-3 text-emerald-600" />
            <span>100% Free Entry</span>
          </span>
          <ShareExamButton
            variant="icon"
            examId={exam.id}
            title={pickLang(exam.title_en, exam.title_bn)}
            questionsCount={exam.question_count}
            durationMinutes={exam.duration_minutes}
            totalMarks={exam.total_marks}
            lang={lang}
          />
        </div>
      </div>

      {/* Title (Single Language) */}
      <div className="space-y-1">
        <h3
          className={`text-base sm:text-lg font-bold text-slate-900 leading-snug ${
            lang === "bn" ? "font-bengali" : ""
          }`}
        >
          {pickLang(exam.title_en, exam.title_bn)}
        </h3>
      </div>

      {/* Start Date & Time banner */}
      <div className="flex items-center gap-2 p-2.5 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600">
        <Clock className="w-4 h-4 text-brand-primary shrink-0" />
        <span>
          Live Window Opens: <strong className="text-slate-900 font-semibold">{formattedStartTime}</strong>
        </span>
      </div>

      {/* Countdown Box */}
      <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white rounded-xl p-4 text-center space-y-2 border border-brand-primary/30 shadow-inner">
        <span className="text-[10px] font-bold text-indigo-300 uppercase tracking-widest block">
          Test Arena Unlocks In
        </span>

        <div className="grid grid-cols-4 gap-2 max-w-xs mx-auto">
          <div className="bg-white/10 rounded-lg py-1.5 border border-white/10">
            <span className="text-lg sm:text-xl font-black block font-mono">
              {String(countdown.days).padStart(2, "0")}
            </span>
            <span className="text-[9px] uppercase tracking-wider text-slate-400">Days</span>
          </div>
          <div className="bg-white/10 rounded-lg py-1.5 border border-white/10">
            <span className="text-lg sm:text-xl font-black block font-mono">
              {String(countdown.hours).padStart(2, "0")}
            </span>
            <span className="text-[9px] uppercase tracking-wider text-slate-400">Hours</span>
          </div>
          <div className="bg-white/10 rounded-lg py-1.5 border border-white/10">
            <span className="text-lg sm:text-xl font-black block font-mono">
              {String(countdown.minutes).padStart(2, "0")}
            </span>
            <span className="text-[9px] uppercase tracking-wider text-slate-400">Mins</span>
          </div>
          <div className="bg-white/10 rounded-lg py-1.5 border border-white/10">
            <span className="text-lg sm:text-xl font-black block font-mono text-emerald-400">
              {String(countdown.seconds).padStart(2, "0")}
            </span>
            <span className="text-[9px] uppercase tracking-wider text-slate-400">Secs</span>
          </div>
        </div>
      </div>

      {/* Weekly Syllabus Breakdown */}
      {exam.syllabus_notes && (
        <div className="p-3 bg-indigo-50/60 rounded-xl border border-indigo-100 text-xs space-y-1">
          <strong className="text-indigo-950 font-bold block flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-brand-primary" />
            <span>Weekly Syllabus Breakdown:</span>
          </strong>
          <p className="text-indigo-900/90 leading-relaxed whitespace-pre-line text-[11px]">
            {exam.syllabus_notes}
          </p>
        </div>
      )}

      {/* Metadata Strip */}
      <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-100">
        <span>{exam.question_count} Questions • {exam.duration_minutes} Mins</span>
        <span>All-Bengal Rank + Percentile</span>
      </div>

      {/* Action CTA */}
      {countdown.isOver ? (
        <Link href={`/exam/${exam.id}?mode=EXAM`} className="block w-full">
          <button className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs sm:text-sm shadow-soft transition-all cursor-pointer flex items-center justify-center gap-1.5">
            <Radio className="w-4 h-4 animate-pulse" />
            <span>Live Now — Enter Arena</span>
          </button>
        </Link>
      ) : (
        <button
          disabled
          className="w-full py-3 bg-slate-100 border border-slate-200 text-slate-400 font-bold rounded-xl text-xs sm:text-sm cursor-not-allowed flex items-center justify-center gap-1.5"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>Opens at Scheduled Start Time</span>
        </button>
      )}
    </div>
  );
}

// ── Interactive Monthly Schedule Calendar Component ─────────────────────────────
interface MonthlyScheduleCalendarProps {
  scheduledExams: ExamListItem[];
  selectedDateStr: string | null;
  onSelectDate: (dateStr: string | null) => void;
}

function MonthlyScheduleCalendar({
  scheduledExams,
  selectedDateStr,
  onSelectDate,
}: MonthlyScheduleCalendarProps) {
  // Calendar month state (defaults to earliest active/upcoming test, falling back to current IST month)
  const [viewDate, setViewDate] = useState<Date>(() => new Date());

  // Automatically sync calendar to month of earliest Live Now or Upcoming test when scheduled exams load
  useEffect(() => {
    const nowTime = Date.now();
    const sortedActive = [...scheduledExams]
      .filter((e) => e.scheduled_start_at)
      .sort(
        (a, b) =>
          new Date(a.scheduled_start_at!).getTime() - new Date(b.scheduled_start_at!).getTime()
      );

    const activeOrUpcoming = sortedActive.find((e) => {
      const end = e.scheduled_end_at
        ? new Date(e.scheduled_end_at).getTime()
        : new Date(e.scheduled_start_at!).getTime() + 3600000;
      return end >= nowTime;
    });

    if (activeOrUpcoming?.scheduled_start_at) {
      setViewDate(new Date(activeOrUpcoming.scheduled_start_at));
    }
  }, [scheduledExams]);

  const now = new Date();
  const todayKolkata = getKolkataDateString(now);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth(); // 0 - 11

  const monthName = viewDate.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });

  // Calculate days in month and starting day of week
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startDayOfWeek = new Date(year, month, 1).getDay(); // 0 = Sun

  // Pre-index scheduled tests by their Kolkata date string (YYYY-MM-DD)
  const examsByDate = useMemo(() => {
    const map = new Map<
      string,
      {
        count: number;
        status: "LIVE" | "UPCOMING" | "PAST";
        exams: ExamListItem[];
      }
    >();

    for (const exam of scheduledExams) {
      if (!exam.scheduled_start_at) continue;
      const dateKey = getKolkataDateString(exam.scheduled_start_at);
      if (!dateKey) continue;

      const start = new Date(exam.scheduled_start_at).getTime();
      const end = exam.scheduled_end_at ? new Date(exam.scheduled_end_at).getTime() : start + 3600000;
      const nowTime = now.getTime();

      let status: "LIVE" | "UPCOMING" | "PAST" = "PAST";
      if (nowTime >= start && nowTime <= end) {
        status = "LIVE";
      } else if (nowTime < start) {
        status = "UPCOMING";
      }

      const existing = map.get(dateKey);
      if (!existing) {
        map.set(dateKey, { count: 1, status, exams: [exam] });
      } else {
        existing.count += 1;
        existing.exams.push(exam);
        // Status priority: LIVE > UPCOMING > PAST
        if (status === "LIVE" || existing.status === "PAST") {
          existing.status = status;
        }
      }
    }
    return map;
  }, [scheduledExams, now]);

  const handlePrevMonth = () => {
    setViewDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setViewDate(new Date(year, month + 1, 1));
  };

  const handleGoToday = () => {
    const today = new Date();
    setViewDate(today);
    onSelectDate(getKolkataDateString(today));
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-soft overflow-hidden transition-all">
      {/* Calendar Header */}
      <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 text-slate-900 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
            <CalendarDays className="w-4 h-4 text-indigo-600" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <span>{monthName}</span>
              <span className="text-[10px] font-mono text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full border border-indigo-200 font-bold">
                IST (Asia/Kolkata)
              </span>
            </h3>
            <p className="text-[10px] text-slate-500">
              Interactive Examination Schedule &amp; Weekly Syllabus Tracker
            </p>
          </div>
        </div>

        {/* Navigation Controls */}
        <div className="flex items-center space-x-1.5 text-xs">
          <button
            type="button"
            onClick={handleGoToday}
            className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold border border-slate-200 shadow-2xs transition-colors cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={handlePrevMonth}
            className="p-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-2xs transition-colors cursor-pointer"
            title="Previous Month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            className="p-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-2xs transition-colors cursor-pointer"
            title="Next Month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Legend Strip */}
      <div className="px-4 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2 text-[10px] text-slate-600">
        <span className="font-bold text-slate-500 uppercase tracking-wider">Status Indicators:</span>
        <div className="flex items-center gap-3 flex-wrap">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse ring-2 ring-rose-200" />
            <strong className="text-rose-700">Live Now</strong>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-indigo-600 ring-2 ring-indigo-200" />
            <strong className="text-indigo-700">Upcoming Live</strong>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-slate-400" />
            <span className="text-slate-500">Concluded</span>
          </span>
        </div>
      </div>

      {/* Weekday Labels */}
      <div className="p-3 sm:p-4">
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center mb-1 text-[11px] font-black uppercase tracking-wider text-slate-400">
          <div className="text-rose-500">Sun</div>
          <div>Mon</div>
          <div>Tue</div>
          <div>Wed</div>
          <div>Thu</div>
          <div>Fri</div>
          <div>Sat</div>
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {/* Empty prefix slots */}
          {Array.from({ length: startDayOfWeek }).map((_, idx) => (
            <div key={`empty-${idx}`} className="h-11 sm:h-13 rounded-xl bg-slate-50/50" />
          ))}

          {/* Actual month day slots */}
          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const dayNum = idx + 1;
            const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(
              dayNum
            ).padStart(2, "0")}`;
            const examData = examsByDate.get(dateStr);
            const isToday = dateStr === todayKolkata;
            const isSelected = dateStr === selectedDateStr;

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => {
                  if (isSelected) {
                    onSelectDate(null); // Toggle off
                  } else {
                    onSelectDate(dateStr);
                  }
                }}
                className={`h-12 sm:h-14 rounded-xl p-1 sm:p-1.5 flex flex-col justify-between items-center transition-all cursor-pointer relative ${
                  isSelected
                    ? "bg-brand-primary text-white shadow-md ring-2 ring-brand-primary/50 scale-[1.02]"
                    : examData
                    ? examData.status === "LIVE"
                      ? "bg-rose-50 border-2 border-rose-400 hover:bg-rose-100 text-rose-950"
                      : examData.status === "UPCOMING"
                      ? "bg-indigo-50/90 border-2 border-indigo-300 hover:bg-indigo-100 text-indigo-950"
                      : "bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-800"
                    : isToday
                    ? "bg-slate-100 border border-slate-300 hover:bg-slate-200 text-slate-900"
                    : "bg-white border border-slate-100 hover:bg-slate-50 text-slate-700"
                }`}
                title={
                  examData
                    ? `${examData.count} mock test(s) on ${dateStr} (${examData.status})`
                    : dateStr
                }
              >
                {/* Day Number */}
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`text-[11px] sm:text-xs font-bold leading-none ${
                      isSelected
                        ? "text-white"
                        : isToday
                        ? "text-indigo-600 font-black"
                        : "text-slate-800"
                    }`}
                  >
                    {dayNum}
                  </span>
                  {isToday && !isSelected && (
                    <span className="text-[8px] uppercase tracking-tighter text-indigo-700 font-extrabold bg-indigo-100 px-1 rounded-sm leading-tight">
                      Now
                    </span>
                  )}
                </div>

                {/* Scheduled Dot Indicator & Compact Text */}
                {examData && (
                  <div className="flex items-center gap-1 mt-auto w-full justify-center">
                    {examData.status === "LIVE" ? (
                      <span className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded-sm bg-rose-500 text-white font-black text-[8px] leading-tight shadow-xs animate-pulse">
                        <span className="w-1 h-1 rounded-full bg-white" />
                        <span>LIVE</span>
                      </span>
                    ) : examData.status === "UPCOMING" ? (
                      <span
                        className={`inline-flex items-center gap-0.5 px-1 py-0.2 rounded-sm font-black text-[8px] leading-tight ${
                          isSelected
                            ? "bg-amber-300 text-indigo-950 font-extrabold"
                            : "bg-indigo-600 text-white"
                        }`}
                      >
                        <span className="w-1 h-1 rounded-full bg-white/80" />
                        <span>{examData.count > 1 ? `${examData.count} Tests` : "1 Test"}</span>
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-0.5 px-1 py-0.2 rounded-sm font-semibold text-[8px] leading-tight ${
                          isSelected ? "bg-white/20 text-white" : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        <span className="w-1 h-1 rounded-full bg-slate-400" />
                        <span>{examData.count > 1 ? `${examData.count} Tests` : "Done"}</span>
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export interface LiveTestsViewProps {
  initialExams?: ExamListItem[];
}

export const LiveTestsView: React.FC<LiveTestsViewProps> = ({ initialExams }) => {
  const { lang, pickLang } = useLanguage();
  const [exams, setExams] = useState<ExamListItem[]>(initialExams || []);
  const [isLoading, setIsLoading] = useState(!initialExams);
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(null);

  useEffect(() => {
    if (initialExams && initialExams.length > 0) return;
    async function fetchScheduledExams() {
      setIsLoading(true);
      try {
        const res = await apiClient.getExams();
        setExams(res.items || []);
      } catch (err) {
        console.warn("Failed to load live events:", err);
        setExams([]);
      } finally {
        setIsLoading(false);
      }
    }
    fetchScheduledExams();
  }, []);

  const now = new Date();

  // All Scheduled Live Events
  const scheduledExams = exams.filter((e) => e.is_scheduled_event);

  // Split exams into Live Now, Upcoming, and Past
  const liveNow = scheduledExams.filter((e) => {
    if (!e.scheduled_start_at || !e.scheduled_end_at) return false;
    const start = new Date(e.scheduled_start_at);
    const end = new Date(e.scheduled_end_at);
    return now >= start && now <= end;
  });

  const upcoming = scheduledExams.filter((e) => {
    if (!e.scheduled_start_at) return false;
    const start = new Date(e.scheduled_start_at);
    return now < start;
  });

  const past = scheduledExams.filter((e) => {
    if (!e.scheduled_end_at) return false;
    const end = new Date(e.scheduled_end_at);
    return now > end;
  });

  // Apply selected date filter (Asia/Kolkata date match)
  const displayLiveNow = selectedDateStr
    ? liveNow.filter((e) => getKolkataDateString(e.scheduled_start_at) === selectedDateStr)
    : liveNow;

  const displayUpcoming = selectedDateStr
    ? upcoming.filter((e) => getKolkataDateString(e.scheduled_start_at) === selectedDateStr)
    : upcoming;

  const displayPast = selectedDateStr
    ? past.filter((e) => getKolkataDateString(e.scheduled_start_at) === selectedDateStr)
    : past;

  const totalFilteredExams =
    displayLiveNow.length + displayUpcoming.length + displayPast.length;

  const formattedSelectedDate = selectedDateStr
    ? new Date(selectedDateStr + "T00:00:00+05:30").toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      })
    : "";

  return (
    <div className="space-y-6 pb-24 md:pb-12 pt-4 px-4 sm:px-6 md:px-8 w-full max-w-3xl mx-auto selection:bg-brand-primary selection:text-white">
      {/* ── 1. Hero Banner ─────────────────────────────────────────────────── */}
      <div className="relative p-6 sm:p-8 rounded-app overflow-hidden bg-gradient-to-br from-brand-primary-dark via-slate-900 to-brand-primary-dark border border-brand-primary/30 shadow-soft text-white select-none">
        <div className="absolute top-0 right-0 -mr-20 -mt-20 w-80 h-80 rounded-full bg-rose-500/15 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/4 -mb-20 w-72 h-72 rounded-full bg-brand-primary/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold leading-none tracking-wide text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-full shadow-2xs">
              <Radio className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
              <span>ALL-BENGAL LIVE ARENA</span>
            </span>

            <span className="text-xs text-slate-400 font-medium hidden sm:inline">
              Scheduled Live Windows • IST
            </span>
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-tight">
              Weekly All-Bengal Live Mock Tests
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 font-normal leading-relaxed max-w-[54ch]">
              Compete live with thousands of West Bengal PSC aspirants in synchronous exam windows. Free for all registered candidates with official state percentile declarations.
            </p>
          </div>

          {/* Quick Perks Strip */}
          <div className="grid grid-cols-3 gap-2 py-2 border-t border-white/10 text-xs">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">Entry Fee</span>
              <span className="font-extrabold text-emerald-400">100% Free</span>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">Ranking</span>
              <span className="font-extrabold text-amber-400">State Percentile</span>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">Interface</span>
              <span className="font-extrabold text-white">TCS-iON Standard</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── 2. Highlighted Scheduled Detail Panel for Selected Date ──────── */}
      {selectedDateStr && (
        <section className="space-y-4 bg-gradient-to-b from-indigo-50/80 via-white to-white p-5 sm:p-6 rounded-2xl border-2 border-brand-primary/40 shadow-soft animate-in fade-in duration-200">
          <div className="flex items-center justify-between gap-3 flex-wrap border-b border-indigo-100 pb-3">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <span>Scheduled on</span>
                  <span className="text-brand-primary underline decoration-2">{formattedSelectedDate}</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  {totalFilteredExams === 0
                    ? "No live competitions set for this date"
                    : `${totalFilteredExams} competition${totalFilteredExams === 1 ? "" : "s"} scheduled in Indian Standard Time (IST)`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedDateStr(null)}
              className="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-indigo-700 hover:text-indigo-950 font-bold rounded-xl border border-indigo-200 text-xs flex items-center space-x-1.5 cursor-pointer transition-colors shadow-2xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Show All Upcoming</span>
            </button>
          </div>

          {/* Cards for selected date */}
          {totalFilteredExams > 0 ? (
            <div className="space-y-4 pt-1">
              {displayLiveNow.map((exam) => (
                <div
                  key={exam.id}
                  className="bg-white rounded-2xl border-2 border-rose-500/50 shadow-soft p-5 sm:p-6 space-y-4 relative"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black text-rose-700 bg-rose-100 border border-rose-300">
                      <Radio className="w-3.5 h-3.5 text-rose-600 animate-pulse" />
                      <span>LIVE NOW IN ARENA</span>
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full shrink-0">
                        Free Entry (0 Credits)
                      </span>
                      <ShareExamButton
                        variant="icon"
                        examId={exam.id}
                        title={pickLang(exam.title_en, exam.title_bn)}
                        questionsCount={exam.question_count}
                        durationMinutes={exam.duration_minutes}
                        totalMarks={exam.total_marks}
                        lang={lang}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <h4 className={`text-lg font-extrabold text-slate-900 leading-snug ${lang === "bn" ? "font-bengali" : ""}`}>
                      {pickLang(exam.title_en, exam.title_bn)}
                    </h4>
                  </div>

                  {exam.syllabus_notes && (
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700">
                      <strong className="block text-slate-900 mb-0.5 font-bold">Test Syllabus:</strong>
                      <p className="leading-relaxed">{exam.syllabus_notes}</p>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-100">
                    <span>{exam.question_count} Questions • {exam.duration_minutes} Minutes</span>
                    <span>State percentile declared after window closes</span>
                  </div>

                  <Link href={`/exam/${exam.id}?mode=EXAM`} className="block w-full">
                    <button className="w-full py-3.5 bg-brand-primary hover:bg-brand-primary-dark text-white font-bold rounded-xl text-sm shadow-soft transition-all cursor-pointer flex items-center justify-center gap-2">
                      <span>Enter Live Test Arena</span>
                      <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </Link>
                </div>
              ))}

              {displayUpcoming.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {displayUpcoming.map((exam) => (
                    <UpcomingCountdownCard key={exam.id} exam={exam} />
                  ))}
                </div>
              )}

              {displayPast.length > 0 && (
                <div className="divide-y divide-slate-100 bg-white rounded-2xl border border-slate-200 shadow-soft">
                  {displayPast.map((exam) => (
                    <div key={exam.id} className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors first:rounded-t-2xl last:rounded-b-2xl">
                      <div className="min-w-0 space-y-0.5">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Concluded Live Event</span>
                        <h4 className={`font-bold text-slate-900 text-sm truncate ${lang === "bn" ? "font-bengali" : ""}`}>
                          {pickLang(exam.title_en, exam.title_bn)}
                        </h4>
                        <p className="text-[11px] text-slate-400">{exam.question_count} Questions • {exam.duration_minutes} Mins</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <ShareExamButton
                          variant="icon"
                          examId={exam.id}
                          title={pickLang(exam.title_en, exam.title_bn)}
                          questionsCount={exam.question_count}
                          durationMinutes={exam.duration_minutes}
                          totalMarks={exam.total_marks}
                          lang={lang}
                        />
                        <Link
                          href={`/exam/${exam.id}?mode=EXAM`}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 transition-colors"
                        >
                          Attempt Mock
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3 shadow-2xs">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-brand-primary flex items-center justify-center mx-auto">
                <Calendar className="w-6 h-6" />
              </div>
              <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
                No Live Mock Tests Scheduled on {formattedSelectedDate}
              </h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                There are no synchronous competitions scheduled for this specific date. Dates with colored status pills on the calendar above indicate upcoming live exams.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedDateStr(null)}
                  className="px-4 py-2 bg-brand-primary hover:bg-brand-primary-dark text-white font-bold rounded-xl text-xs shadow-soft transition-all cursor-pointer inline-flex items-center space-x-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Show All Upcoming</span>
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── 3. Active Live Now Section (Shown when no date filter is active) ── */}
      {!selectedDateStr && liveNow.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping inline-block" />
              <span className="text-rose-600">Live Now — Arena Open</span>
            </h2>
            <span className="text-xs font-bold text-rose-600 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-200">
              Active Window
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {liveNow.map((exam) => (
              <div
                key={exam.id}
                className="bg-white rounded-2xl border-2 border-rose-500/40 shadow-soft p-5 sm:p-6 space-y-4 relative"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black text-rose-700 bg-rose-100 border border-rose-300">
                    <Radio className="w-3.5 h-3.5 text-rose-600 animate-pulse" />
                    <span>LIVE COMPETITION ACTIVE</span>
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full shrink-0">
                      Free Entry (0 Credits)
                    </span>
                    <ShareExamButton
                      variant="icon"
                      examId={exam.id}
                      title={pickLang(exam.title_en, exam.title_bn)}
                      questionsCount={exam.question_count}
                      durationMinutes={exam.duration_minutes}
                      totalMarks={exam.total_marks}
                      lang={lang}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <h3 className={`text-lg font-extrabold text-slate-900 leading-snug ${lang === "bn" ? "font-bengali" : ""}`}>
                    {pickLang(exam.title_en, exam.title_bn)}
                  </h3>
                </div>

                {exam.syllabus_notes && (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700">
                    <strong className="block text-slate-900 mb-0.5 font-bold">Test Syllabus:</strong>
                    <p className="leading-relaxed">{exam.syllabus_notes}</p>
                  </div>
                )}

                <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-100">
                  <span>{exam.question_count} Questions • {exam.duration_minutes} Minutes</span>
                  <span>Results &amp; Percentile after window closes</span>
                </div>

                <Link href={`/exam/${exam.id}?mode=EXAM`} className="block w-full">
                  <button className="w-full py-3.5 bg-brand-primary hover:bg-brand-primary-dark text-white font-bold rounded-xl text-sm shadow-soft transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-[0.99]">
                    <span>Enter Live Test Arena</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── 4. Upcoming Scheduled Events (Shown when no date filter is active) ─ */}
      {!selectedDateStr && upcoming.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-brand-primary" />
              <span>Upcoming Scheduled Live Mocks</span>
            </h2>
            <span className="text-xs text-slate-400 font-medium">
              {upcoming.length} Event{upcoming.length === 1 ? "" : "s"} Scheduled
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {upcoming.map((exam) => (
              <UpcomingCountdownCard key={exam.id} exam={exam} />
            ))}
          </div>
        </section>
      )}

      {/* ── 5. Clean Empty State when No Live/Upcoming Tests Scheduled ───────── */}
      {!isLoading && !selectedDateStr && liveNow.length === 0 && upcoming.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-soft p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-brand-primary flex items-center justify-center mx-auto shadow-2xs">
            <Radio className="w-7 h-7" />
          </div>

          <div className="space-y-1.5 max-w-md mx-auto">
            <h3 className="text-base font-extrabold text-slate-900">
              No Live Test Scheduled Right Now
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              All-Bengal weekend live mock windows and weekly syllabus targets appear here as soon as they are announced.
            </p>
          </div>

          <div className="pt-2">
            <Link href="/exams">
              <button className="px-6 py-2.5 bg-brand-primary hover:bg-brand-primary-dark text-white font-bold rounded-xl text-xs shadow-soft transition-all cursor-pointer">
                Explore Full-Length Mocks
              </button>
            </Link>
          </div>
        </div>
      )}

      {/* ── 6. Interactive Monthly Schedule Calendar ──────────────────────── */}
      <MonthlyScheduleCalendar
        scheduledExams={scheduledExams}
        selectedDateStr={selectedDateStr}
        onSelectDate={setSelectedDateStr}
      />

      {/* ── 7. Past Completed Events (Shown when no date filter is active) ──── */}
      {!selectedDateStr && past.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>Past Live Mock Leaderboards</span>
            </h2>
            <Link
              href="/leaderboard"
              className="text-xs font-bold text-brand-primary hover:underline flex items-center gap-1"
            >
              <span>Bengal Leaderboard</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-slate-100 bg-white rounded-2xl border border-slate-200 shadow-soft">
            {past.map((exam) => (
              <div key={exam.id} className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors first:rounded-t-2xl last:rounded-b-2xl">
                <div className="min-w-0 space-y-0.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Concluded Live Event
                  </span>
                  <h4 className={`font-bold text-slate-900 text-sm truncate ${lang === "bn" ? "font-bengali" : ""}`}>
                    {pickLang(exam.title_en, exam.title_bn)}
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    {exam.question_count} Questions • {exam.duration_minutes} Mins
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <ShareExamButton
                    variant="icon"
                    examId={exam.id}
                    title={pickLang(exam.title_en, exam.title_bn)}
                    questionsCount={exam.question_count}
                    durationMinutes={exam.duration_minutes}
                    totalMarks={exam.total_marks}
                    lang={lang}
                  />
                  <Link
                    href={`/exam/${exam.id}?mode=EXAM`}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 transition-colors"
                  >
                    Attempt Mock
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
