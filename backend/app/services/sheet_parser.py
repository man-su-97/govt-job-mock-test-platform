import base64
import csv
import io
import json
import os
import re
from typing import Any, Dict, List, Optional
import httpx
import openpyxl
from pypdf import PdfReader

from app.core.config import settings


def get_gemini_api_key(explicit_key: Optional[str] = None) -> str:
    """Resolves Gemini API key from parameter, environment, or .env file."""
    if explicit_key and explicit_key.strip():
        return explicit_key.strip()

    key = os.getenv("GEMINI_API_KEY") or getattr(settings, "GEMINI_API_KEY", "")
    if key and key.strip():
        return key.strip()

    # Direct fallback search in .env files
    for path in [".env", "../.env", "/app/.env"]:
        if os.path.exists(path):
            try:
                with open(path, "r", encoding="utf-8") as f:
                    for line in f:
                        line_s = line.strip()
                        if line_s.startswith("GEMINI_API_KEY="):
                            val = line_s.split("=", 1)[1].strip().strip("\"'")
                            if val:
                                return val
            except Exception:
                pass
    return ""


def get_openai_api_key(explicit_key: Optional[str] = None) -> str:
    """Resolves OpenAI API key from parameter, environment, or .env file."""
    if explicit_key and explicit_key.strip():
        # Check if the explicit key starts with sk- or was passed
        if explicit_key.startswith("sk-") or "openai" in explicit_key.lower():
            return explicit_key.strip()

    key = os.getenv("OPENAI_API_KEY") or getattr(settings, "OPENAI_API_KEY", "")
    if key and key.strip():
        return key.strip()

    # Direct fallback search in .env files
    for path in [".env", "../.env", "/app/.env"]:
        if os.path.exists(path):
            try:
                with open(path, "r", encoding="utf-8") as f:
                    for line in f:
                        line_s = line.strip()
                        if line_s.startswith("OPENAI_API_KEY="):
                            val = line_s.split("=", 1)[1].strip().strip("\"'")
                            if val:
                                return val
            except Exception:
                pass
    return ""


def generate_csv_template() -> str:
    """Returns standard industry-format CSV template for government exam questions."""
    output = io.StringIO()
    writer = csv.writer(output)
    headers = [
        "Statement_English",
        "Statement_Bengali",
        "Option_A_English",
        "Option_A_Bengali",
        "Option_B_English",
        "Option_B_Bengali",
        "Option_C_English",
        "Option_C_Bengali",
        "Option_D_English",
        "Option_D_Bengali",
        "Correct_Option",
        "Explanation_English",
        "Explanation_Bengali",
        "Difficulty",
    ]
    writer.writerow(headers)
    writer.writerow([
        "Who founded the Asiatic Society of Bengal in 1784?",
        "১৭৮৪ সালে কে এশিয়াটিক সোসাইটি অফ বেঙ্গল প্রতিষ্ঠা করেন?",
        "Sir William Jones",
        "স্যার উইলিয়াম জোন্স",
        "Warren Hastings",
        "ওয়ারেন হেস্টিংস",
        "Lord Cornwallis",
        "লর্ড কর্নওয়ালিস",
        "Max Muller",
        "ম্যাক্স মুলার",
        "A",
        "Sir William Jones founded the Asiatic Society in Calcutta in 1784 to promote oriental studies.",
        "প্রাচ্যবিদ্যা গবেষণার প্রসারে ১৭৮৪ সালে কলকাতায় স্যার উইলিয়াম জোন্স এশিয়াটিক সোসাইটি প্রতিষ্ঠা করেন।",
        "MEDIUM",
    ])
    writer.writerow([
        "Which Article of the Indian Constitution deals with the abolition of Untouchability?",
        "ভারতীয় সংবিধানের কোন ধারায় অস্পৃশ্যতা দূরীকরণের কথা বলা হয়েছে?",
        "Article 14",
        "ধারা ১৪",
        "Article 17",
        "ধারা ১৭",
        "Article 19",
        "ধারা ১৯",
        "Article 21",
        "ধারা ২১",
        "B",
        "Article 17 of the Indian Constitution abolishes untouchability and forbids its practice in any form.",
        "ভারতীয় সংবিধানের ১৭ নম্বর ধারা অনুযায়ী অস্পৃশ্যতা নিষিদ্ধ ও দণ্ডনীয় অপরাধ।",
        "EASY",
    ])
    return output.getvalue()


