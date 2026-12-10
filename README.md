# CampusBridge — A Zero-Judgment Student Query & Smart Routing Portal

**Hackathon Track:** Track 1 — Student Triage & Routing  
**Core Promise:** *"CampusBridge doesn't just answer student questions. It understands the problem and finds the right path to resolution."*

CampusBridge is a student-first support, triage, and information portal designed so no student has to guess where to go for help. Students can ask questions in everyday language, hide their identity when topics feel sensitive (`Ask Privately`), get instant answers grounded in approved college documents, or be smart-routed to the right senior mentor, faculty coordinator, accounts officer, hostel office, or licensed counsellor — with full status tracking, SLA auto-escalation, physical office document checklists, and a closed feedback loop.

> **Prototype & Demo Transparency:** This prototype uses a local SQLite database (`campusbridge.db`) pre-seeded with realistic sample college accounts, circulars, study materials, counselling slots, and campus locations alongside a **Grounded Local Triage Engine** (clearly labelled *Demo Mode* in the UI — no external LLM API key is required or claimed). Official college policies are never invented by AI; unmatched policy queries route directly to human staff.

---

## Table of Contents

1. [Tech Stack](#tech-stack)
2. [User Roles, Permissions & Demo Accounts](#user-roles-permissions--demo-accounts)
3. [Implemented Features & Modules](#implemented-features--modules)
4. [Key Hackathon Demo Journeys](#key-hackathon-demo-journeys)
5. [Database Schema (24 SQLite Tables)](#database-schema-24-sqlite-tables)
6. [Project Structure](#project-structure)
7. [API Endpoints Overview](#api-endpoints-overview)
8. [How to Run Locally](#how-to-run-locally)

---

## Tech Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend** | React 18 (`react`, `react-dom`), React Router v7 (`react-router-dom`), Tailwind CSS v3, Vite 6, Lucide React (`lucide-react`), Recharts (`recharts`) |
| **Backend** | Python 3.9+, FastAPI, SQLAlchemy ORM, Pydantic v2, PyJWT, Uvicorn, Python-Multipart |
| **Database** | SQLite (`backend/campusbridge.db`) with 24 normalized tables & foreign-key relationships |
| **Security & Auth** | Salted PBKDF2-HMAC-SHA256 password hashing, JWT Bearer authentication, role-based & department-scoped access guards, strict clinical privacy isolation |

---

## User Roles, Permissions & Demo Accounts

All pre-seeded demo accounts share the password **`password123`**. You can also switch personas instantly using the **1-Click Hackathon Demo Personas** on the sign-in page or the **Switch Demo Role** selector in the top bar.

### 1. Student (`student`)
- **Demo Accounts:**
  - `ananya.cse@campusbridge.edu` — Ananya Reddy (B.Tech CSE · 1st Year, Hostel Resident)
  - `rohan.ece@campusbridge.edu` — Rohan Verma (B.Tech ECE · 2nd Year, Hostel Resident)
  - `priya.cse@campusbridge.edu` — Priya Nair (B.Tech CSE · 2nd Year)
- **What They Can Do:**
  - Ask questions naturally via **AI Conversational Triage** (English, casual Hindi/Telugu phrases, or browser voice input).
  - Submit private or named queries via **Ask Privately**, toggle identity protection, track `Received → Assigned → In Progress → Resolved` status + SLA, reveal identity later if needed, and submit post-resolution feedback + optional consented anonymous experiences.
  - Search/filter **Academic Resources**, preview materials, report missing/outdated materials, and click **"I need this too"** on class requests.
  - Participate in **Ask Seniors**, post anonymously, upvote answers, tag mentors, and report inappropriate posts.
  - Book **Online or In-Person Mental Health Counselling** slots, view **24/7 Walk-In Medical Shift Doctors/Nurses & Ambulance** details, explore the **Campus Map & Faculty Cabins**, tick off **Office Visit Document Checklists**, and register for **Recent Happenings**.

### 2. Senior / Mentor (`mentor`)
- **Demo Accounts:**
  - `vikram.mentor@campusbridge.edu` — Vikram Aditya (4th Year CSE, Academic Council & CSE Mentor)
  - `sneha.council@campusbridge.edu` — Sneha Kulkarni (3rd Year ECE, Hostel & Cultural Representative)
- **What They Can Do:**
  - Shares the **exact same dashboard and modules as normal students** (does *not* access official department staff inboxes).
  - Receives notifications and sees a dedicated **"Questions Tagged to You"** dashboard panel plus a **"Tagged to Me"** tab inside **Ask Seniors**.
  - Provides **Senior Mentor Guidance** replies and can **Promote / Unpin** helpful discussions to **Campus FAQ**.

### 3. Faculty / Department Staff (`staff` — Academic & Hostel)
- **Demo Accounts:**
  - `prof.sharma@campusbridge.edu` — Prof. Rajesh Sharma (Subject Coordinator · CSE Dept)
  - `hostel.warden@campusbridge.edu` — Kavitha Rao (Chief Hostel Warden · Hostel Admin)
- **Access & Privacy Boundaries:**
  - Does **not** see student-only submission tools (*AI Triage Assistant*, *Ask Privately*), private student peer spaces (*Ask Seniors*, *Student Voices*), confidential wellbeing (*Wellbeing & Medical*), or campus-wide *Insights & Moderation*.
- **What They Can Do:**
  - Manage **Smart Routing Inbox** scoped to their department (view AI summaries, update status, send official responses, run SLA escalation checks, or simulate SLA timeout).
  - **Academic Faculty (`CSE`):** View & fulfill **Missing Material Requests** (notifying every waiting student in one click), upload new department documents, update/replace outdated documents, and remove obsolete files.
  - Publish new workshops/competitions/announcements and open/close registrations in **Manage Happenings**.
  - Manage **Office Visit Document Checklists** for their building/office on **Campus Map**.

### 4. Accounts & Fees Officer (`staff` with `ACCOUNTS` department)
- **Demo Account:**
  - `accounts.officer@campusbridge.edu` — Suresh Menon (Senior Accounts & Scholarship Officer)
- **Access & Privacy Boundaries:**
  - Strictly scoped to fee & scholarship workflows — does **not** see *Manage Materials*, *Deadlines & Events*, *Insights & Moderation*, *Ask Seniors*, or *Wellbeing & Medical*.
- **What They Can Do:**
  - Answer fee, reimbursement, waiver, and scholarship queries in the **Fee & Scholarship Inbox** (with anonymous student identity protected unless revealed, plus 1-click official circular attachment chips).
  - Access the dedicated **Fees, Scholarships & Circulars Desk** (`/accounts-desk`) to **publish, update, or remove** official fee & scholarship circulars (immediately cited live by the student AI Triage Assistant & search).
  - **Broadcast proactive student notifications** using quick templates (*Scholarship Renewal & Biometric Verification*, *Semester Fee Deadline & Reimbursement Hold*, *Fee Installment / Concession Desk*) or custom alerts, and manage `ACC` counter document checklists.

### 5. Counsellor (`counsellor`)
- **Demo Account:**
  - `dr.meera@campusbridge.edu` — Dr. Meera Krishnan (Lead Campus Psychologist & Counsellor)
- **Access & Privacy Boundaries:**
  - Role is strictly **Counsellor** (General Medical & First-Aid is excluded from their workspace).
  - Clinical isolation: **Only Counsellors** can view `mental_health` tickets, counselling bookings, and student session case records (`403 Forbidden` for students, faculty, accounts, and administrators).
- **What They Can Do:**
  - Handle confidential mental health queries in the **Confidential Care Inbox**.
  - Confirm or complete **Online / In-Person Counselling Slots** and **Open New Counselling Slots** when demand grows.
  - Maintain longitudinal **Student Case Tracker & Care Plans** (`counselling_sessions` — recording *why* the student came, clinical observations, prescribed care plan / coping guidance / referral, follow-up plan, and `Low`/`Moderate`/`High` risk level for continuity of diagnosis).
  - View **Mental Health Insights & Moderation** (presenting concerns breakdown, risk distribution, online vs. in-person mode preference, and Student Voices moderation).

### 6. Administrator (`admin`)
- **Demo Account:**
  - `dean.admin@campusbridge.edu` — Dr. Arvind Kapoor (Dean of Student Affairs & Admin)
- **Access & Privacy Boundaries:**
  - Oversees non-clinical campus operations and aggregated service health; **blocked** from accessing private mental health/medical tickets and counsellor clinical session records.
- **What They Can Do:**
  - View **Insights & Moderation** (`/admin-analytics`): Recharts analytics for queries by category, status pipeline, feedback breakdown, and privacy-protected aggregated counselling capacity vs. demand.
  - Monitor the **SLA Auto-Escalation Monitor** for overdue ignored tickets across departments and trigger an **Escalation Sweep**.
  - Moderate consented **Anonymous Student Voices** (`Approve` / `Hide`).
  - Manage general admin tickets, study materials, fee circulars, campus events, and office checklists.

---

## Implemented Features & Modules

1. **Multi-Level Smart Triage & Conversational AI Assistant (`AssistantPage.jsx`, `triage.py`)**
   - 4-level non-rigid routing: **Level 1** Self-Service (cited official circulars), **Level 2** Peer Support (Senior FAQs), **Level 3** Official Department Routing, **Level 4** Urgent / Confidential Care (bypasses queues).
   - Accepts casual wording, spelling variations, common Telugu/Hindi campus phrases (`fees katte last date entha`, `scholarship paisa kab aayega`, `missing hai`, `kavali`, `bukhar`), and browser Web Speech API voice input.
   - Asks a short clarifying question on vague prompts and attaches matching **Official Sources**, **Academic Resources**, **Peer FAQs**, and **Office Visit Document Checklists**.

2. **Ask Privately & Query Status Tracker (`AskPrivatelyPage.jsx`, `queries.py`)**
   - Prominent **Hide My Identity (Ask Privately)** toggle with clear anonymity explanation (`Campus Member #CB-XXXX`) and optional **Reveal Identity for Follow-up** action.
   - Live status timeline (`Received → Assigned → In Progress → Resolved`), threaded conversation, and SLA countdown indicator.

3. **SLA Auto-Escalation Engine (`queries.py`, `admin.py`)**
   - Priority-based SLAs: **Urgent (4h)**, **High (24h)**, **Normal (48h)**.
   - Unresponded tickets exceeding their SLA automatically upgrade priority, flag `SLA Escalated`, record an `escalation_reason`, notify student/staff/admin (while keeping clinical tickets confidential), and surface in the **Admin SLA Monitor** and top of the **Staff Inbox**.
   - Includes a pre-seeded 36-hour overdue ticket (`CB-2026-106`) and a 1-click **`Demo: Simulate SLA Timeout`** control for live demonstrations.

4. **Academic Resources & Shared Class Demand (`ResourcesPage.jsx`, `resources.py`)**
   - Students filter Notes, Lab Manuals, Question Banks, Syllabi, and PDFs by department, year, semester, and type; preview contents; report missing/outdated files; and vote **"I need this too"** so everyone gets notified automatically when fulfilled.
   - Faculty get a focused **Manage Study Materials** workspace scoped to their department to fulfill requests, upload new documents, or edit/replace outdated ones.

5. **Fees, Scholarships & Circulars Desk (`AccountsCircularsPage.jsx`, `accounts.py`)**
   - Accounts & Fees Officer publishes/updates/removes fee and scholarship circulars (synced live with student AI Triage) and broadcasts targeted scholarship/fee alerts to students.

6. **Ask Seniors Community & Council Directory (`CommunityPage.jsx`, `community.py`)**
   - Discussion forum with anonymous posting, mentor tagging, upvotes, reporting, FAQ promotion, a **Student Council & Mentors Directory**, and visual separation between **Peer / Mentor Guidance** and **Official College Info**.

7. **Wellbeing & Medical Support (`WellbeingPage.jsx`, `wellbeing.py`)**
   - Permanent **Urgent Human Support & Emergency Banner** (24/7 Campus Crisis Ext. 5555, Medical Emergency Ext. 4444, Tele-MANAS 14416) bypassing queues.
   - **Mental Health Counselling:** Online/In-Person slot booking for students + Counsellor **Slot Creator** & **Student Case Tracker / Prescribed Care Plans**.
   - **General Medical & First-Aid (Student View):** Walk-in **On-Duty Shift Doctors & Nurses Roster** and **24/7 Campus Ambulance Service** details (driver name, phone, vehicle number, pickup bay) with no slot booking required.

8. **Interactive Campus Map, Office Checklists & Faculty Cabins (`CampusMapPage.jsx`, `campus.py`)**
   - Clickable SVG campus map with walking directions, opening hours, extensions, and searchable **Faculty & Official Cabin Directory** (`AB-204`, `W-102`, `ACC-02`, etc.).
   - Interactive **Office Checklists** showing required documents before physical visits (tickable by students, editable by staff/accounts/counsellor/admin, and auto-attached in AI Triage & Ask Privately).

9. **Recent Happenings (`EventsPage.jsx`, `events.py`)**
   - Filterable Workshops, Competitions, Club Activities, and Official Deadlines with 1-click student registration and Faculty/Admin controls to publish events and open/close registrations.

10. **Feedback, Moderated Student Voices & Admin Analytics (`ExperiencesPage.jsx`, `AdminAnalyticsPage.jsx`, `feedback.py`, `admin.py`)**
    - Post-resolution feedback (`Resolved` / `Partially Resolved` / `Unresolved`, 1–5 rating, optional consented anonymous story), Recharts dashboards, SLA escalation monitor, and experience moderation queue.

---

## Key Hackathon Demo Journeys

| Journey | Flow to Demonstrate |
| :--- | :--- |
| **1. Academic Missing Material** | Student asks AI Triage about missing notes → clicks **Request Missing Material** → another student/mentor clicks **I need this too** → `Prof. Sharma` uploads the document in **Manage Materials** → all requesting students receive a persistent notification. |
| **2. Anonymous Fee Query & Feedback** | Student submits via **Ask Privately** (`Hide My Identity` ON) → AI routes to **Accounts & Fees** (`CB-2026-XXX`) → `Suresh Menon` sees protected member ID, attaches circular & replies → Student marks **Resolved**, rates 5 stars, and optionally shares an anonymous story. |
| **3. Fresher Support & Mentor Tag** | Fresher posts anonymously in **Ask Seniors** tagging `@Vikram Aditya` → Mentor sees it in **Questions Tagged to You**, replies with **Senior Mentor Guidance**, student upvotes, and Mentor promotes it to **Campus FAQ**. |
| **4. Counselling & Case Continuity** | Student books an online counselling slot in **Wellbeing** → `Dr. Meera` confirms, completes & logs a confidential **Care Plan** in **Student Case Tracker** → reflected in **Mental Health Insights** (invisible to Admin/Faculty). |
| **5. Event Registration** | Faculty publishes or opens an event in **Manage Happenings** → Student registers in **Recent Happenings** → seat counter & notification update immediately. |
| **6. SLA Auto-Escalation & Office Checklists** | Open **Admin Insights** to see pre-seeded `CB-2026-106` auto-escalated, or click **`Demo: Simulate SLA Timeout`** in Staff Inbox; visit **Campus Map** or ask AI Triage about a *bonafide certificate* to use tickable **Office Checklists**. |

---

## Database Schema (24 SQLite Tables)

`roles` · `departments` · `users` · `student_profiles` · `query_categories` · `queries` · `query_responses` · `academic_resources` · `material_requests` · `material_request_demands` · `community_posts` · `comments` · `votes` · `appointments` · `counselling_sessions` · `events` · `event_registrations` · `notifications` · `feedback` · `anonymous_experiences` · `knowledge_docs` · `campus_locations` · `faculty_cabins` · `office_checklists`

---

## Project Structure

```text
campusbridge/
├── README.md
├── run_dev.sh
├── backend/
│   ├── campusbridge.db
│   ├── init_db.py                  # Standalone SQLite init & --reset seed script
│   ├── requirements.txt
│   └── app/
│       ├── main.py                 # FastAPI entrypoint, CORS & startup seeding
│       ├── database.py             # SQLAlchemy engine & SessionLocal
│       ├── models.py               # 24 SQLite ORM models
│       ├── schemas.py              # Pydantic request/response schemas
│       ├── auth.py                 # PBKDF2 hashing, PyJWT auth & role guards
│       ├── triage.py               # Grounded local Track 1 smart triage engine
│       ├── seed.py                 # Sample accounts, circulars, checklists & demo data
│       └── routers/
│           ├── auth.py             # Login, register, demo-login, /me
│           ├── queries.py          # Ask Privately, routing inbox, SLA auto-escalation
│           ├── assistant.py        # Conversational AI triage & knowledge docs
│           ├── resources.py        # Study resources, missing requests & shared demand
│           ├── accounts.py         # Fee/scholarship circulars CRUD & student broadcasts
│           ├── community.py        # Ask Seniors posts, comments, upvotes, FAQs, mentors
│           ├── wellbeing.py        # Counselling slots, medical duty roster & caseload
│           ├── campus.py           # Campus SVG map, faculty cabins & office checklists
│           ├── events.py           # Recent Happenings & event management
│           ├── feedback.py         # Post-query feedback & experience moderation
│           ├── notifications.py    # Persistent user notifications
│           └── admin.py            # Aggregated Recharts analytics & SLA monitor
└── frontend/
    ├── index.html
    ├── package.json
    ├── tailwind.config.js
    ├── vite.config.js              # Proxies /api -> http://127.0.0.1:8000
    └── src/
        ├── App.jsx                 # Role-guarded routes
        ├── main.jsx
        ├── index.css
        ├── api/client.js           # Fetch API wrapper with Bearer JWT
        ├── context/AuthContext.jsx # Auth state, demo role switcher & toast/notifications
        ├── components/
        │   ├── Layout.jsx          # Role-tailored sidebar, demo switcher & notifications
        │   └── StatusBadge.jsx     # Priority, status & triage level badges
        └── pages/
            ├── LoginPage.jsx
            ├── DashboardPage.jsx
            ├── AssistantPage.jsx
            ├── AskPrivatelyPage.jsx
            ├── ResourcesPage.jsx
            ├── AccountsCircularsPage.jsx
            ├── CommunityPage.jsx
            ├── WellbeingPage.jsx
            ├── CampusMapPage.jsx
            ├── EventsPage.jsx
            ├── ExperiencesPage.jsx
            ├── StaffDashboardPage.jsx
            └── AdminAnalyticsPage.jsx
```

---

## API Endpoints Overview

- **`/api/auth`** — `POST /login`, `POST /demo-login`, `POST /register`, `GET /me`, `GET /demo-accounts`
- **`/api/assistant`** — `POST /chat`, `GET /knowledge`
- **`/api/queries`** — `GET /categories`, `POST /`, `GET /mine`, `GET /inbox`, `PATCH /{id}/status`, `POST /{id}/responses`, `POST /{id}/reveal-identity`, `POST /run-escalation-check`, `POST /{id}/simulate-overdue`
- **`/api/resources`** — `GET /`, `POST /`, `PATCH /{id}`, `DELETE /{id}`, `POST /{id}/download`, `GET /requests`, `POST /requests`, `POST /requests/{id}/need-too`, `POST /requests/{id}/fulfill`
- **`/api/accounts`** — `GET /circulars`, `POST /circulars`, `PATCH /circulars/{id}`, `DELETE /circulars/{id}`, `POST /notify-students`, `GET /broadcasts`
- **`/api/community`** — `GET /posts`, `POST /posts`, `POST /posts/{id}/comments`, `POST /vote/{type}/{id}`, `POST /posts/{id}/promote-faq`, `POST /posts/{id}/report`, `GET /mentors`
- **`/api/wellbeing`** — `GET /info`, `GET /slots`, `POST /slots/{id}/book`, `PATCH /slots/{id}/status`, `POST /slots/{id}/feedback`, `GET /counsellor/caseload`, `POST /counsellor/sessions`, `POST /counsellor/slots`, `GET /counsellor/insights`
- **`/api/campus`** — `GET /locations`, `GET /cabins`, `GET /checklists`, `POST /checklists`, `PATCH /checklists/{id}`, `DELETE /checklists/{id}`
- **`/api/events`** — `GET /`, `POST /`, `PATCH /{id}/status`, `POST /{id}/register`
- **`/api/feedback`** — `POST /queries/{id}`, `GET /experiences`, `GET /experiences/all`, `PATCH /experiences/{id}`
- **`/api/notifications`** — `GET /`, `POST /{id}/read`, `POST /read-all`
- **`/api/admin`** — `GET /analytics`

---

## How to Run Locally

### Option A: Run Backend & Frontend in Separate Terminals (Recommended)

**Terminal 1 — Backend (FastAPI + SQLite):**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python init_db.py
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
- Backend API: `http://127.0.0.1:8000`
- Interactive Swagger Docs: `http://127.0.0.1:8000/docs`

*(To reset the SQLite database back to fresh demo data anytime, run `python init_db.py --reset` inside `backend/` with `.venv` activated.)*

**Terminal 2 — Frontend (React + Vite):**
```bash
cd frontend
npm install
npm run dev
```
- Application URL: `http://127.0.0.1:5173`

### Option B: One-Command Dev Launcher
From the project root:
```bash
chmod +x run_dev.sh
./run_dev.sh
```
