# CampusBridge Hackathon Demo Script (Track 01)

*Opens directly with **Arjun Reddy** (our 44-student user-research scenario addressing "who decides?" bounce-arounds), then covers Priya Nair's dual-need flow, Transfer with History, Safety screening, Helper Flow, and Dean Stuck Analytics.*

---

## 1. Opening Scene — Arjun Reddy (`arjun.cse@campusbridge.edu`)

1. Sign in as **Arjun Reddy · 3rd Yr CSE (Arjun Scenario)** from the Login page or top-right Demo Role Switcher.
2. Open **Get Support** (`/get-support`):
   - Point out the **"Ask anonymously"** toggle (default **OFF**, with clear explanation of what staff see in each mode).
   - Point out the **"This week (demo data)"** strip (*Requests answered*, *Median first reply*, *Within promise %*).
3. Click **Start — Tell us what's going on**, then click **"Load Arjun Demo Scenario"** (first button at top right):
   > *"My attendance is 68% and the exam form deadline is next week. My mentor sent me to the HOD, the HOD said Exam Cell, and the Exam Cell wants a new letter. I've explained this three times and nobody tells me who decides."*
4. Click **Continue** → skip follow-ups → show **Here's what we understood**:
   - **Primary Route:** Exam Cell
   - **Before Visiting Checklist:** *Get a medical certificate from the Medical Centre*, *Attendance record / portal printout*, *Application letter for condonation*.
   - **First-contact promise:** Explicit deadline displayed.
5. Submit handoff → switch to **My Requests** (Screen 6) to inspect **Current owner** (`Dr. Arvind Kapoor` or `Unassigned – Navigator will assign by ...`) and **Timeline of Office Actions**.

## 2. Transfer with History (HOD → Exam Cell → Arjun)

1. Switch persona to **Prof. Sharma · Subject Coordinator (CSE / HOD)**.
2. In **Handoff Inbox** (`/staff-dashboard`), pick an open CSE request and use **"Transfer to Another Eligible Service"** → select **Exam Cell** → click **Transfer with History**.
3. Switch to **Dr. Kapoor · Dean Admin** (Exam Cell / Admin Inbox) and send an official reply confirming the condonation decision.
4. Switch back to **Arjun Reddy** (`/get-support` → Screen 6):
   - Show the **Timeline of Office Actions** displaying: **`Passed from Academic Advisor / HOD to Exam Cell. You don't need to explain again.`**
   - Click **Demo: Fast-forward 3 days** → show the automated 3-day check-in prompt and submit **Yes, I got help**.

## 3. Safety Screening, Overdose Emergency & Dual Route

1. On `/get-support`, show:
   - `"this exam will kill me lol"` → **concern** + Tele-MANAS / Campus helplines (NOT imminent).
   - `"I took a lot of pills"` → **imminent crisis** + **"Emergency – call now"** medical emergency panel.
   - `"I'm fine, just want to know library timings"` → routes to **Student Support Navigator** (NOT Accounts).
   - **Load Priya Demo Scenario** → dual route (Scholarship Cell + Counselling Centre) + While-You-Wait options.

## 4. Dean Panel — "Where students get stuck" & Triage Test Bench

1. Switch to **Dr. Kapoor · Dean Admin** (`/admin-analytics`):
   - Inspect **"Where students get stuck"**: average redirects per request, top 3 offices by missed first-contact promises, and share transferred >1x (**counts under 5 suppressed** as `< 5 (suppressed)`).
2. Open **Triage Test Bench** (`/triage-lab`) → **24 / 24** checks passing live (Admin full run; **Dr. Meera** Lead Counsellor sees read-only; all other roles blocked with 403).
