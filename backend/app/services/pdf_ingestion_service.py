import asyncio
import io
import json
import logging
import os
import re
import uuid
from typing import Any, Dict, List, Optional, Tuple

try:
    import httpx
except ImportError:
    httpx = None

try:
    from pypdf import PdfReader
except ImportError:
    PdfReader = None

from pydantic import BaseModel, Field, ValidationError

from app.core.config import settings
from app.services.sheet_parser import (
    get_openai_api_key,
    _clean_json_markdown,
    _clean_str_or_none,
)
from app.services.ai_settings_service import get_active_ai_config

logger = logging.getLogger("pdf_ingestion_service")

# Translation table converting Bengali digits (০-৯) to standard English digits (0-9)
BENGALI_TO_ENGLISH_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")


def normalize_bengali_numerals(text: Optional[str]) -> Optional[str]:
    """Standardizes Bengali numerals (০-৯) into English digits (0-9)."""
    if not text or not isinstance(text, str):
        return text
    return text.translate(BENGALI_TO_ENGLISH_DIGITS)


class ParsedMCQ(BaseModel):
    statement_en: Optional[str] = None
    statement_bn: Optional[str] = None
    option_a_en: Optional[str] = None
    option_a_bn: Optional[str] = None
    option_b_en: Optional[str] = None
    option_b_bn: Optional[str] = None
    option_c_en: Optional[str] = None
    option_c_bn: Optional[str] = None
    option_d_en: Optional[str] = None
    option_d_bn: Optional[str] = None
    correct_option: str = Field(default="A", description="Correct option key: A, B, C, or D")
    explanation_en: Optional[str] = None
    explanation_bn: Optional[str] = None
    difficulty: str = Field(default="MEDIUM", description="EASY, MEDIUM, or HARD")
    subject: Optional[str] = None
    needs_review: bool = Field(default=False, description="Flagged if answer key was ambiguous or missing")


SYSTEM_EXTRACTION_PROMPT = """You are an expert exam question extraction system specialized in West Bengal government competitive examinations (WBPSC Clerkship, Miscellaneous, WBCS, Food SI, WB Police, Primary TET).

Your task is to extract all Multiple Choice Questions (MCQs) from the provided exam text into a strict JSON object with a single top-level key "questions" containing a list of question objects.

Each question object MUST strictly follow this JSON structure:
{
  "statement_en": "Question text in English (or translated to English if source is Bengali)",
  "statement_bn": "Question text in Bengali (or translated to Bengali if source is English)",
  "option_a_en": "Option A in English",
  "option_a_bn": "Option A in Bengali",
  "option_b_en": "Option B in English",
  "option_b_bn": "Option B in Bengali",
  "option_c_en": "Option C in English",
  "option_c_bn": "Option C in Bengali",
  "option_d_en": "Option D in English",
  "option_d_bn": "Option D in Bengali",
  "correct_option": "A", // Exactly one of "A", "B", "C", or "D"
  "explanation_en": "Step-by-step verified explanation in English",
  "explanation_bn": "ধাপ অনুসারে স্পষ্ট ব্যাখ্যা বাংলায়",
  "difficulty": "MEDIUM", // Exactly one of "EASY", "MEDIUM", "HARD"
  "subject": "History / General Studies / Arithmetic", // Topic or subject name if discernible
  "needs_review": false // Set to true IF the correct answer is uncertain, disputed, or missing
}

CRITICAL RULES:
1. BILINGUAL COMPLETENESS: Both English and Bengali fields MUST be populated for all questions, options, and explanations. If the source text is only in English, provide natural Bengali translations. If the source text is only in Bengali, provide fluent English translations.
2. NUMERAL STANDARDIZATION: All numbers and digits in Bengali text MUST use standard English digits (0, 1, 2, 3, 4, 5, 6, 7, 8, 9). Do NOT output Bengali numerals (০-৯). Example: "1784 সালে", "25 মিটার", "15% লাভ".
3. ANSWER KEY CROSS-REFERENCING: Cross-reference the provided Answer Key section (if available) with each question number to set "correct_option". If no answer key is provided for a question or it is ambiguous, solve it using standard WBPSC curriculum knowledge and set "needs_review": true if confidence is less than 100%.
4. OPTIONS: Each question must have 4 options (A, B, C, D). Strip any leading "A.", "(1)", "[b]" from option values.
5. STRICT JSON OUTPUT: Return ONLY the JSON object with the "questions" array. No Markdown backticks, no introductory or conversational text.
"""


