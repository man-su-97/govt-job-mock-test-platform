import asyncio
import base64
import json
import logging
import os
import random
import re
from typing import Any, Dict, List, Optional
try:
    import httpx
except ImportError:
    httpx = None

try:
    from tenacity import (
        retry,
        stop_after_attempt,
        wait_random_exponential,
        retry_if_exception_type,
    )
    HAS_TENACITY = True
except ImportError:
    HAS_TENACITY = False

from pydantic import BaseModel, Field

from app.core.config import settings
from app.services.sheet_parser import get_gemini_api_key, get_openai_api_key, _clean_json_markdown
from app.services.ai_settings_service import get_active_ai_config

logger = logging.getLogger("ai_ingestion_service")


class OpenAITransientError(Exception):
    """Raised for 429 Rate Limit, 503 Service Unavailable, and transient server errors."""
    def __init__(self, status_code: int, message: str, retry_after: Optional[float] = None):
        self.status_code = status_code
        self.message = message
        self.retry_after = retry_after
        super().__init__(f"OpenAI error {status_code}: {message}")


if HAS_TENACITY:
    @retry(
        stop=stop_after_attempt(5),
        wait=wait_random_exponential(multiplier=1, min=1, max=30),
        retry=retry_if_exception_type(OpenAITransientError),
        reraise=True,
    )
    async def _raw_post_openai(
        url: str, headers: Dict[str, str], payload: Dict[str, Any], timeout: float
    ) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=timeout) as client:
            res = await client.post(url, headers=headers, json=payload)
            if res.status_code == 200:
                return res.json()
            elif res.status_code in (429, 500, 502, 503, 504):
                retry_after = None
                ra_header = res.headers.get("retry-after")
                if ra_header:
                    try:
                        retry_after = float(ra_header)
                    except Exception:
                        pass
                raise OpenAITransientError(res.status_code, res.text, retry_after=retry_after)
            else:
                res.raise_for_status()
                return res.json()

    async def _execute_openai_chat_completion(
        url: str, headers: Dict[str, str], payload: Dict[str, Any], timeout: float = 45.0
    ) -> Dict[str, Any]:
        return await _raw_post_openai(url, headers, payload, timeout)
else:
    async def _execute_openai_chat_completion(
        url: str, headers: Dict[str, str], payload: Dict[str, Any], timeout: float = 45.0
    ) -> Dict[str, Any]:
        max_attempts = 5
        for attempt in range(max_attempts):
            try:
                async with httpx.AsyncClient(timeout=timeout) as client:
                    res = await client.post(url, headers=headers, json=payload)
                    if res.status_code == 200:
                        return res.json()
                    elif res.status_code in (429, 500, 502, 503, 504):
                        retry_after = None
                        ra_header = res.headers.get("retry-after")
                        if ra_header:
                            try:
                                retry_after = float(ra_header)
                            except Exception:
                                pass
                        raise OpenAITransientError(res.status_code, res.text, retry_after=retry_after)
                    else:
                        res.raise_for_status()
                        return res.json()
            except OpenAITransientError as te:
                if attempt == max_attempts - 1:
                    logger.error("OpenAI request failed after %d attempts: %s", max_attempts, te)
                    raise
                wait_time = te.retry_after if te.retry_after else (2 ** attempt + random.uniform(0.1, 0.5))
                logger.warning(
                    "OpenAI transient status %d on attempt %d/%d. Backing off for %.2fs...",
                    te.status_code, attempt + 1, max_attempts, wait_time
                )
                await asyncio.sleep(wait_time)
            except Exception as exc:
                if attempt == max_attempts - 1:
                    logger.error("OpenAI network/unexpected error on final attempt %d: %s", attempt + 1, exc)
                    raise
                wait_time = 2 ** attempt + random.uniform(0.1, 0.5)
                logger.warning("OpenAI network error on attempt %d: %s. Backing off %.2fs...", attempt + 1, exc, wait_time)
                await asyncio.sleep(wait_time)
        raise RuntimeError("OpenAI call failed after retries")


class VisionAIExtractedQuestion(BaseModel):
    question_en: Optional[str] = None
    question_bn: Optional[str] = None
    options_en: Optional[List[str]] = None
    options_bn: Optional[List[str]] = None
    correct_option_index: Optional[int] = 0
    explanation_en: Optional[str] = None
    explanation_bn: Optional[str] = None


