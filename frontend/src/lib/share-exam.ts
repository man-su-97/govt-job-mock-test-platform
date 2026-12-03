import { siteConfig } from "@/config/site";

export interface BuildExamSharePayloadInput {
  examId: string;
  title: string;
  questionsCount?: number | null;
  durationMinutes?: number | null;
  totalMarks?: number | string | null;
  scoreText?: string | null;
  lang?: "en" | "bn";
}

export interface ExamSharePayload {
  url: string;
  title: string;
  text: string;
  fullMessage: string;
  whatsappUrl: string;
}

const DEFAULT_PRODUCTION_SITE_URL = "https://parikshagrid-client.vercel.app";

export function getCanonicalSiteOrigin(): string {
  const envSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim()
    .replace(/^['"]+|['"]+$/g, "")
    .replace(/\/+$/, "");
  const fallbackOrigin =
    envSiteUrl && /^https?:\/\//i.test(envSiteUrl)
      ? envSiteUrl
      : DEFAULT_PRODUCTION_SITE_URL;

  if (typeof window !== "undefined" && window.location) {
    let hostname = (window.location.hostname || "").toLowerCase();
    const origin = (window.location.origin || "").replace(/\/+$/, "");

    if (!hostname && origin) {
      try {
        hostname = new URL(origin).hostname.toLowerCase();
      } catch {
        // Ignore malformed origin in mocked environments
      }
    }

    if (hostname === "localhost" || hostname === "127.0.0.1") {
      return origin || `http://${hostname}:3000`;
    }

    if (
      hostname &&
      hostname.endsWith(".vercel.app") &&
      hostname !== "parikshagrid-client.vercel.app"
    ) {
      return fallbackOrigin;
    }

    if (origin) {
      return origin;
    }
  }

  return fallbackOrigin;
}

export function buildExamSharePayload({
  examId,
  title,
  questionsCount,
  durationMinutes,
  totalMarks,
  scoreText,
  lang = "en",
}: BuildExamSharePayloadInput): ExamSharePayload {
  const safeExamId = encodeURIComponent(String(examId || "").trim());
  const url = `${getCanonicalSiteOrigin()}/exam/${safeExamId}`;
  const cleanTitle = (title || (lang === "bn" ? "মক টেস্ট" : "Mock Test")).trim();
  const cleanScore = scoreText ? scoreText.trim() : "";

  const metaPartsEn: string[] = [];
  const metaPartsBn: string[] = [];

  if (typeof questionsCount === "number" && questionsCount > 0) {
    metaPartsEn.push(`${questionsCount} Qs`);
    metaPartsBn.push(`${questionsCount}টি প্রশ্ন`);
  }
  if (typeof durationMinutes === "number" && durationMinutes > 0) {
    metaPartsEn.push(`${durationMinutes} mins`);
    metaPartsBn.push(`${durationMinutes} মিনিট`);
  }
  const numericMarks =
    totalMarks !== null && totalMarks !== undefined && totalMarks !== ""
      ? Number(totalMarks)
      : NaN;
  if (!Number.isNaN(numericMarks) && numericMarks > 0) {
    metaPartsEn.push(`${numericMarks} marks`);
    metaPartsBn.push(`${numericMarks} নম্বর`);
  }

  const metaSuffixEn = metaPartsEn.length > 0 ? ` (${metaPartsEn.join(" · ")})` : "";
  const metaSuffixBn = metaPartsBn.length > 0 ? ` (${metaPartsBn.join(" · ")})` : "";

  let text: string;
  if (lang === "bn") {
    if (cleanScore) {
      text = `${siteConfig.nameBn}-এ "${cleanTitle}" মক টেস্টে আমি ${cleanScore} পেয়েছি!${metaSuffixBn} তুমি কি আমার স্কোর ছাড়াতে পারবে?`;
    } else {
      text = `${siteConfig.nameBn}-এ "${cleanTitle}" মক টেস্টটি দিয়ে দেখো${metaSuffixBn} — নিজের প্রস্তুতি আর অল-বেঙ্গল র‍্যাঙ্ক যাচাই করে নাও!`;
    }
  } else {
    if (cleanScore) {
      text = `I scored ${cleanScore} in "${cleanTitle}" on ${siteConfig.name}!${metaSuffixEn} Can you beat my score?`;
    } else {
      text = `Try "${cleanTitle}" on ${siteConfig.name}${metaSuffixEn} — test your prep and check your All-Bengal rank!`;
    }
  }

  const fullMessage = `${text}\n${url}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(fullMessage)}`;

  return {
    url,
    title: cleanTitle,
    text,
    fullMessage,
    whatsappUrl,
  };
}