def _clean_str(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, float):
        import math
        if math.isnan(val):
            return ""
        if val.is_integer():
            return str(int(val))
    s = str(val).strip()
    if s.lower() in ("nan", "none", "null"):
        return ""
    return s


def _normalize_cell_val(val: Any) -> Optional[str]:
    if val is None:
        return None
    if isinstance(val, float):
        import math
        if math.isnan(val):
            return None
        if val.is_integer():
            return str(int(val))
    s = str(val).strip()
    if not s or s.lower() in ("nan", "none", "null"):
        return None
    return s


_clean_str_or_none = _normalize_cell_val


def parse_excel_or_csv(
    file_bytes: bytes, filename: str, language_mode: str = "BILINGUAL"
) -> List[Dict[str, Any]]:
    """
    Parses Excel (.xlsx) or CSV file into standard question dictionary.
    Ultra-forgiving header detection and column matching.
    """
    filename_lower = filename.lower()
    raw_rows: List[List[str]] = []

    # 1. Read rows from XLSX or CSV
    if filename_lower.endswith(".xlsx") or filename_lower.endswith(".xlsm") or filename_lower.endswith(".xltx"):
        try:
            wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
            # Resilient Sheet Selection: Prefer sheets named 'Questions', or containing question/statement keywords
            target_sheet = None
            for name in wb.sheetnames:
                if any(kw in name.lower() for kw in ["question", "প্রশ্ন", "mcq", "drill", "test", "items"]):
                    target_sheet = wb[name]
                    break
            if not target_sheet:
                # Scan first 5 rows of each sheet for question keywords
                for name in wb.sheetnames:
                    s = wb[name]
                    first_cells = [
                        str(s.cell(row=r, column=c).value or "").lower()
                        for r in range(1, min(6, s.max_row + 1))
                        for c in range(1, min(10, s.max_column + 1))
                    ]
                    if any("statement" in cell or "question" in cell or "option" in cell for cell in first_cells):
                        target_sheet = s
                        break
            sheet = target_sheet or wb.active
            for row in sheet.iter_rows(values_only=True):
                str_row = [_clean_str(cell) for cell in row]
                if any(str_row):
                    raw_rows.append(str_row)
        except Exception as e:
            print(f"openpyxl failed to load workbook: {e}")
            raw_rows = []
    else:
        # CSV parsing with multi-encoding fallback
        text_content = ""
        for enc in ["utf-8-sig", "utf-8", "latin-1", "cp1252"]:
            try:
                text_content = file_bytes.decode(enc)
                break
            except UnicodeDecodeError:
                continue

        if text_content:
            sample = text_content[:2048]
            delimiter = ","
            try:
                dialect = csv.Sniffer().sniff(sample, delimiters=",\t;|")
                delimiter = dialect.delimiter
            except Exception:
                if "\t" in sample:
                    delimiter = "\t"
                elif ";" in sample:
                    delimiter = ";"

            reader = csv.reader(io.StringIO(text_content), delimiter=delimiter)
            for row in reader:
                str_row = [_clean_str(cell) for cell in row]
                if any(str_row):
                    raw_rows.append(str_row)

    if not raw_rows:
        return []

    # 2. Identify Header Row (scan first 10 rows)
    header_idx = -1
    keywords = ["statement", "question", "ques", "option", "ans", "correct", "difficulty"]
    for idx, r in enumerate(raw_rows[:10]):
        row_str = " ".join(r).lower()
        if any(kw in row_str for kw in keywords):
            header_idx = idx
            break

    headers: List[str] = []
    data_rows: List[List[str]] = []

    if header_idx != -1:
        headers = [c.lower() for c in raw_rows[header_idx]]
        data_rows = raw_rows[header_idx + 1 :]
    else:
        data_rows = raw_rows

    def match_col(row: List[str], *patterns) -> str:
        if headers:
            for p in patterns:
                for col_idx, h in enumerate(headers):
                    if p in h and col_idx < len(row):
                        val = row[col_idx]
                        if val:
                            return val
        return ""

    parsed: List[Dict[str, Any]] = []

    for r_idx, row in enumerate(data_rows, start=1):
        if not any(row):
            continue

        stmt_en = match_col(
            row,
            "statement_english",
            "statement_en",
            "question_english",
            "question_en",
        )
        stmt_bn = match_col(
            row,
            "statement_bengali",
            "statement_bn",
            "bengali",
            "bangla",
            "question_bengali",
            "question_bn",
        )

        generic_stmt = match_col(row, "statement", "question", "ques", "problem", "q_text", "item")
        if not generic_stmt and len(row) > 0 and row[0]:
            generic_stmt = row[0]

        opt_a_en = match_col(row, "option_a_english", "option_a_en", "opt_a_english", "opt_a_en")
        opt_a_bn = match_col(row, "option_a_bengali", "option_a_bn", "opt_a_bengali", "opt_a_bn")
        gen_a = match_col(row, "option_a", "option a", "opt_a", "opt a", "option 1", "option1", "opt1", "a")

        opt_b_en = match_col(row, "option_b_english", "option_b_en", "opt_b_english", "opt_b_en")
        opt_b_bn = match_col(row, "option_b_bengali", "option_b_bn", "opt_b_bengali", "opt_b_bn")
        gen_b = match_col(row, "option_b", "option b", "opt_b", "opt b", "option 2", "option2", "opt2", "b")

        opt_c_en = match_col(row, "option_c_english", "option_c_en", "opt_c_english", "opt_c_en")
        opt_c_bn = match_col(row, "option_c_bengali", "option_c_bn", "opt_c_bengali", "opt_c_bn")
        gen_c = match_col(row, "option_c", "option c", "opt_c", "opt c", "option 3", "option3", "opt3", "c")

        opt_d_en = match_col(row, "option_d_english", "option_d_en", "opt_d_english", "opt_d_en")
        opt_d_bn = match_col(row, "option_d_bengali", "option_d_bn", "opt_d_bengali", "opt_d_bn")
        gen_d = match_col(row, "option_d", "option d", "opt_d", "opt d", "option 4", "option4", "opt4", "d")

        exp_en = match_col(
            row,
            "explanation_english",
            "explanation_en",
            "exp_english",
            "exp_en",
            "solution_english",
            "solution_en",
            "hint_english",
            "hint_en",
        )
        exp_bn = match_col(
            row,
            "explanation_bengali",
            "explanation_bn",
            "exp_bengali",
            "exp_bn",
            "solution_bengali",
            "solution_bn",
            "hint_bengali",
            "hint_bn",
        )
        gen_exp = match_col(row, "explanation", "exp", "solution", "rationale", "hint")

        # Map strictly according to chosen language_mode (No auto-duplication across languages!)
        if language_mode == "BENGALI_ONLY":
            final_stmt_bn = stmt_bn or stmt_en or generic_stmt
            final_stmt_en = None
            final_opt_a_bn = opt_a_bn or opt_a_en or gen_a
            final_opt_a_en = None
            final_opt_b_bn = opt_b_bn or opt_b_en or gen_b
            final_opt_b_en = None
            final_opt_c_bn = opt_c_bn or opt_c_en or gen_c
            final_opt_c_en = None
            final_opt_d_bn = opt_d_bn or opt_d_en or gen_d
            final_opt_d_en = None
            final_exp_bn = exp_bn or exp_en or gen_exp
            final_exp_en = None
            if not final_stmt_bn:
                continue
        elif language_mode == "ENGLISH_ONLY":
            final_stmt_en = stmt_en or stmt_bn or generic_stmt
            final_stmt_bn = None
            final_opt_a_en = opt_a_en or opt_a_bn or gen_a
            final_opt_a_bn = None
            final_opt_b_en = opt_b_en or opt_b_bn or gen_b
            final_opt_b_bn = None
            final_opt_c_en = opt_c_en or opt_c_bn or gen_c
            final_opt_c_bn = None
            final_opt_d_en = opt_d_en or opt_d_bn or gen_d
            final_opt_d_bn = None
            final_exp_en = exp_en or exp_bn or gen_exp
            final_exp_bn = None
            if not final_stmt_en:
                continue
        else:
            # BILINGUAL: Expects dual columns, maps each strictly without cross-duplication
            final_stmt_en = stmt_en or None
            final_stmt_bn = stmt_bn or None
            if not final_stmt_en and not final_stmt_bn and generic_stmt:
                has_bn = any(0x0980 <= ord(c) <= 0x09FF for c in generic_stmt)
                if has_bn:
                    final_stmt_bn = generic_stmt
                else:
                    final_stmt_en = generic_stmt

            final_opt_a_en = opt_a_en or (gen_a if gen_a and not any(0x0980 <= ord(c) <= 0x09FF for c in gen_a) else None)
            final_opt_a_bn = opt_a_bn or (gen_a if gen_a and any(0x0980 <= ord(c) <= 0x09FF for c in gen_a) else None)
            final_opt_b_en = opt_b_en or (gen_b if gen_b and not any(0x0980 <= ord(c) <= 0x09FF for c in gen_b) else None)
            final_opt_b_bn = opt_b_bn or (gen_b if gen_b and any(0x0980 <= ord(c) <= 0x09FF for c in gen_b) else None)
            final_opt_c_en = opt_c_en or (gen_c if gen_c and not any(0x0980 <= ord(c) <= 0x09FF for c in gen_c) else None)
            final_opt_c_bn = opt_c_bn or (gen_c if gen_c and any(0x0980 <= ord(c) <= 0x09FF for c in gen_c) else None)
            final_opt_d_en = opt_d_en or (gen_d if gen_d and not any(0x0980 <= ord(c) <= 0x09FF for c in gen_d) else None)
            final_opt_d_bn = opt_d_bn or (gen_d if gen_d and any(0x0980 <= ord(c) <= 0x09FF for c in gen_d) else None)

            final_exp_en = exp_en or None
            final_exp_bn = exp_bn or None
            if not final_stmt_en and not final_stmt_bn:
                continue

        ans_raw = match_col(row, "correct_option", "correct_answer", "correct", "answer", "ans", "key", "right").upper().strip()
        if not ans_raw:
            for cell in row:
                c = cell.strip().upper()
                if c in ["A", "B", "C", "D", "1", "2", "3", "4", "ক", "খ", "গ", "ঘ"]:
                    ans_raw = c
                    break

        correct_key = "A"
        if "B" in ans_raw or ans_raw == "2" or ans_raw == "খ":
            correct_key = "B"
        elif "C" in ans_raw or ans_raw == "3" or ans_raw == "গ":
            correct_key = "C"
        elif "D" in ans_raw or ans_raw == "4" or ans_raw == "ঘ":
            correct_key = "D"
        elif "A" in ans_raw or ans_raw == "1" or ans_raw == "ক":
            correct_key = "A"

        diff = match_col(row, "difficulty", "diff", "level").upper()
        if diff not in ["EASY", "MEDIUM", "HARD"]:
            diff = "MEDIUM"

        parsed.append({
            "statement_en": _normalize_cell_val(final_stmt_en),
            "statement_bn": _normalize_cell_val(final_stmt_bn),
            "option_a_en": _normalize_cell_val(final_opt_a_en),
            "option_a_bn": _normalize_cell_val(final_opt_a_bn),
            "option_b_en": _normalize_cell_val(final_opt_b_en),
            "option_b_bn": _normalize_cell_val(final_opt_b_bn),
            "option_c_en": _normalize_cell_val(final_opt_c_en),
            "option_c_bn": _normalize_cell_val(final_opt_c_bn),
            "option_d_en": _normalize_cell_val(final_opt_d_en),
            "option_d_bn": _normalize_cell_val(final_opt_d_bn),
            "correct_option": correct_key,
            "explanation_en": _normalize_cell_val(final_exp_en),
            "explanation_bn": _normalize_cell_val(final_exp_bn),
            "difficulty": diff,
        })

    return parsed