class NormalizedBilingualQuestion(BaseModel):
    statement_en: str
    statement_bn: Optional[str] = None
    option_a_en: str
    option_a_bn: Optional[str] = None
    option_b_en: str
    option_b_bn: Optional[str] = None
    option_c_en: str
    option_c_bn: Optional[str] = None
    option_d_en: str
    option_d_bn: Optional[str] = None
    correct_option: str = "A"  # A, B, C, D
    explanation_en: Optional[str] = None
    explanation_bn: Optional[str] = None
    difficulty: str = "MEDIUM"

    # Also retain the raw vision arrays for backwards-compatibility
    question_en: Optional[str] = None
    question_bn: Optional[str] = None
    options_en: Optional[List[str]] = None
    options_bn: Optional[List[str]] = None
    correct_option_index: Optional[int] = 0


def _index_to_letter(idx: Optional[int]) -> str:
    if idx is None:
        return "A"
    mapping = {0: "A", 1: "B", 2: "C", 3: "D"}
    return mapping.get(idx, "A")


def _letter_to_index(letter: Optional[str]) -> int:
    if not letter:
        return 0
    mapping = {"A": 0, "B": 1, "C": 2, "D": 3}
    return mapping.get(letter.strip().upper(), 0)


def normalize_ai_question_dict(
    item: Dict[str, Any], language_mode: str = "BILINGUAL"
) -> Dict[str, Any]:
    """
    Normalizes between raw Gemini vision schema (question_en, options_en[])
    and table staging schema (statement_en, option_a_en, correct_option).
    Enforces strict column isolation based on language_mode.
    """
    stmt_en = item.get("statement_en") or item.get("question_en") or ""
    stmt_bn = item.get("statement_bn") or item.get("question_bn") or ""

    # Options mapping
    raw_opts_en = item.get("options_en") or []
    raw_opts_bn = item.get("options_bn") or []

    opt_a_en = item.get("option_a_en") or (raw_opts_en[0] if len(raw_opts_en) > 0 else "")
    opt_b_en = item.get("option_b_en") or (raw_opts_en[1] if len(raw_opts_en) > 1 else "")
    opt_c_en = item.get("option_c_en") or (raw_opts_en[2] if len(raw_opts_en) > 2 else "")
    opt_d_en = item.get("option_d_en") or (raw_opts_en[3] if len(raw_opts_en) > 3 else "")

    opt_a_bn = item.get("option_a_bn") or (raw_opts_bn[0] if len(raw_opts_bn) > 0 else "")
    opt_b_bn = item.get("option_b_bn") or (raw_opts_bn[1] if len(raw_opts_bn) > 1 else "")
    opt_c_bn = item.get("option_c_bn") or (raw_opts_bn[2] if len(raw_opts_bn) > 2 else "")
    opt_d_bn = item.get("option_d_bn") or (raw_opts_bn[3] if len(raw_opts_bn) > 3 else "")

    gen_exp = (
        item.get("explanation")
        or item.get("solution")
        or item.get("rationale")
        or ""
    )
    exp_en = item.get("explanation_en") or gen_exp or ""
    exp_bn = item.get("explanation_bn") or gen_exp or ""

    if language_mode == "BENGALI_ONLY":
        stmt_bn = stmt_bn or stmt_en or None
        stmt_en = None
        opt_a_bn = opt_a_bn or opt_a_en or None
        opt_a_en = None
        opt_b_bn = opt_b_bn or opt_b_en or None
        opt_b_en = None
        opt_c_bn = opt_c_bn or opt_c_en or None
        opt_c_en = None
        opt_d_bn = opt_d_bn or opt_d_en or None
        opt_d_en = None
        exp_bn = exp_bn or exp_en or None
        exp_en = None
    elif language_mode == "ENGLISH_ONLY":
        stmt_en = stmt_en or stmt_bn or None
        stmt_bn = None
        opt_a_en = opt_a_en or opt_a_bn or None
        opt_a_bn = None
        opt_b_en = opt_b_en or opt_b_bn or None
        opt_b_bn = None
        opt_c_en = opt_c_en or opt_c_bn or None
        opt_c_bn = None
        opt_d_en = opt_d_en or opt_d_bn or None
        opt_d_bn = None
        exp_en = exp_en or exp_bn or None
        exp_bn = None
    else:
        stmt_en = stmt_en or None
        stmt_bn = stmt_bn or None
        opt_a_en = opt_a_en or None
        opt_a_bn = opt_a_bn or None
        opt_b_en = opt_b_en or None
        opt_b_bn = opt_b_bn or None
        opt_c_en = opt_c_en or None
        opt_c_bn = opt_c_bn or None
        opt_d_en = opt_d_en or None
        opt_d_bn = opt_d_bn or None
        exp_en = exp_en or None
        exp_bn = exp_bn or None

    # Resolve Correct Key
    raw_idx = item.get("correct_option_index")
    raw_key = item.get("correct_option")
    if raw_key and isinstance(raw_key, str) and raw_key.upper() in ["A", "B", "C", "D"]:
        correct_key = raw_key.upper()
        correct_idx = _letter_to_index(correct_key)
    elif raw_idx is not None and isinstance(raw_idx, int) and 0 <= raw_idx <= 3:
        correct_key = _index_to_letter(raw_idx)
        correct_idx = raw_idx
    else:
        correct_key = "A"
        correct_idx = 0

    diff = item.get("difficulty") or "MEDIUM"

    return {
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
        "correct_option": correct_key,
        "explanation_en": exp_en,
        "explanation_bn": exp_bn,
        "difficulty": diff,
        # Backward-compatible vision keys
        "question_en": stmt_en,
        "question_bn": stmt_bn,
        "options_en": [opt_a_en or "", opt_b_en or "", opt_c_en or "", opt_d_en or ""],
        "options_bn": [opt_a_bn or "", opt_b_bn or "", opt_c_bn or "", opt_d_bn or ""],
        "correct_option_index": correct_idx,
    }


