import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { getApiBaseUrl } from "@/lib/api-client";
import { getCanonicalSiteOrigin } from "@/lib/share-exam";
import { ExamListItem } from "@/types";
import ExamSessionClient from "./ExamSessionClient";

async function fetchPublicExamMetadata(examId: string): Promise<ExamListItem | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(
      `${getApiBaseUrl()}/exams/${encodeURIComponent(examId)}`,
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
  const canonicalOrigin = getCanonicalSiteOrigin();
  const canonicalUrl = `${canonicalOrigin}/exam/${encodeURIComponent(exam?.id || params.id)}`;
  const fallbackTitle = `${siteConfig.name} — WBPSC & WBCS Mock Test`;
  const fallbackDescription = siteConfig.tagline;

  if (!exam) {
    return {
      metadataBase: new URL(canonicalOrigin),
      title: fallbackTitle,
      description: fallbackDescription,
      alternates: {
        canonical: canonicalUrl,
      },
      openGraph: {
        title: fallbackTitle,
        description: fallbackDescription,
        type: "website",
        siteName: siteConfig.name,
        url: canonicalUrl,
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
    metadataBase: new URL(canonicalOrigin),
    title: pageTitle,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: pageTitle,
      description,
      type: "website",
      siteName: siteConfig.name,
      url: canonicalUrl,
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
