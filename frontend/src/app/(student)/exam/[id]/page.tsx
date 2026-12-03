import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { ExamListItem } from "@/types";
import ExamSessionClient from "./ExamSessionClient";

function getServerApiBaseUrl(): string {
  const internal = process.env.INTERNAL_API_URL?.trim().replace(/\/+$/, "");
  if (internal && /^https?:\/\//i.test(internal)) {
    return internal.endsWith("/api/v1") ? internal : `${internal}/api/v1`;
  }
  const pub = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (pub && /^https?:\/\//i.test(pub)) {
    return pub.endsWith("/api/v1") ? pub : `${pub}/api/v1`;
  }
  const host = process.env.HOSTNAME ? "http://backend:8000" : "http://localhost:8000";
  return `${host}/api/v1`;
}

async function fetchPublicExamMetadata(examId: string): Promise<ExamListItem | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(
      `${getServerApiBaseUrl()}/exams/${encodeURIComponent(examId)}`,
      {
        signal: controller.signal,
        next: { revalidate: 60 },
      }
    );
    if (!res.ok) return null;
    return (await res.json()) as ExamListItem;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  const exam = await fetchPublicExamMetadata(params.id);
  const fallbackTitle = `${siteConfig.name} — WBPSC & WBCS Mock Test`;
  const fallbackDescription = siteConfig.tagline;

  if (!exam) {
    return {
      title: fallbackTitle,
      description: fallbackDescription,
      openGraph: {
        title: fallbackTitle,
        description: fallbackDescription,
        type: "website",
        siteName: siteConfig.name,
      },
      twitter: {
        card: "summary",
        title: fallbackTitle,
        description: fallbackDescription,
      },
    };
  }

  const examTitle = (exam.title_en || exam.title_bn || "Mock Test").trim();
  const pageTitle = `${examTitle} | ${siteConfig.name}`;
  const metaParts: string[] = [];
  if (exam.question_count > 0) metaParts.push(`${exam.question_count} Questions`);
  if (exam.duration_minutes > 0) metaParts.push(`${exam.duration_minutes} Mins`);
  if (Number(exam.total_marks) > 0) metaParts.push(`${exam.total_marks} Marks`);
  if (exam.is_free) metaParts.push("Free Mock Test");

  const metaSummary = metaParts.join(" · ");
  const description = metaSummary
    ? `${metaSummary} — Attempt this mock test on ${siteConfig.name} and check your All-Bengal rank.`
    : fallbackDescription;

  return {
    title: pageTitle,
    description,
    openGraph: {
      title: pageTitle,
      description,
      type: "website",
      siteName: siteConfig.name,
      url: `https://${siteConfig.domain}/exam/${encodeURIComponent(exam.id || params.id)}`,
    },
    twitter: {
      card: "summary",
      title: pageTitle,
      description,
    },
  };
}

export default function ExamSessionPage() {
  return <ExamSessionClient />;
}