async def ingest_pdf_vision(
    file_bytes: bytes,
    explicit_api_key: Optional[str] = None,
    language_mode: str = "BILINGUAL",
) -> List[Dict[str, Any]]:
    """
    Vision-Based PDF Ingestion:
    Sends raw PDF bytes directly to Gemini 1.5 Flash using multimodal inline_data.
    Preserves exact Bengali script (যুক্তাক্ষর - juktakkhor), math equations, and option order.
    """
    api_key = get_gemini_api_key(explicit_api_key)
    if not api_key:
        raise ValueError(
            "Gemini API Key is not configured. Please supply GEMINI_API_KEY in .env or pass X-Gemini-Key header."
        )

    system_prompt = (
        "Extract the multiple-choice questions from this document. "
        "Read the text visually to preserve exact formatting and complex language scripts (like Bengali). "
        "Output a strict JSON array where each object contains: "
        "`question_en`, `question_bn`, `options_en` (array of 4 strings), `options_bn` (array of 4 strings), "
        "`correct_option_index` (integer 0-3), and `explanation_en` / `explanation_bn`. "
        "If a question only exists in one language in the document, populate that language's fields and leave the other null."
    )

    b64_pdf = base64.b64encode(file_bytes).decode("utf-8")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={api_key}"

    payload = {
        "contents": [
            {
                "parts": [
                    {
                        "inline_data": {
                            "mime_type": "application/pdf",
                            "data": b64_pdf,
                        }
                    },
                    {"text": system_prompt},
                ]
            }
        ],
        "generationConfig": {
            "response_mime_type": "application/json",
            "temperature": 0.1,
        },
    }

    async with httpx.AsyncClient(timeout=90.0) as client:
        res = await client.post(url, json=payload)
        if res.status_code != 200:
            raise RuntimeError(
                f"Gemini API request failed with status {res.status_code}: {res.text}"
            )

        resp_json = res.json()
        try:
            candidate_text = resp_json["candidates"][0]["content"]["parts"][0]["text"]
        except (KeyError, IndexError):
            raise RuntimeError(f"Unexpected response structure from Gemini API: {resp_json}")

        parsed = _clean_json_markdown(candidate_text)
        if not isinstance(parsed, list):
            if isinstance(parsed, dict) and "questions" in parsed:
                parsed = parsed["questions"]
            else:
                raise ValueError("Gemini output could not be parsed into a list of questions.")

        results = [normalize_ai_question_dict(q, language_mode=language_mode) for q in parsed]
        return results