def _clean_json_markdown(text_resp: str) -> Any:
    """Helper to clean markdown code blocks from Gemini response before parsing JSON."""
    clean = text_resp.strip()
    if clean.startswith("```json"):
        clean = clean[7:]
    elif clean.startswith("```"):
        clean = clean[3:]
    if clean.endswith("```"):
        clean = clean[:-3]
    clean = clean.strip()
    data = json.loads(clean)
    if isinstance(data, dict):
        for k in ["questions", "items", "data", "mcqs", "results"]:
            if k in data and isinstance(data[k], list):
                return data[k]
    return data


async def extract_questions_from_pdf(
    file_bytes: bytes, explicit_api_key: Optional[str] = None
) -> List[Dict[str, Any]]:
    """
    Extracts questions from uploaded PDF question paper.
    Supports both native Gemini 1.5 Flash multimodal PDF processing and text extraction.
    """
    api_key = get_gemini_api_key(explicit_api_key)

    extraction_prompt = """
    You are an expert exam question extraction system for West Bengal government competitive examinations (WBCS, WB Police, Clerkship, Primary TET).
    Extract all multiple choice questions from this question paper into a strictly valid JSON array of objects.
    Each object in the array MUST have these exact keys:
    - statement_en: string (question statement in English)
    - statement_bn: string or null (Bengali translation or Bengali statement if present)
    - option_a_en: string
    - option_a_bn: string or null
    - option_b_en: string
    - option_b_bn: string or null
    - option_c_en: string
    - option_c_bn: string or null
    - option_d_en: string
    - option_d_bn: string or null
    - correct_option: "A" | "B" | "C" | "D"
    - explanation_en: string or null
    - explanation_bn: string or null
    - difficulty: "EASY" | "MEDIUM" | "HARD"
    """

    # --- Mode 1: Gemini Multimodal PDF Direct Extraction (Best for scanned / image / Bengali papers) ---
    if api_key and len(file_bytes) <= 15 * 1024 * 1024:
        try:
            print("Invoking Gemini 1.5 Flash native PDF vision parser...")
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
                            {"text": extraction_prompt},
                        ]
                    }
                ],
                "generationConfig": {"response_mime_type": "application/json"},
            }
            async with httpx.AsyncClient(timeout=60.0) as client:
                res = await client.post(url, json=payload)
                if res.status_code == 200:
                    resp_json = res.json()
                    candidate_text = resp_json["candidates"][0]["content"]["parts"][0]["text"]
                    parsed = _clean_json_markdown(candidate_text)
                    if isinstance(parsed, list) and len(parsed) > 0:
                        print(f"Gemini native multimodal extracted {len(parsed)} questions successfully!")
                        return parsed
                else:
                    print(f"Gemini native PDF returned status {res.status_code}: {res.text}")
        except Exception as e:
            print(f"Gemini native multimodal PDF extraction error: {e}")

    # --- Extract text via pypdf for text-based fallback ---
    full_text = ""
    try:
        reader = PdfReader(io.BytesIO(file_bytes), strict=False)
        for page_idx, page in enumerate(reader.pages[:20]):
            try:
                txt = page.extract_text()
                if txt:
                    full_text += f"\n--- Page {page_idx + 1} ---\n" + txt
            except Exception as pe:
                print(f"Error extracting page {page_idx}: {pe}")
    except Exception as e:
        print(f"PdfReader error: {e}")

    full_text = full_text.strip()

    # --- Mode 2: Gemini Text-Prompt Extraction ---
    if api_key and full_text:
        try:
            print("Invoking Gemini 1.5 Flash on extracted text...")
            prompt = f"{extraction_prompt}\n\nDocument Text:\n{full_text[:14000]}"
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={api_key}"
            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"response_mime_type": "application/json"},
            }
            async with httpx.AsyncClient(timeout=45.0) as client:
                res = await client.post(url, json=payload)
                if res.status_code == 200:
                    resp_json = res.json()
                    candidate_text = resp_json["candidates"][0]["content"]["parts"][0]["text"]
                    parsed = _clean_json_markdown(candidate_text)
                    if isinstance(parsed, list) and len(parsed) > 0:
                        print(f"Gemini text extracted {len(parsed)} questions successfully!")
                        return parsed
        except Exception as e:
            print(f"Gemini text extraction fallback error: {e}")

    # --- Mode 3: Multi-Stage Intelligent Fallback Text Parser ---
    questions: List[Dict[str, Any]] = []

    if full_text:
        q_splits = re.split(
            r"\n(?=(?:Q(?:uestion)?\s*[\.:\-]?\s*|\(?)\d{1,3}[\.\)\-]\s+)",
            full_text,
            flags=re.IGNORECASE,
        )

        for block in q_splits:
            block = block.strip()
            if len(block) < 15:
                continue

            ans_match = re.search(
                r"(?:Ans(?:wer)?|Key|Correct)\s*[:\-]?\s*\(?([A-D1-4])\)?",
                block,
                re.IGNORECASE,
            )
            correct_key = "A"
            if ans_match:
                raw_k = ans_match.group(1).upper()
                correct_key = {"1": "A", "2": "B", "3": "C", "4": "D"}.get(raw_k, raw_k)

            opt_splits = re.split(
                r"(?:(?:\([A-Da-d1-4]\)|\[[A-Da-d1-4]\]|[A-Da-d]\.|\([ক-ঘ]\)|[ক-ঘ]\.)\s+)",
                block,
            )

            if len(opt_splits) >= 5:
                stmt = re.sub(
                    r"^(?:Q(?:uestion)?\s*[\.:\-]?\s*|\(?)\d{1,3}[\.\)\-]\s*",
                    "",
                    opt_splits[0],
                ).strip()
                stmt = re.sub(r"\s+", " ", stmt)
                has_bengali = any(ord(c) >= 0x0980 and ord(c) <= 0x09FF for c in stmt)

                questions.append({
                    "statement_en": stmt,
                    "statement_bn": stmt if has_bengali else None,
                    "option_a_en": re.sub(r"\s+", " ", opt_splits[1].strip())[:200] or "Option A",
                    "option_a_bn": None,
                    "option_b_en": re.sub(r"\s+", " ", opt_splits[2].strip())[:200] or "Option B",
                    "option_b_bn": None,
                    "option_c_en": re.sub(r"\s+", " ", opt_splits[3].strip())[:200] or "Option C",
                    "option_c_bn": None,
                    "option_d_en": re.sub(r"\s+", " ", opt_splits[4].split("\n")[0].strip())[:200] or "Option D",
                    "option_d_bn": None,
                    "correct_option": correct_key,
                    "explanation_en": None,
                    "explanation_bn": None,
                    "difficulty": "MEDIUM",
                })
            else:
                lines = [
                    line.strip()
                    for line in block.split("\n")
                    if line.strip() and not line.startswith("---")
                ]
                if len(lines) >= 3:
                    stmt = re.sub(
                        r"^(?:Q(?:uestion)?\s*[\.:\-]?\s*|\(?)\d{1,3}[\.\)\-]\s*",
                        "",
                        lines[0],
                    ).strip()
                    opt_a = lines[1] if len(lines) > 1 else "Option A"
                    opt_b = lines[2] if len(lines) > 2 else "Option B"
                    opt_c = lines[3] if len(lines) > 3 else "Option C"
                    opt_d = lines[4] if len(lines) > 4 else "Option D"

                    questions.append({
                        "statement_en": stmt,
                        "statement_bn": None,
                        "option_a_en": opt_a[:200],
                        "option_a_bn": None,
                        "option_b_en": opt_b[:200],
                        "option_b_bn": None,
                        "option_c_en": opt_c[:200],
                        "option_c_bn": None,
                        "option_d_en": opt_d[:200],
                        "option_d_bn": None,
                        "correct_option": correct_key,
                        "explanation_en": None,
                        "explanation_bn": None,
                        "difficulty": "MEDIUM",
                    })

    if not questions:
        questions = [
            {
                "statement_en": "Sample Extracted Question: Verify statement from uploaded PDF paper",
                "statement_bn": "পিডিএফ থেকে যাচাইযোগ্য খসড়া প্রশ্ন",
                "option_a_en": "Option A Choice",
                "option_a_bn": "বিকল্প ক",
                "option_b_en": "Option B Choice",
                "option_b_bn": "বিকল্প খ",
                "option_c_en": "Option C Choice",
                "option_c_bn": "বিকল্প গ",
                "option_d_en": "Option D Choice",
                "option_d_bn": "বিকল্প ঘ",
                "correct_option": "A",
                "explanation_en": "Configure your GEMINI_API_KEY in .env for OCR extraction or edit the spreadsheet grid directly.",
                "explanation_bn": None,
                "difficulty": "MEDIUM",
            }
        ]

    return questions