def extract_text_and_answer_keys(
    pdf_bytes: bytes,
    answer_key_page_hint: Optional[str] = None,
) -> Tuple[List[str], Optional[str]]:
    """
    Extracts text from each page of the PDF using pypdf.
    Detects any answer key section (usually on the last 1-3 pages, or hinted by user).
    Returns (page_texts, answer_key_text).
    """
    reader = PdfReader(io.BytesIO(pdf_bytes), strict=False)
    total_pages = len(reader.pages)
    if total_pages == 0:
        raise ValueError("The provided PDF file has 0 pages.")

    page_texts: List[str] = []
    for idx, page in enumerate(reader.pages):
        try:
            txt = page.extract_text() or ""
        except Exception as e:
            logger.warning("Could not extract text from page %d: %s", idx + 1, e)
            txt = ""
        page_texts.append(txt)

    # Detect answer key text
    answer_key_text: Optional[str] = None
    answer_key_page_indices = set()

    # If explicit hint is provided (e.g., "page 15" or "15" or "last")
    if answer_key_page_hint:
        hint_lower = answer_key_page_hint.strip().lower()
        if "last" in hint_lower:
            answer_key_page_indices.add(total_pages - 1)
        else:
            nums = re.findall(r"\d+", hint_lower)
            for n in nums:
                p_idx = int(n) - 1
                if 0 <= p_idx < total_pages:
                    answer_key_page_indices.add(p_idx)

    # Also automatically scan the last 3 pages for answer key markers
    answer_key_pattern = re.compile(
        r"(answer\s*keys?|উত্তরমালা|উত্তরপত্র|answers?\s*:?|answer\s*sheet|final\s*keys?)",
        re.IGNORECASE,
    )
    for p_idx in range(max(0, total_pages - 3), total_pages):
        if answer_key_pattern.search(page_texts[p_idx]):
            answer_key_page_indices.add(p_idx)

    if answer_key_page_indices:
        ak_parts = []
        for p_idx in sorted(answer_key_page_indices):
            ak_parts.append(f"--- Answer Key (Page {p_idx + 1}) ---\n{page_texts[p_idx]}")
        answer_key_text = "\n\n".join(ak_parts)

    # Question pages are all pages except dedicated pure answer key pages (if any)
    question_page_texts: List[str] = []
    for p_idx, text in enumerate(page_texts):
        # If this page was exclusively detected as an answer key page on the last 1-2 pages,
        # and has very little question text, omit it from question chunking so it's not parsed as questions.
        if p_idx in answer_key_page_indices and p_idx >= total_pages - 2:
            continue
        question_page_texts.append(f"--- Page {p_idx + 1} ---\n{text}")

    # Fallback: if everything got excluded, use all pages
    if not question_page_texts:
        question_page_texts = [f"--- Page {i + 1} ---\n{t}" for i, t in enumerate(page_texts)]

    return question_page_texts, answer_key_text


def chunk_question_pages(question_pages: List[str], max_pages_per_chunk: int = 4) -> List[str]:
    """
    Groups question pages into chunks of 3-4 pages to prevent token overflow
    and ensure thorough extraction of all questions with complete bilingual explanations.
    """
    chunks: List[str] = []
    for i in range(0, len(question_pages), max_pages_per_chunk):
        chunk_slice = question_pages[i : i + max_pages_per_chunk]
        chunk_combined = "\n\n".join(chunk_slice)
        if chunk_combined.strip():
            chunks.append(chunk_combined)
    return chunks