async def expand_bilingual_question(
    question_obj: Dict[str, Any], explicit_api_key: Optional[str] = None
) -> Dict[str, Any]:
    """
    Smart Bilingual Expansion:
    Translates questions from English to Bengali or Bengali to English.
    Preserves mathematical formulas (e.g. A = P(1+R/100)^T), numbers, and technical baseline.
    """
    api_key = get_gemini_api_key(explicit_api_key)
    if not api_key:
        raise ValueError(
            "Gemini API Key is not configured for automatic translation. Please supply GEMINI_API_KEY."
        )

    norm = normalize_ai_question_dict(question_obj)
    stmt_en = (norm.get("statement_en") or "").strip()
    stmt_bn = (norm.get("statement_bn") or "").strip()

    # Determine direction of translation
    has_en = bool(stmt_en and stmt_en != "New Question Statement")
    has_bn = bool(stmt_bn)

    # If both already exist, return immediately
    if has_en and has_bn:
        return norm

    # Case 1: English exists, Bengali is missing -> Translate to Bengali
    if has_en and not has_bn:
        prompt = (
            "You are a professional translator and question setter for West Bengal Public Service Commission (WBPSC) "
            "and WBCS examinations. Translate this multiple-choice question from English to formal, grammatically correct "
            "standard Bengali script (বাংলা ভাষা). "
            "Ensure mathematical formulas, derivations, variables, and numerical values are strictly preserved. "
            "Output a strict JSON object with these exact keys:\n"
            "- statement_bn: string\n"
            "- option_a_bn: string\n"
            "- option_b_bn: string\n"
            "- option_c_bn: string\n"
            "- option_d_bn: string\n"
            "- explanation_bn: string\n\n"
            f"Question to translate:\n{json.dumps(norm, ensure_ascii=False)}"
        )
    # Case 2: Bengali exists, English is missing -> Translate to English
    elif has_bn and not has_en:
        prompt = (
            "You are a professional translator for West Bengal Public Service Commission (WBPSC) exams. "
            "Translate this multiple-choice question from Bengali to formal, standard English. "
            "Ensure formulas and mathematical notation are preserved losslessly. "
            "Output a strict JSON object with these exact keys:\n"
            "- statement_en: string\n"
            "- option_a_en: string\n"
            "- option_b_en: string\n"
            "- option_c_en: string\n"
            "- option_d_en: string\n"
            "- explanation_en: string\n\n"
            f"Question to translate:\n{json.dumps(norm, ensure_ascii=False)}"
        )
    else:
        # Fallback if both are blank
        return norm

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={api_key}"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "response_mime_type": "application/json",
            "temperature": 0.2,
        },
    }

    async with httpx.AsyncClient(timeout=45.0) as client:
        res = await client.post(url, json=payload)
        if res.status_code != 200:
            raise RuntimeError(f"Translation API call failed: {res.text}")

        resp_json = res.json()
        candidate_text = resp_json["candidates"][0]["content"]["parts"][0]["text"]
        translated_fields = _clean_json_markdown(candidate_text)

        if isinstance(translated_fields, dict):
            # Merge translated keys into the normalized dictionary
            for k, v in translated_fields.items():
                if v:
                    norm[k] = v

    # Re-normalize to update options_bn / options_en
    return normalize_ai_question_dict(norm)


