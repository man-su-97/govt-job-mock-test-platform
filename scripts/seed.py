import asyncio
import os
import sys
import uuid
from decimal import Decimal

# Ensure application root is in sys.path (supporting both host and docker container environments)
for candidate in [
    "/app",
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend")),
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..")),
    os.getcwd(),
]:
    if os.path.isdir(candidate) and candidate not in sys.path:
        sys.path.insert(0, candidate)

from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy import select, text

from app.db.base import Base
from app.db.models import (
    ExamCategory,
    Subject,
    Topic,
    Question,
    QuestionRevision,
    QuestionOption,
    Exam,
    ExamQuestion,
    User,
)
from app.core.config import settings
from app.core.security import hash_password
from app.services.sheet_parser import parse_excel_or_csv
from app.db.session import engine, async_session_factory


async def seed():
    print("Connecting to database...")

    async with engine.begin() as conn:
        print("Ensuring database schema exists...")
        await conn.run_sync(Base.metadata.create_all)
        # Ensure migration columns
        for col_stmt in [
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_status VARCHAR(32) DEFAULT 'ACTIVE';",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_number VARCHAR(20);",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS mock_credits INTEGER DEFAULT 20;",
            "ALTER TABLE exams ADD COLUMN IF NOT EXISTS subject VARCHAR(64);",
            "ALTER TABLE exams ADD COLUMN IF NOT EXISTS chapter VARCHAR(255);",
            "ALTER TABLE exams ADD COLUMN IF NOT EXISTS suitable_for JSON DEFAULT '[]'::json;",
            "ALTER TABLE exams ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1;",
            "ALTER TABLE exams ADD COLUMN IF NOT EXISTS ai_processing_status VARCHAR(32) DEFAULT 'NONE';",
            "ALTER TABLE exams ADD COLUMN IF NOT EXISTS ai_total_questions INTEGER DEFAULT 0;",
            "ALTER TABLE exams ADD COLUMN IF NOT EXISTS ai_processed_questions INTEGER DEFAULT 0;",
            "ALTER TABLE questions ADD COLUMN IF NOT EXISTS subject VARCHAR(64);",
            "ALTER TABLE questions ADD COLUMN IF NOT EXISTS chapter VARCHAR(255);",
            "ALTER TABLE questions ADD COLUMN IF NOT EXISTS suitable_for JSON DEFAULT '[]'::json;",
            "ALTER TABLE question_revisions ADD COLUMN IF NOT EXISTS explanation_en TEXT;",
            "ALTER TABLE question_revisions ADD COLUMN IF NOT EXISTS explanation_bn TEXT;",
            "ALTER TABLE exam_attempts ADD COLUMN IF NOT EXISTS exam_version INTEGER DEFAULT 1;",
            "ALTER TABLE exam_attempts ADD COLUMN IF NOT EXISTS scoring_snapshot JSON;",
            "CREATE INDEX IF NOT EXISTS ix_exam_attempts_exam_status ON exam_attempts(exam_id, status);",
            "CREATE INDEX IF NOT EXISTS ix_attempt_results_score ON attempt_results(score DESC);",
            "CREATE INDEX IF NOT EXISTS ix_attempt_answers_attempt_q ON attempt_answers(attempt_id, question_id);",
            """
            CREATE TABLE IF NOT EXISTS exam_processing_queue (
                id UUID PRIMARY KEY,
                exam_id UUID REFERENCES exams(id) ON DELETE CASCADE,
                status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
                error_log TEXT,
                explicit_api_key VARCHAR(255),
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            );
            """,
            "CREATE INDEX IF NOT EXISTS ix_exam_processing_queue_exam_id ON exam_processing_queue(exam_id);",
            "CREATE INDEX IF NOT EXISTS ix_exam_processing_queue_status ON exam_processing_queue(status);",
            "CREATE INDEX IF NOT EXISTS ix_exam_processing_queue_created_at ON exam_processing_queue(created_at);",
        ]:
            try:
                await conn.execute(text(col_stmt))
            except Exception as e:
                print(f"Schema alter notice: {e}")

    async with async_session_factory() as db:
        # 1. Seed or Verify Admin User
        admin_res = await db.execute(select(User).where(User.email == "admin@wbcs.gov.in"))
        admin_user = admin_res.scalar_one_or_none()
        if not admin_user:
            admin_user = User(
                id=uuid.UUID("00000000-0000-0000-0000-000000000099"),
                email="admin@wbcs.gov.in",
                hashed_password=hash_password("admin123"),
                full_name="WBPSC Exam Controller",
                role="ADMIN",
                preferred_language="en",
                mock_credits=9999,
                phone_number="+919876543210",
            )
            db.add(admin_user)
            print("Created Admin user: admin@wbcs.gov.in (password: admin123)")

        # 2. Seed or Verify Demo Student User
        student_res = await db.execute(select(User).where(User.email == "student@wbcsaspirant.in"))
        student_user = student_res.scalar_one_or_none()
        if not student_user:
            student_user = User(
                id=uuid.UUID("00000000-0000-0000-0000-000000000001"),
                email="student@wbcsaspirant.in",
                hashed_password=hash_password("password123"),
                full_name="Demo Aspirant",
                role="STUDENT",
                preferred_language="en",
            )
            db.add(student_user)
            print("Created Student user: student@wbcsaspirant.in (password: password123)")

        await db.flush()

        # 3. Seed Exam Categories
        cat_map = {}
        for cat_data in [
            {
                "slug": "wbcs",
                "name_en": "West Bengal Civil Service (WBCS)",
                "name_bn": "ওয়েস্ট বেঙ্গল সিভিল সার্ভিস (WBCS)",
                "description_en": "Executive, Police, Revenue and Labour service examinations conducted by WBPSC.",
            },
            {
                "slug": "wb-police",
                "name_en": "WB Police SI & Constable",
                "name_bn": "পশ্চিমবঙ্গ পুলিশ এসআই ও কনস্টেবল",
                "description_en": "West Bengal Police Recruitment Board examinations.",
            },
            {
                "slug": "clerkship",
                "name_en": "WBPSC Clerkship Examination",
                "name_bn": "পশ্চিমবঙ্গ পিএসসি ক্লার্কশিপ পরীক্ষা",
                "description_en": "Lower Division Assistant and Clerk examinations by WBPSC.",
            },
            {
                "slug": "primary-tet",
                "name_en": "West Bengal Primary TET",
                "name_bn": "পশ্চিমবঙ্গ প্রাথমিক টেট",
                "description_en": "Teacher Eligibility Test for West Bengal Primary Schools.",
            },
        ]:
            res = await db.execute(select(ExamCategory).where(ExamCategory.slug == cat_data["slug"]))
            existing_cat = res.scalar_one_or_none()
            if not existing_cat:
                existing_cat = ExamCategory(id=uuid.uuid4(), **cat_data)
                db.add(existing_cat)
                await db.flush()
            cat_map[cat_data["slug"]] = existing_cat

        # 4. Seed Subjects & Topics
        subj_res = await db.execute(select(Subject).where(Subject.slug == "indian-history"))
        hist_subj = subj_res.scalar_one_or_none()
        if not hist_subj:
            hist_subj = Subject(
                id=uuid.uuid4(),
                category_id=cat_map["wbcs"].id,
                slug="indian-history",
                name_en="Indian History & National Movement",
                name_bn="ভারতের ইতিহাস ও জাতীয় আন্দোলন",
            )
            db.add(hist_subj)
            await db.flush()

        topic_res = await db.execute(select(Topic).where(Topic.slug == "revolt-1857"))
        rev_topic = topic_res.scalar_one_or_none()
        if not rev_topic:
            rev_topic = Topic(
                id=uuid.uuid4(),
                subject_id=hist_subj.id,
                slug="revolt-1857",
                name_en="Revolt of 1857 & Freedom Struggle",
                name_bn="১৮৫৭ সালের মহাবিদ্রোহ ও স্বাধীনতা সংগ্রাম",
            )
            db.add(rev_topic)
            await db.flush()

        # Math Topic
        math_subj_res = await db.execute(select(Subject).where(Subject.slug == "arithmetic-math"))
        math_subj = math_subj_res.scalar_one_or_none()
        if not math_subj:
            math_subj = Subject(
                id=uuid.uuid4(),
                category_id=cat_map["clerkship"].id,
                slug="arithmetic-math",
                name_en="Arithmetic & Quantitative Aptitude",
                name_bn="পাটিগণিত ও সাধারণ গণিত",
            )
            db.add(math_subj)
            await db.flush()

        math_topic_res = await db.execute(select(Topic).where(Topic.slug == "compound-interest"))
        math_topic = math_topic_res.scalar_one_or_none()
        if not math_topic:
            math_topic = Topic(
                id=uuid.uuid4(),
                subject_id=math_subj.id,
                slug="compound-interest",
                name_en="Compound Interest (চক্রবৃদ্ধি সুদ)",
                name_bn="চক্রবৃদ্ধি সুদ",
            )
            db.add(math_topic)
            await db.flush()

        # English Topic
        eng_subj_res = await db.execute(select(Subject).where(Subject.slug == "general-english"))
        eng_subj = eng_subj_res.scalar_one_or_none()
        if not eng_subj:
            eng_subj = Subject(
                id=uuid.uuid4(),
                category_id=cat_map["wbcs"].id,
                slug="general-english",
                name_en="General English",
                name_bn="ইংরেজি ভাষা ও ব্যাকরণ",
            )
            db.add(eng_subj)
            await db.flush()

        eng_topic_res = await db.execute(select(Topic).where(Topic.slug == "synonyms-antonyms"))
        eng_topic = eng_topic_res.scalar_one_or_none()
        if not eng_topic:
            eng_topic = Topic(
                id=uuid.uuid4(),
                subject_id=eng_subj.id,
                slug="synonyms-antonyms",
                name_en="Synonyms & Antonyms",
                name_bn="সমার্থক ও বিপরীতার্থক শব্দ",
            )
            db.add(eng_topic)
            await db.flush()

        # 5. Helper to create a single question
        async def create_q(topic_id, subj_str, chap_str, suits, st_en, st_bn, opts, exp_en, exp_bn, diff="MEDIUM"):
            q = Question(
                id=uuid.uuid4(),
                topic_id=topic_id,
                subject=subj_str,
                chapter=chap_str,
                suitable_for=suits,
                difficulty=diff,
                status="PUBLISHED",
            )
            db.add(q)
            await db.flush()

            rev = QuestionRevision(
                id=uuid.uuid4(),
                question_id=q.id,
                revision_number=1,
                statement_en=st_en,
                statement_bn=st_bn,
                explanation_en=exp_en,
                explanation_bn=exp_bn,
                created_by=admin_user.id,
            )
            db.add(rev)
            await db.flush()
            q.current_revision_id = rev.id

            for opt_key, opt_en, opt_bn, is_corr in opts:
                db.add(QuestionOption(
                    id=uuid.uuid4(),
                    revision_id=rev.id,
                    option_key=opt_key,
                    text_en=opt_en,
                    text_bn=opt_bn,
                    is_correct=is_corr,
                ))
            await db.flush()
            return q

        # Seed sample GK questions if needed
        gk_q_res = await db.execute(select(Question).where(Question.topic_id == rev_topic.id).limit(1))
        q1 = gk_q_res.scalar_one_or_none()
        if not q1:
            q1 = await create_q(
                rev_topic.id,
                "GK",
                "Indian Freedom Struggle",
                ["WBCS Prelims", "WBPSC Clerkship"],
                "Who was the Governor-General of India during the Revolt of 1857?",
                "১৮৫৭ সালের মহাবিদ্রোহের সময় ভারতের গভর্নর জেনারেল কে ছিলেন?",
                [
                    ("A", "Lord Canning", "লর্ড ক্যানিং", True),
                    ("B", "Lord Dalhousie", "লর্ড ডালহৌসি", False),
                    ("C", "Lord Curzon", "লর্ড কার্জন", False),
                    ("D", "Lord Wellesley", "লর্ড ওয়েলেসলি", False),
                ],
                "Lord Canning was the Governor-General during 1857.",
                "১৮৫৭ সালের মহাবিদ্রোহের সময় লর্ড ক্যানিং গভর্নর জেনারেল ছিলেন।",
            )
            q2 = await create_q(
                rev_topic.id,
                "GK",
                "Indian Freedom Struggle",
                ["WBCS Prelims", "WBPSC Clerkship"],
                "Which river is known as the 'Sorrow of Bengal'?",
                "কোন নদীকে 'বাংলার দুঃখ' বলা হয়?",
                [
                    ("A", "Damodar River", "দামোদর নদ", True),
                    ("B", "Hooghly River", "হুগলি নদী", False),
                    ("C", "Teesta River", "তিস্তা নদী", False),
                    ("D", "Rupnarayan River", "রূপনারায়ণ নদী", False),
                ],
                "Damodar River was historically known as the 'Sorrow of Bengal'.",
                "দামোদর নদকে 'বাংলার দুঃখ' বলা হতো।",
            )
            q3 = await create_q(
                rev_topic.id,
                "GK",
                "Indian Freedom Struggle",
                ["WBCS Prelims", "WBPSC Clerkship"],
                "Under which Article of the Indian Constitution can Financial Emergency be proclaimed?",
                "ভারতীয় সংবিধানের কোন ধারা অনুযায়ী আর্থিক জরুরি অবস্থা জারি করা যায়?",
                [
                    ("A", "Article 352", "ধারা ৩৫২", False),
                    ("B", "Article 356", "ধারা ৩৫৬", False),
                    ("C", "Article 360", "ধারা ৩৬০", True),
                    ("D", "Article 368", "ধারা ৩৬৮", False),
                ],
                "Article 360 empowers the President to proclaim a Financial Emergency.",
                "৩৬০ নম্বর ধারা অনুযায়ী আর্থিক জরুরি অবস্থা জারি করা যায়।",
            )
        else:
            q2_res = await db.execute(select(Question).where(Question.topic_id == rev_topic.id).offset(1).limit(1))
            q2 = q2_res.scalar_one_or_none() or q1
            q3 = q1

        # 6. Seed / Update Exams
        # Exam 1: GK
        e1_res = await db.execute(select(Exam).where(Exam.slug == "wbcs-prelims-mock-1"))
        exam1 = e1_res.scalar_one_or_none()
        if not exam1:
            exam1 = Exam(
                id=uuid.uuid4(),
                category_id=cat_map["wbcs"].id,
                slug="wbcs-prelims-mock-1",
                title_en="GK: Indian Freedom Struggle Mock",
                title_bn="জিকে: ভারতের স্বাধীনতা সংগ্রাম মক ১",
                description_en="Official simulation following latest WBPSC pattern with negative marking (-0.33).",
                subject="GK",
                chapter="Indian Freedom Struggle",
                suitable_for=["WBCS Prelims", "WBPSC Clerkship"],
                exam_type="FULL_MOCK",
                duration_minutes=150,
                total_marks=Decimal("200.00"),
                positive_marks_per_question=Decimal("1.00"),
                negative_marks_per_question=Decimal("0.33"),
                pass_percentage=Decimal("40.00"),
                is_published=True,
                is_free=True,
            )
            db.add(exam1)
            await db.flush()
            db.add(ExamQuestion(id=uuid.uuid4(), exam_id=exam1.id, question_id=q1.id, order_index=1))
            db.add(ExamQuestion(id=uuid.uuid4(), exam_id=exam1.id, question_id=q2.id, order_index=2))
        else:
            exam1.subject = "GK"
            exam1.chapter = "Indian Freedom Struggle"
            exam1.suitable_for = ["WBCS Prelims", "WBPSC Clerkship"]

        # Exam 2: Reasoning
        e2_res = await db.execute(select(Exam).where(Exam.slug == "wb-police-si-mock-1"))
        exam2 = e2_res.scalar_one_or_none()
        if not exam2:
            exam2 = Exam(
                id=uuid.uuid4(),
                category_id=cat_map["wb-police"].id,
                slug="wb-police-si-mock-1",
                title_en="Reasoning: Logical Deduction Mock",
                title_bn="রিজনিং: লজিক্যাল ডিডাকশন স্পেশাল",
                description_en="Full length mock test covering Logical Reasoning and Analytical Ability (-0.25).",
                subject="Reasoning",
                chapter="Logical Deduction",
                suitable_for=["WB Police SI", "WB Police Constable"],
                exam_type="SECTIONAL",
                duration_minutes=90,
                total_marks=Decimal("100.00"),
                positive_marks_per_question=Decimal("1.00"),
                negative_marks_per_question=Decimal("0.25"),
                pass_percentage=Decimal("45.00"),
                is_published=True,
                is_free=True,
            )
            db.add(exam2)
            await db.flush()
            db.add(ExamQuestion(id=uuid.uuid4(), exam_id=exam2.id, question_id=q2.id, order_index=1))
        else:
            exam2.subject = "Reasoning"
            exam2.chapter = "Logical Deduction"
            exam2.suitable_for = ["WB Police SI", "WB Police Constable"]

        # Exam 3: Math (Compound Interest)
        e3_res = await db.execute(select(Exam).where(Exam.slug == "wbpsc-math-compound-interest"))
        exam3 = e3_res.scalar_one_or_none()
        if not exam3:
            exam3 = Exam(
                id=uuid.uuid4(),
                category_id=cat_map["clerkship"].id,
                slug="wbpsc-math-compound-interest",
                title_en="Math: Compound Interest Practice Drill",
                title_bn="গণিত: চক্রবৃদ্ধি সুদ স্পেশাল ড্রিল",
                description_en="Chapter-wise focused mock on Compound Interest for WBPSC Clerkship and Miscellaneous.",
                subject="Math",
                chapter="Compound Interest",
                suitable_for=["WBPSC Clerkship", "WBPSC Miscellaneous", "WBCS Prelims"],
                exam_type="TOPIC_PRACTICE",
                duration_minutes=30,
                total_marks=Decimal("20.00"),
                positive_marks_per_question=Decimal("2.00"),
                negative_marks_per_question=Decimal("0.66"),
                pass_percentage=Decimal("40.00"),
                is_published=True,
                is_free=True,
            )
            db.add(exam3)
            await db.flush()

            # Parse questions from Compound_Interest_Questions_Formatted.csv if available
            csv_path = "Compound_Interest_Questions_Formatted.csv"
            if not os.path.exists(csv_path):
                csv_path = "../Compound_Interest_Questions_Formatted.csv"

            if os.path.exists(csv_path):
                with open(csv_path, "rb") as f:
                    csv_bytes = f.read()
                parsed = parse_excel_or_csv(csv_bytes, "Compound_Interest_Questions_Formatted.csv")
                print(f"Loaded {len(parsed)} questions from {csv_path} for Math Compound Interest")
                for idx, row in enumerate(parsed[:10], start=1):
                    correct_opt = row.get("correct_option", "A").strip().upper()
                    opts = [
                        ("A", row.get("option_a_en") or "Option A", row.get("option_a_bn"), correct_opt == "A"),
                        ("B", row.get("option_b_en") or "Option B", row.get("option_b_bn"), correct_opt == "B"),
                        ("C", row.get("option_c_en") or "Option C", row.get("option_c_bn"), correct_opt == "C"),
                        ("D", row.get("option_d_en") or "Option D", row.get("option_d_bn"), correct_opt == "D"),
                    ]
                    mq = await create_q(
                        math_topic.id,
                        "Math",
                        "Compound Interest",
                        ["WBPSC Clerkship", "WBPSC Miscellaneous", "WBCS Prelims"],
                        row.get("statement_en") or f"Compound Interest Problem #{idx}",
                        row.get("statement_bn"),
                        opts,
                        row.get("explanation_en") or "Calculated using Compound Interest formula A = P(1 + r/100)^n.",
                        row.get("explanation_bn") or "চক্রবৃদ্ধি সুদের সূত্র A = P(1 + r/100)^n ব্যবহার করে সমাধান করা হয়েছে।",
                        row.get("difficulty", "MEDIUM"),
                    )
                    db.add(ExamQuestion(id=uuid.uuid4(), exam_id=exam3.id, question_id=mq.id, order_index=idx))
            else:
                # Fallback math question
                mq = await create_q(
                    math_topic.id,
                    "Math",
                    "Compound Interest",
                    ["WBPSC Clerkship", "WBPSC Miscellaneous"],
                    "If a sum invested at 20% compound interest per annum amounts to Rs 12,000 in 2 years, what is the interest?",
                    "যদি বার্ষিক ২০% চক্রবৃদ্ধি সুদের হারে ১২,০০০ টাকা ২ বছরের জন্য বিনিয়োগ করা হয়, তাহলে সুদের পরিমাণ কত হবে?",
                    [
                        ("A", "Rs 5,280", "৫,২৮০ টাকা", True),
                        ("B", "Rs 4,280", "৪,২৮০ টাকা", False),
                        ("C", "Rs 4,800", "৪,৮০০ টাকা", False),
                        ("D", "Rs 5,640", "৫,৬৪০ টাকা", False),
                    ],
                    "CI = P[(1 + R/100)^t - 1] = 12000 * [(1.2)^2 - 1] = 12000 * 0.44 = 5280.",
                    "সুদ = ১২০০০ * ০.৪৪ = ৫২৮০ টাকা।",
                )
                db.add(ExamQuestion(id=uuid.uuid4(), exam_id=exam3.id, question_id=mq.id, order_index=1))
        else:
            exam3.subject = "Math"
            exam3.chapter = "Compound Interest"
            exam3.suitable_for = ["WBPSC Clerkship", "WBPSC Miscellaneous", "WBCS Prelims"]

        # Exam 4: English
        e4_res = await db.execute(select(Exam).where(Exam.slug == "wbpsc-english-synonyms"))
        exam4 = e4_res.scalar_one_or_none()
        if not exam4:
            exam4 = Exam(
                id=uuid.uuid4(),
                category_id=cat_map["clerkship"].id,
                slug="wbpsc-english-synonyms",
                title_en="English: Synonyms & Antonyms Drill",
                title_bn="ইংরেজি: সমার্থক ও বিপরীতার্থক শব্দ ড্রিল",
                description_en="Essential vocabulary test for WBPSC Clerkship and WBCS Preliminary examination.",
                subject="English",
                chapter="Synonyms & Antonyms",
                suitable_for=["WBPSC Clerkship", "WBCS Prelims", "WBPSC Miscellaneous"],
                exam_type="TOPIC_PRACTICE",
                duration_minutes=20,
                total_marks=Decimal("25.00"),
                positive_marks_per_question=Decimal("1.00"),
                negative_marks_per_question=Decimal("0.25"),
                pass_percentage=Decimal("40.00"),
                is_published=True,
                is_free=True,
            )
            db.add(exam4)
            await db.flush()

            eq_q = await create_q(
                eng_topic.id,
                "English",
                "Synonyms & Antonyms",
                ["WBPSC Clerkship", "WBCS Prelims"],
                "Select the word most similar in meaning to 'CANDID':",
                "'CANDID' শব্দের সমার্থক শব্দ নির্বাচন করুন:",
                [
                    ("A", "Frank and Outspoken", "স্পষ্টবাদী ও অকপট", True),
                    ("B", "Secretive", "গোপনপ্রিয়", False),
                    ("C", "Arrogant", "অহংকারী", False),
                    ("D", "Deceitful", "প্রতারক", False),
                ],
                "'Candid' means truthful, frank, and straightforward.",
                "'Candid' শব্দের অর্থ অকপট বা স্পষ্টবাদী।",
            )
            db.add(ExamQuestion(id=uuid.uuid4(), exam_id=exam4.id, question_id=eq_q.id, order_index=1))
        else:
            exam4.subject = "English"
            exam4.chapter = "Synonyms & Antonyms"
            exam4.suitable_for = ["WBPSC Clerkship", "WBCS Prelims", "WBPSC Miscellaneous"]

        await db.commit()
        print("Database successfully seeded with 4 taxonomy subjects (Math, English, Reasoning, GK), chapters, and target exam suitability tags!")


if __name__ == "__main__":
    asyncio.run(seed())