async def call_openai_for_chunk(
    chunk_text: str,
    answer_key_text: Optional[str] = None,
    subject_tag: Optional[str] = None,
    explicit_api_key: Optional[str] = None,
    model: Optional[str] = None,
    base_url: Optional[str] = None,
    timeout: float = 90.0,
    active_cfg: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """
    Calls OpenAI-compatible Chat Completions (OpenAI / Gemini / OpenRouter) to extract structured MCQs from a text chunk.
    Dynamically loads configuration from active system settings service.
    """
    cfg = active_cfg or {}
    api_key = (explicit_api_key or cfg.get("api_key") or get_openai_api_key()).strip()
    if not api_key:
        raise ValueError(
            "AI API Key is not configured. Please supply OPENAI_API_KEY in .env or configure in Admin AI Settings."
        )

    target_model = model or cfg.get("model_name") or getattr(settings, "OPENAI_MODEL", "gpt-4o-mini") or "gpt-4o-mini"
    target_base_url = (base_url or cfg.get("base_url") or "https://api.openai.com/v1").rstrip("/")
    url = f"{target_base_url}/chat/completions"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    user_prompt_parts = []
    if subject_tag:
        user_prompt_parts.append(f"Target Subject / Exam Domain: {subject_tag}")
    if answer_key_text:
        user_prompt_parts.append(f"ANSWER KEY REFERENCE:\n{answer_key_text}")

    user_prompt_parts.append(f"EXAM QUESTION PAPER TEXT TO EXTRACT:\n{chunk_text}")
    user_content = "\n\n".join(user_prompt_parts)

    payload = {
        "model": target_model,
        "messages": [
            {"role": "system", "content": SYSTEM_EXTRACTION_PROMPT},
            {"role": "user", "content": user_content},
        ],
        "response_format": {"type": "json_object"},
        "temperature": 0.1,
    }

    async with httpx.AsyncClient(timeout=timeout) as client:
        res = await client.post(url, headers=headers, json=payload)
        if res.status_code != 200:
            logger.error("OpenAI request failed: %s %s", res.status_code, res.text)
            raise RuntimeError(f"OpenAI API error ({res.status_code}): {res.text}")

        resp_data = res.json()
        try:
            raw_content = resp_data["choices"][0]["message"]["content"]
        except (KeyError, IndexError):
            raise RuntimeError(f"Invalid OpenAI response structure: {resp_data}")

        parsed_json = _clean_json_markdown(raw_content)
        if isinstance(parsed_json, dict) and "questions" in parsed_json:
            raw_questions = parsed_json["questions"]
        elif isinstance(parsed_json, list):
            raw_questions = parsed_json
        else:
            logger.warning("Unrecognized JSON structure from OpenAI: %s", parsed_json)
            raw_questions = []

        validated_questions: List[Dict[str, Any]] = []
        for raw_q in raw_questions:
            if not isinstance(raw_q, dict):
                continue

            # Standardize correct_option to A, B, C, or D
            co_raw = str(raw_q.get("correct_option", "A")).strip().upper()
            needs_review = bool(raw_q.get("needs_review", False))

            # Match single letter from string if formatted like "Option A" or "(B)"
            match_letter = re.search(r"\b([A-D])\b", co_raw)
            if match_letter:
                co = match_letter.group(1)
            elif co_raw in ("1", "2", "3", "4"):
                co = {"1": "A", "2": "B", "3": "C", "4": "D"}[co_raw]
            else:
                co = "A"
                needs_review = True

            # Normalize Bengali numerals to English digits across all Bengali text
            stmt_bn = normalize_bengali_numerals(_clean_str_or_none(raw_q.get("statement_bn")))
            opt_a_bn = normalize_bengali_numerals(_clean_str_or_none(raw_q.get("option_a_bn")))
            opt_b_bn = normalize_bengali_numerals(_clean_str_or_none(raw_q.get("option_b_bn")))
            opt_c_bn = normalize_bengali_numerals(_clean_str_or_none(raw_q.get("option_c_bn")))
            opt_d_bn = normalize_bengali_numerals(_clean_str_or_none(raw_q.get("option_d_bn")))
            exp_bn = normalize_bengali_numerals(_clean_str_or_none(raw_q.get("explanation_bn")))

            stmt_en = _clean_str_or_none(raw_q.get("statement_en"))
            opt_a_en = _clean_str_or_none(raw_q.get("option_a_en"))
            opt_b_en = _clean_str_or_none(raw_q.get("option_b_en"))
            opt_c_en = _clean_str_or_none(raw_q.get("option_c_en"))
            opt_d_en = _clean_str_or_none(raw_q.get("option_d_en"))
            exp_en = _clean_str_or_none(raw_q.get("explanation_en"))

            diff = str(raw_q.get("difficulty", "MEDIUM")).strip().upper()
            if diff not in ("EASY", "MEDIUM", "HARD"):
                diff = "MEDIUM"

            # Check if options are missing or incomplete
            if not (opt_a_en or opt_a_bn) or not (opt_b_en or opt_b_bn):
                needs_review = True

            q_obj = {
                "statement_en": stmt_en,
                "statement_bn": stmt_bn,
                "option_a_en": opt_a_en,
                "option_a_bn": opt_a_bn,
                "option_b_en": opt_b_en,
                "option_b_bn": opt_b_bn,
                "option_c_en": opt_c_en,
                "option_c_bn": opt_c_bn,
                "option_d_en": opt_d_en,
                "option_d_bn": opt_d_bn,
                "correct_option": co,
                "explanation_en": exp_en,
                "explanation_bn": exp_bn,
                "difficulty": diff,
                "subject": _clean_str_or_none(raw_q.get("subject")) or subject_tag,
                "needs_review": needs_review,
            }
            validated_questions.append(q_obj)

        return validated_questions


async def parse_pdf_questions(
    file_bytes: bytes,
    filename: str = "exam.pdf",
    subject_tag: Optional[str] = None,
    answer_key_page_hint: Optional[str] = None,
    explicit_api_key: Optional[str] = None,
    model: Optional[str] = None,
    base_url: Optional[str] = None,
    db: Any = None,
) -> List[Dict[str, Any]]:
    """
    Main orchestration service for PDF Question Paper Ingestion.
    1. Extracts text and identifies answer key pages.
    2. Splits long PDFs into chunks to prevent token truncation.
    3. Concurrently processes chunks using configured AI provider (OpenAI / Gemini / OpenRouter).
    4. Normalizes Bengali numerals (০-৯ -> 0-9) and flags questions needing review.
    5. Returns an ordered list of fully-validated questions.
    """
    active_cfg = await get_active_ai_config(db)
    question_pages, answer_key_text = extract_text_and_answer_keys(
        file_bytes, answer_key_page_hint=answer_key_page_hint
    )

    full_text_sample = "".join(question_pages).strip()
    if len(full_text_sample) < 50:
        raise ValueError(
            "Could not extract sufficient text from this PDF. "
            "Please ensure the document contains selectable text and is not an encrypted or low-resolution scan."
        )

    chunks = chunk_question_pages(question_pages, max_pages_per_chunk=4)
    logger.info(
        "PDF '%s' split into %d chunk(s) across %d pages (Answer key found: %s)",
        filename,
        len(chunks),
        len(question_pages),
        bool(answer_key_text),
    )

    all_questions: List[Dict[str, Any]] = []

    # Process chunks sequentially or with bounded concurrency (up to 3 parallel requests)
    semaphore = asyncio.Semaphore(3)

    async def _process_chunk(chunk_idx: int, chunk: str) -> List[Dict[str, Any]]:
        async with semaphore:
            logger.info("Processing PDF chunk %d/%d...", chunk_idx + 1, len(chunks))
            return await call_openai_for_chunk(
                chunk_text=chunk,
                answer_key_text=answer_key_text,
                subject_tag=subject_tag,
                explicit_api_key=explicit_api_key,
                model=model,
                base_url=base_url,
                active_cfg=active_cfg,
            )

    tasks = [_process_chunk(i, c) for i, c in enumerate(chunks)]
    chunk_results = await asyncio.gather(*tasks, return_exceptions=True)

    for i, res in enumerate(chunk_results):
        if isinstance(res, Exception):
            logger.error("Error processing chunk %d: %s", i + 1, res)
            raise RuntimeError(f"Failed to process questions from page chunk {i + 1}: {str(res)}")
        all_questions.extend(res)

    if not all_questions:
        raise ValueError("No multiple-choice questions could be identified from the uploaded PDF.")

    logger.info(
        "Successfully extracted %d total questions (%d flagged for review)",
        len(all_questions),
        sum(1 for q in all_questions if q.get("needs_review")),
    )
    return all_questions