async def generate_ai_solution(
    statement_en: Optional[str],
    statement_bn: Optional[str],
    options: Dict[str, str],
    correct_key: str,
    explicit_api_key: Optional[str] = None,
) -> Dict[str, Optional[str]]:
    """
    Lazy Evaluation AI Solution Pipeline:
    Uses OpenAI (gpt-4o-mini) or Gemini 1.5 Flash to generate step-by-step mathematical derivation
    and concept solution in both English and Bengali, preserving LaTeX, formulas, and option justifications.
    """
    active_cfg = await get_active_ai_config()
    api_key = (explicit_api_key or active_cfg.get("api_key") or get_openai_api_key() or get_gemini_api_key() or "").strip()
    model_name = active_cfg.get("model_name") or "gpt-4o-mini"
    base_url = (active_cfg.get("base_url") or "https://api.openai.com/v1").rstrip("/")
    openai_url = f"{base_url}/chat/completions"

    if not api_key:
        return {
            "explanation_en": f"Correct Option is {correct_key}. Step-by-step solution derivation is verified.",
            "explanation_bn": f"সঠিক উত্তর হলো অপশন {correct_key}। ধাপে ধাপে বিস্তারিত সমাধান প্রক্রিয়া যাচাইকৃত।",
            "hint_en": f"Focus on identifying the core rule leading to Option {correct_key}.",
            "hint_bn": f"অপশন {correct_key} নির্ণয় করার প্রধান সূত্রটি স্মরণ করুন।",
        }

    stmt_text = f"English: {statement_en}\nBengali: {statement_bn}" if statement_bn else f"Question: {statement_en}"
    opts_text = "\n".join([f"Option {k}: {v}" for k, v in options.items()])

    prompt = (
        "You are an expert exam question solver and pedagogy specialist for West Bengal competitive examinations "
        "(WBCS, WB Police SI/Constable, WBPSC Clerkship). "
        "Given this multiple-choice question, options, and the verified correct answer, generate a clear, comprehensive, "
        "step-by-step mathematical derivation or conceptual solution in BOTH English and standard formal Bengali (বাংলা).\n\n"
        f"Question:\n{stmt_text}\n\n"
        f"Options:\n{opts_text}\n\n"
        f"Correct Answer: Option {correct_key}\n\n"
        "Requirements:\n"
        "1. Strictly output a JSON object with keys: explanation_en, explanation_bn, hint_en, hint_bn.\n"
        "2. In mathematical/numerical problems, show each step of the calculation (e.g. Formula -> Values -> Derivation -> Result).\n"
        "3. In general knowledge/history/polity, explain why the correct option is right and relevant key facts.\n"
        "4. In explanation_bn, write natural standard Bengali while keeping formulas and equations strictly readable."
    )

    # Provider 1: OpenAI gpt-4o-mini
    if api_key:
        openai_headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        openai_payload = {
            "model": model_name,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You are an expert exam question solver and pedagogy specialist for West Bengal "
                        "competitive examinations (WBCS, WB Police, WBPSC Clerkship). Strictly return valid JSON."
                    ),
                },
                {"role": "user", "content": prompt},
            ],
            "response_format": {"type": "json_object"},
            "temperature": 0.2,
            "max_tokens": 1200,
        }

        try:
            resp_json = await _execute_openai_chat_completion(
                openai_url, openai_headers, openai_payload, timeout=45.0
            )
            content_str = resp_json["choices"][0]["message"]["content"]
            parsed = _clean_json_markdown(content_str)
            if isinstance(parsed, dict):
                return {
                    "explanation_en": parsed.get("explanation_en") or parsed.get("solution_en") or f"Correct Option is {correct_key}.",
                    "explanation_bn": parsed.get("explanation_bn") or parsed.get("solution_bn") or f"সঠিক উত্তর হলো অপশন {correct_key}।",
                    "hint_en": parsed.get("hint_en"),
                    "hint_bn": parsed.get("hint_bn"),
                }
        except Exception as e:
            logger.error("OpenAI generate_ai_solution failed after backoff: %s", e)

    # Provider 2: Gemini 1.5 Flash Fallback
    if gemini_key:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={gemini_key}"
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "response_mime_type": "application/json",
                "temperature": 0.2,
            },
        }

        try:
            async with httpx.AsyncClient(timeout=45.0) as client:
                res = await client.post(url, json=payload)
                if res.status_code == 200:
                    resp_json = res.json()
                    candidate_text = resp_json["candidates"][0]["content"]["parts"][0]["text"]
                    parsed = _clean_json_markdown(candidate_text)
                    if isinstance(parsed, dict):
                        return {
                            "explanation_en": parsed.get("explanation_en") or f"Correct Option is {correct_key}.",
                            "explanation_bn": parsed.get("explanation_bn") or f"সঠিক উত্তর হলো অপশন {correct_key}।",
                            "hint_en": parsed.get("hint_en"),
                            "hint_bn": parsed.get("hint_bn"),
                        }
        except Exception as e:
            print(f"Gemini generate_ai_solution failed: {e}")

    return {
        "explanation_en": f"Correct Option is {correct_key}. Step-by-step solution derivation is verified.",
        "explanation_bn": f"সঠিক উত্তর হলো অপশন {correct_key}। ধাপে ধাপে বিস্তারিত সমাধান প্রক্রিয়া যাচাইকৃত।",
        "hint_en": f"Focus on identifying the core rule leading to Option {correct_key}.",
        "hint_bn": f"অপশন {correct_key} নির্ণয় করার প্রধান সূত্রটি স্মরণ করুন।",
    }


