# Product Requirements Document (PRD)

## 1. Product Overview
The **West Bengal Mock Test Platform** is a mobile-first, freemium examination platform engineered specifically for students preparing for competitive government examinations in West Bengal, India.

### Target Examinations
- **WBCS** (West Bengal Civil Service - Prelims & Mains)
- **WB Police** (Sub-Inspector & Constable)
- **WBPSC Clerkship & Miscellaneous**
- **WB Primary & Upper Primary TET**
- **Food SI (Sub-Inspector)**

### Primary Audience & User Personas
1. **Raju (Rural/Semi-urban Aspirant)**: Uses an entry-level Android smartphone (360px viewport), 4G/3G intermittent mobile data. Requires fast-loading pages, minimal data footprint, autosave on connection drop, and Bengali question support.
2. **Sneha (Working Aspirant)**: Practices 15-minute sectional tests during daily commute; needs seamless resume capability and instant score analytics.
3. **Admin / Educator**: Curates questions, organizes mock papers, reviews AI-extracted questions from previous years' question papers (PYQs), and approves them before publishing.

---

## 2. Core Functional Requirements

### 2.1 Student Application
- **Authentication**: Email/password authentication, language preference (`en` / `bn`), role recognition (`STUDENT`).
- **Dashboard**:
  - Recent attempt summaries and resume card.
  - Recommended mock tests by category.
  - Free tier quota indicator (e.g., 3 free mocks / month).
- **Exam Discovery**:
  - Filter by Exam Category, Subject, Topic, Difficulty (Easy, Moderate, Hard), and Type (Full Mock vs Practice).
  - Displays duration, total questions, marks, negative marking scheme, and language availability.
- **Examination Engine (Critical Path)**:
  - **Timer**: Server-computed deadline (`expires_at`), client countdown display.
  - **Question Display**: Bengali & English statements, equations, options A/B/C/D with minimum 44px touch target.
  - **Interaction**:
    - Select option, clear response, mark for review.
    - Previous/Next question controls.
    - Question palette bottom sheet (indicates: Answered, Not Answered, Marked for Review, Unvisited).
  - **Resilience**:
    - Client-side autosave with dirty queue and optimistic concurrency version tracking.
    - Connection-loss warning badge.
    - Exam state restores seamlessly on page refresh or browser restart.
  - **Submission**:
    - Confirmation modal showing answered vs unanswered counts.
    - Auto-submits immediately when server deadline expires.
- **Results & Analytics**:
  - Final score, accuracy percentage, time taken.
  - Section-wise and subject-wise score breakdown.
  - Question-by-question review with detailed explanations and correct answers (revealed ONLY post-submission).

### 2.2 Admin Application
- **Question Management**: Manual creation and editing of bilingual questions with rich formatting and explanations.
- **Revision History**: Questions follow an immutable revision model (`QuestionRevision`).
- **Exam Configuration**: Bundle questions into sections, define negative marking rules (e.g. 0.25 or 0.33 deduction per wrong answer), time limits, and total marks.
- **AI Extraction Review**: Inspect draft questions parsed by Gemini from PDF/PYQ text, edit options, approve or reject before publishing to question bank.

---

## 3. Non-Functional Requirements
- **Performance**: Initial examination shell loads in < 1.5 seconds on 3G network.
- **Mobile Usability**: Strictly tested against 360px width with no horizontal scroll.
- **Reliability**: Zero data loss for answered questions even during network drops.
- **Integrity**: Answer keys strictly guarded by backend authorization.