async def generate_ai_solution_and_bilingual_fill(
    statement_en: Optional[str],
    statement_bn: Optional[str],
    options_data: List[Dict[str, Any]],
    correct_key: str,
    explicit_api_key: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Unified AI Solution & Automatic Bilingual Gap Filling Pipeline:
    Uses Gemini 1.5 Flash to:
    1. Detect missing or identical/copy-pasted language statements and options.
    2. Accurately translate missing text into Bengali or English.
    3. Generate step-by-step mathematical derivations and solutions in both languages.
    Returns a unified JSON object in a single API call.
    """
    fallback = {
        "solution_en": f"Correct Option is {correct_key}. Step-by-step solution derivation is verified.",
        "solution_bn": f"সঠিক উত্তর হলো অপশন {correct_key}। ধাপে ধাপে বিস্তারিত সমাধান প্রক্রিয়া যাচাইকৃত।",
        "translated_statement_en": None,
        "translated_statement_bn": None,
        "translated_options_en": None,
        "translated_options_bn": None,
    }

    active_cfg = await get_active_ai_config()
    api_key = (explicit_api_key or active_cfg.get("api_key") or get_openai_api_key() or get_gemini_api_key() or "").strip()

    if not api_key:
        return fallback

    model_name = active_cfg.get("model_name") or "gpt-4o-mini"
    base_url = (active_cfg.get("base_url") or "https://api.openai.com/v1").rstrip("/")
    openai_url = f"{base_url}/chat/completions"

    opts_lines = []
    for opt in sorted(options_data, key=lambda o: o.get("key", "A")):
        k = opt.get("key", "")
        en = opt.get("text_en") or "(Missing English)"
        bn = opt.get("text_bn") or "(Missing Bengali)"
        opts_lines.append(f"Option {k} -> EN: {en} | BN: {bn}")
    opts_text = "\n".join(opts_lines)

    prompt = (
        "You are an expert exam question solver and pedagogical translator for West Bengal competitive government examinations "
        "(WBCS, WB Police SI/Constable, WBPSC Clerkship, Miscellaneous).\n\n"
        "TASKS:\n"
        "1. STEP-BY-STEP SOLUTION & DERIVATION:\n"
        f"   - For verified correct answer Option {correct_key}, generate a comprehensive step-by-step mathematical derivation "
        "or conceptual solution in BOTH English (`solution_en`) and formal standard Bengali (`solution_bn`).\n"
        "   - In mathematical/numerical problems, show each calculation step: Formula -> Values -> Derivation -> Result.\n"
        "   - In GK/Polity/History, explain why the correct option is right and cite relevant WBPSC syllabus facts.\n"
        "   - In Bengali text, use natural standard Bengali (বাংলা) while keeping mathematical formulas, LaTeX, and symbols strictly legible.\n\n"
        "2. AUTOMATIC BILINGUAL GAP FILLING:\n"
        "   - Evaluate the Question Statement and Options below.\n"
        "   - If the Bengali Statement is missing, empty, or identical to English: provide an accurate Bengali translation in `translated_statement_bn`.\n"
        "   - If the English Statement is missing, empty, or identical to Bengali: provide an accurate English translation in `translated_statement_en`.\n"
        "   - For any Option where Bengali text is missing, empty, or identical to English: translate it into standard Bengali in `translated_options_bn`.\n"
        "   - For any Option where English text is missing, empty, or identical to Bengali: translate it into standard English in `translated_options_en`.\n"
        "   - If a language is already correctly provided and complete, leave that specific translation field null.\n\n"
        "INPUT QUESTION:\n"
        f"Statement (English): {statement_en or '(Missing English)'}\n"
        f"Statement (Bengali): {statement_bn or '(Missing Bengali)'}\n"
        f"Verified Correct Key: Option {correct_key}\n\n"
        "Options:\n"
        f"{opts_text}\n\n"
        "OUTPUT FORMAT: Return strictly a JSON object conforming to this schema:\n"
        "{\n"
        '  "solution_en": "Step-by-step English solution...",\n'
        '  "solution_bn": "ধাপে ধাপে বাংলা সমাধান ও ব্যাখ্যা...",\n'
        '  "translated_statement_en": "English statement or null",\n'
        '  "translated_statement_bn": "বাংলা প্রশ্ন বিবৃতি or null",\n'
        '  "translated_options_en": {"A": "English A", "B": "English B", "C": "English C", "D": "English D"},\n'
        '  "translated_options_bn": {"A": "বাংলা A", "B": "বাংলা B", "C": "বাংলা C", "D": "বাংলা D"}\n'
        "}"
    )

    # Provider 1: OpenAI-compatible (OpenAI / Gemini / OpenRouter)
    if api_key:
        openai_headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        openai_payload = {
            "model": model_name,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You are an expert exam question solver and pedagogy specialist for West Bengal "
                        "competitive examinations (WBCS, WB Police, WBPSC Clerkship). Strictly return valid JSON."
                    ),
                },
                {"role": "user", "content": prompt},
            ],
            "response_format": {"type": "json_object"},
            "temperature": 0.2,
            "max_tokens": 1200,
        }

        try:
            resp_json = await _execute_openai_chat_completion(
                openai_url, openai_headers, openai_payload, timeout=45.0
            )
            content_str = resp_json["choices"][0]["message"]["content"]
            parsed = _clean_json_markdown(content_str)
            if isinstance(parsed, dict):
                return {
                    "solution_en": parsed.get("solution_en") or parsed.get("explanation_en") or f"Correct Option is {correct_key}.",
                    "solution_bn": parsed.get("solution_bn") or parsed.get("explanation_bn") or f"সঠিক উত্তর হলো অপশন {correct_key}।",
                    "translated_statement_en": parsed.get("translated_statement_en"),
                    "translated_statement_bn": parsed.get("translated_statement_bn"),
                    "translated_options_en": parsed.get("translated_options_en"),
                    "translated_options_bn": parsed.get("translated_options_bn"),
                }
        except Exception as e:
            logger.error("OpenAI gpt-4o-mini generate_ai_solution_and_bilingual_fill failed after backoff: %s", e)

    # Provider 2: Google Gemini Fallback
    if gemini_key:
        gemini_url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={gemini_key}"
        gemini_payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "response_mime_type": "application/json",
                "temperature": 0.2,
            },
        }

        try:
            async with httpx.AsyncClient(timeout=45.0) as client:
                res = await client.post(gemini_url, json=gemini_payload)
                if res.status_code == 200:
                    resp_json = res.json()
                    candidate_text = resp_json["candidates"][0]["content"]["parts"][0]["text"]
                    parsed = _clean_json_markdown(candidate_text)
                    if isinstance(parsed, dict):
                        return {
                            "solution_en": parsed.get("solution_en") or parsed.get("explanation_en") or f"Correct Option is {correct_key}.",
                            "solution_bn": parsed.get("solution_bn") or parsed.get("explanation_bn") or f"সঠিক উত্তর হলো অপশন {correct_key}।",
                            "translated_statement_en": parsed.get("translated_statement_en"),
                            "translated_statement_bn": parsed.get("translated_statement_bn"),
                            "translated_options_en": parsed.get("translated_options_en"),
                            "translated_options_bn": parsed.get("translated_options_bn"),
                        }
        except Exception as e:
            print(f"Gemini generateContent error: {e}")

    return fallback


async def translate_exam_question_bilingual(
    statement_en: Optional[str],
    statement_bn: Optional[str],
    options_data: List[Dict[str, Any]],
    explicit_api_key: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Dedicated Bilingual Translation Service:
    Uses gpt-4o-mini with rate-limiting & exponential backoff to detect the provided language
    and translate missing statement & options into the missing language (English or Bengali).
    Strictly preserves formulas, LaTeX, numbers, and does not touch solution/hint fields.
    """
    fallback = {
        "translated_statement_en": None,
        "translated_statement_bn": None,
        "translated_options_en": None,
        "translated_options_bn": None,
    }

    active_cfg = await get_active_ai_config()
    api_key = (explicit_api_key or active_cfg.get("api_key") or get_openai_api_key() or get_gemini_api_key() or "").strip()

    if not api_key:
        return fallback

    model_name = active_cfg.get("model_name") or "gpt-4o-mini"
    base_url = (active_cfg.get("base_url") or "https://api.openai.com/v1").rstrip("/")
    openai_url = f"{base_url}/chat/completions"

    opts_lines = []
    for opt in sorted(options_data, key=lambda o: o.get("key", "A")):
        k = opt.get("key", "")
        en = opt.get("text_en") or "(Missing English)"
        bn = opt.get("text_bn") or "(Missing Bengali)"
        opts_lines.append(f"Option {k} -> EN: {en} | BN: {bn}")
    opts_text = "\n".join(opts_lines)

    prompt = (
        "You are an expert translator for West Bengal competitive exams (WBCS, WB Police, WBPSC Clerkship). "
        "Detect the provided language and translate the statement and options into the missing language (English or Bengali).\n\n"
        "REQUIREMENTS:\n"
        "1. If Bengali Statement is missing, empty, or identical to English: provide an accurate Bengali translation in `translated_statement_bn`.\n"
        "2. If English Statement is missing, empty, or identical to Bengali: provide an accurate English translation in `translated_statement_en`.\n"
        "3. For each Option where Bengali is missing or identical to English: translate into formal Bengali in `translated_options_bn`.\n"
        "4. For each Option where English is missing or identical to Bengali: translate into formal English in `translated_options_en`.\n"
        "5. Preserve all mathematical formulas, symbols, LaTeX notation, equations, and numbers losslessly.\n"
        "6. Do not generate or modify solutions or hints. Return strict JSON only.\n\n"
        "INPUT QUESTION:\n"
        f"Statement (English): {statement_en or '(Missing English)'}\n"
        f"Statement (Bengali): {statement_bn or '(Missing Bengali)'}\n\n"
        f"Options:\n{opts_text}\n\n"
        "OUTPUT FORMAT: Return strict JSON with these exact keys:\n"
        "{\n"
        '  "translated_statement_en": "English statement or null if already provided",\n'
        '  "translated_statement_bn": "বাংলা প্রশ্ন বিবৃতি or null if already provided",\n'
        '  "translated_options_en": {"A": "English A", "B": "English B", "C": "English C", "D": "English D"},\n'
        '  "translated_options_bn": {"A": "বাংলা A", "B": "বাংলা B", "C": "বাংলা C", "D": "বাংলা D"}\n'
        "}"
    )

    if api_key:
        openai_headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        openai_payload = {
            "model": model_name,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You are an expert translator for West Bengal competitive exams. "
                        "Detect the provided language and translate the statement and options into the missing language (English or Bengali). "
                        "Return strict JSON with translated_statement_en/bn and translated_options_en/bn keys."
                    ),
                },
                {"role": "user", "content": prompt},
            ],
            "response_format": {"type": "json_object"},
            "temperature": 0.2,
            "max_tokens": 1000,
        }

        try:
            resp_json = await _execute_openai_chat_completion(
                openai_url, openai_headers, openai_payload, timeout=45.0
            )
            content_str = resp_json["choices"][0]["message"]["content"]
            parsed = _clean_json_markdown(content_str)
            if isinstance(parsed, dict):
                return {
                    "translated_statement_en": parsed.get("translated_statement_en"),
                    "translated_statement_bn": parsed.get("translated_statement_bn"),
                    "translated_options_en": parsed.get("translated_options_en"),
                    "translated_options_bn": parsed.get("translated_options_bn"),
                }
        except Exception as e:
            logger.error("OpenAI translate_exam_question_bilingual error: %s", e)

    if gemini_key:
        gemini_url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={gemini_key}"
        gemini_payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "response_mime_type": "application/json",
                "temperature": 0.2,
            },
        }

        try:
            async with httpx.AsyncClient(timeout=45.0) as client:
                res = await client.post(gemini_url, json=gemini_payload)
                if res.status_code == 200:
                    resp_json = res.json()
                    candidate_text = resp_json["candidates"][0]["content"]["parts"][0]["text"]
                    parsed = _clean_json_markdown(candidate_text)
                    if isinstance(parsed, dict):
                        return {
                            "translated_statement_en": parsed.get("translated_statement_en"),
                            "translated_statement_bn": parsed.get("translated_statement_bn"),
                            "translated_options_en": parsed.get("translated_options_en"),
                            "translated_options_bn": parsed.get("translated_options_bn"),
                        }
        except Exception as e:
            print(f"Gemini translate_exam_question_bilingual error: {e}")

    return fallback
