import json
from datetime import datetime, timedelta
from sqlalchemy.orm import Session

from .auth import hash_password
from .database import Base, SessionLocal, engine
from .models import (
    AcademicResource,
    AnonymousExperience,
    Appointment,
    CampusLocation,
    Comment,
    CommunityPost,
    CounsellingSession,
    Department,
    Event,
    EventRegistration,
    FacultyCabin,
    Feedback,
    KnowledgeDoc,
    MaterialRequest,
    MaterialRequestDemand,
    Notification,
    OfficeChecklist,
    Query,
    QueryCategory,
    QueryResponse,
    Role,
    StudentProfile,
    SupportService,
    User,
    Vote,
)
from .routers.queries import compute_first_contact_promise, generate_ticket_alias


def seed_database(force_reset: bool = False):
    if force_reset:
        Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    db: Session = SessionLocal()
    try:
        if db.query(Role).count() > 0 and not force_reset:
            return

        # 1. Roles
        roles = {
            "student": Role(name="student", display_name="Student", description="Ask questions, track queries, access resources & wellbeing."),
            "mentor": Role(name="mentor", display_name="Senior / Mentor", description="Guide juniors, answer tagged community doubts, promote FAQs."),
            "staff": Role(name="staff", display_name="Faculty / Dept Staff", description="Handle routed department queries and upload requested materials."),
            "counsellor": Role(name="counsellor", display_name="Counsellor", description="Manage confidential counselling appointments, student care plans & mental health support."),
            "admin": Role(name="admin", display_name="Administrator", description="Oversee campus support health, analytics, and experience moderation."),
        }
        db.add_all(roles.values())
        db.flush()

        # 2. Departments
        depts = {
            "CSE": Department(code="CSE", name="Academic & CSE Department", category_scope="academics", contact_email="cse.hod@campusbridge.edu", office_location="Academic Block A, 2nd Floor (AB-201)", opening_hours="9:00 AM – 5:00 PM"),
            "ACCOUNTS": Department(code="ACCOUNTS", name="Accounts & Fees Office", category_scope="fees", contact_email="accounts@campusbridge.edu", office_location="Admin Wing, Ground Floor Counter 1–3", opening_hours="9:30 AM – 4:30 PM (Mon–Sat)"),
            "HOSTEL": Department(code="HOSTEL", name="Hostel Administration", category_scope="hostel", contact_email="hostel@campusbridge.edu", office_location="Hostel Block B, Warden Office", opening_hours="8:00 AM – 8:00 PM"),
            "ADMIN": Department(code="ADMIN", name="General Administration & Registrar", category_scope="administration", contact_email="admin@campusbridge.edu", office_location="Admin Block, Room ADM-101", opening_hours="9:30 AM – 5:00 PM"),
            "WELLBEING": Department(code="WELLBEING", name="Counselling & Wellness Centre", category_scope="mental_health", contact_email="counselling@campusbridge.edu", office_location="Wellness Block, Room W-102", opening_hours="9:30 AM – 6:00 PM (24/7 Helpline)"),
            "ANTI_RAGGING": Department(code="ANTI_RAGGING", name="Anti-Ragging & Internal Complaints Cell", category_scope="safety_conduct", contact_email="icc@campusbridge.edu", office_location="Admin Block, Confidential Room ADM-108", opening_hours="9:00 AM – 6:00 PM (24/7 National Helpline)"),
            "STUDENT_SUPPORT": Department(code="STUDENT_SUPPORT", name="Student Support Navigator Desk", category_scope="navigator", contact_email="navigator@campusbridge.edu", office_location="Admin Block Ground Foyer Desk", opening_hours="Mon–Sat · 9:00 AM – 6:00 PM"),
        }
        db.add_all(depts.values())
        db.flush()

        # 3. Users (covering all roles + dept contacts)
        pw = hash_password("password123")
        ananya = User(email="ananya.cse@campusbridge.edu", password_hash=pw, full_name="Ananya Reddy", anon_alias="Campus Member #CB-1042", role_id=roles["student"].id, designation="B.Tech CSE · 1st Year", phone="+91-98450-12002", avatar_color="#0D9488")
        rohan = User(email="rohan.ece@campusbridge.edu", password_hash=pw, full_name="Rohan Verma", anon_alias="Campus Member #CB-1089", role_id=roles["student"].id, designation="B.Tech ECE · 2nd Year", phone="+91-98450-12003", avatar_color="#0284C7")
        priya = User(email="priya.cse@campusbridge.edu", password_hash=pw, full_name="Priya Nair", anon_alias="Campus Member #CB-1104", role_id=roles["student"].id, designation="B.Tech CSE · 2nd Year", phone="+91-98450-12001", avatar_color="#7C3AED")
        arjun = User(email="arjun.cse@campusbridge.edu", password_hash=pw, full_name="Arjun Reddy", anon_alias="Campus Member #CB-1121", role_id=roles["student"].id, designation="B.Tech CSE · 3rd Year", phone="+91-98450-12005", avatar_color="#2563EB")

        vikram = User(email="vikram.mentor@campusbridge.edu", password_hash=pw, full_name="Vikram Aditya", anon_alias="Senior Mentor #CB-2011", role_id=roles["mentor"].id, department_id=depts["CSE"].id, designation="Student Mentor & Academic Council Lead", phone="+91-98450-12004", avatar_color="#0F766E")
        sneha_rep = User(email="sneha.council@campusbridge.edu", password_hash=pw, full_name="Sneha Kulkarni", anon_alias="Council Rep #CB-2019", role_id=roles["mentor"].id, department_id=depts["HOSTEL"].id, designation="Hostel & Welfare Student Representative", avatar_color="#D97706")

        prof_sharma = User(email="prof.sharma@campusbridge.edu", password_hash=pw, full_name="Prof. Rajesh Sharma", anon_alias="Faculty #CB-3001", role_id=roles["staff"].id, department_id=depts["CSE"].id, designation="Subject Coordinator · CSE Dept", avatar_color="#0F2942")
        accounts_off = User(email="accounts.officer@campusbridge.edu", password_hash=pw, full_name="Suresh Menon", anon_alias="Accounts #CB-3004", role_id=roles["staff"].id, department_id=depts["ACCOUNTS"].id, designation="Senior Accounts & Scholarship Officer", avatar_color="#1E4D7B")
        warden = User(email="hostel.warden@campusbridge.edu", password_hash=pw, full_name="Kavitha Rao", anon_alias="Hostel #CB-3008", role_id=roles["staff"].id, department_id=depts["HOSTEL"].id, designation="Chief Hostel Warden", avatar_color="#0369A1")
        icc_officer = User(email="icc.officer@campusbridge.edu", password_hash=pw, full_name="Prof. Nandini Rao", anon_alias="ICC #CB-3012", role_id=roles["staff"].id, department_id=depts["ANTI_RAGGING"].id, designation="Anti-Ragging & ICC Presiding Officer", avatar_color="#B91C1C")
        navigator_staff = User(email="navigator@campusbridge.edu", password_hash=pw, full_name="Asha Menon", anon_alias="Navigator #CB-3015", role_id=roles["staff"].id, department_id=depts["STUDENT_SUPPORT"].id, designation="Student Support Navigator", phone="Ext. 1010 (Demo)", avatar_color="#0D9488")

        dr_meera = User(email="dr.meera@campusbridge.edu", password_hash=pw, full_name="Dr. Meera Krishnan", anon_alias="Counsellor #CB-4001", role_id=roles["counsellor"].id, department_id=depts["WELLBEING"].id, designation="Lead Campus Psychologist & Counsellor", is_lead_counsellor=True, avatar_color="#0D9488")
        dr_arjun = User(email="arjun.counsellor@campusbridge.edu", password_hash=pw, full_name="Dr. Arjun Verma", anon_alias="Counsellor #CB-4003", role_id=roles["counsellor"].id, department_id=depts["WELLBEING"].id, designation="Campus Counsellor", is_lead_counsellor=False, avatar_color="#0369A1")

        dean_admin = User(email="dean.admin@campusbridge.edu", password_hash=pw, full_name="Dr. Arvind Kapoor", anon_alias="Admin #CB-5001", role_id=roles["admin"].id, department_id=depts["ADMIN"].id, designation="Dean of Student Affairs & Admin", avatar_color="#0F2942")

        all_users = [ananya, rohan, priya, arjun, vikram, sneha_rep, prof_sharma, accounts_off, warden, icc_officer, navigator_staff, dr_meera, dr_arjun, dean_admin]
        db.add_all(all_users)
        db.flush()

        # 4. Student & Mentor Profiles
        db.add_all([
            StudentProfile(user_id=ananya.id, roll_number="26CSE1042", branch="CSE", year=1, semester=1, hostel_resident=True),
            StudentProfile(user_id=rohan.id, roll_number="25ECE1089", branch="ECE", year=2, semester=3, hostel_resident=True),
            StudentProfile(user_id=priya.id, roll_number="25CSE1104", branch="CSE", year=2, semester=4, hostel_resident=False),
            StudentProfile(user_id=arjun.id, roll_number="24CSE3021", branch="CSE", year=3, semester=5, hostel_resident=False),
            StudentProfile(user_id=vikram.id, roll_number="23CSE2011", branch="CSE", year=4, semester=7, hostel_resident=True, is_council_member=True, council_role="Academic Council & CSE Mentor", mentor_bio="4th Year CSE. Happy to help freshers with DSA, lab exams, hackathons & academic survival tips.", helpful_points=142),
            StudentProfile(user_id=sneha_rep.id, roll_number="24ECE2019", branch="ECE", year=3, semester=5, hostel_resident=True, is_council_member=True, council_role="Hostel & Cultural Representative", mentor_bio="3rd Year ECE. Reach out for hostel mess, outpass queries, club signups, and campus orientation.", helpful_points=98),
        ])

        # 5. Query Categories
        cats = {
            "academics": QueryCategory(slug="academics", name="Academics & Materials", description="Syllabus, notes, lab manuals, exam schedules, attendance & subject doubts.", default_department_id=depts["CSE"].id, is_sensitive=False),
            "fees": QueryCategory(slug="fees", name="Accounts & Fees", description="Tuition fees, fee receipts, reimbursement, concessions & dues.", default_department_id=depts["ACCOUNTS"].id, is_sensitive=True),
            "scholarships": QueryCategory(slug="scholarships", name="Scholarships & Financial Aid", description="State ePass, NSP merit scholarships, fee waivers & verification.", default_department_id=depts["ACCOUNTS"].id, is_sensitive=True),
            "hostel": QueryCategory(slug="hostel", name="Hostel & Mess", description="Hostel room maintenance, outpass, Wi-Fi, mess & residential concerns.", default_department_id=depts["HOSTEL"].id, is_sensitive=False),
            "administration": QueryCategory(slug="administration", name="General Administration", description="Bonafide certificates, ID cards, hall tickets, transcripts & office processes.", default_department_id=depts["ADMIN"].id, is_sensitive=False),
            "mental_health": QueryCategory(slug="mental_health", name="Mental Health & Counselling", description="Confidential emotional support, stress, anxiety & counselling requests.", default_department_id=depts["WELLBEING"].id, is_sensitive=True),
            "safety_conduct": QueryCategory(slug="safety_conduct", name="Safety, Ragging & Harassment", description="Confidential reporting to the Anti-Ragging & Internal Complaints Committee.", default_department_id=depts["ANTI_RAGGING"].id, is_sensitive=True),
            "navigator": QueryCategory(slug="navigator", name="Student Support Navigator", description="Direct human triage & guidance from the Student Support Navigator Desk.", default_department_id=depts["STUDENT_SUPPORT"].id, is_sensitive=True),
        }
        db.add_all(cats.values())
        db.flush()

        # 5b. Track 01 Support Map (13 grounded campus services)
        counselling_interim = json.dumps([
            {"title": "Same-Day Wellness Drop-In Hour", "timing": "Today · 4:00 PM – 5:30 PM", "location": "Wellness Room W-102 (Walk-in)", "kind": "drop_in"},
            {"title": "Peer Mentor Check-In Tonight", "timing": "Tonight · 8:00 PM – 9:30 PM", "location": "Central Library Lounge / Online", "kind": "peer_mentor"},
            {"title": "Stress-Free Exam Prep & Sleep Workshop", "timing": "This Week · Dec 14, 3:30 PM", "location": "Seminar Hall B", "kind": "workshop"},
            {"title": "Campus Guided Grounding & Sleep Hygiene Card", "timing": "Available immediately", "location": "CampusBridge Self-Help Guide", "kind": "self_help"},
        ])
        scholarship_interim = json.dumps([
            {"title": "Provisional Late-Fine Exemption Request", "timing": "Processed within 24 hours", "location": "Accounts Counter 2 (Demo Ext. 1120)", "kind": "drop_in"},
            {"title": "ePass Document Verification Checklist", "timing": "Available immediately", "location": "Campus Map → Accounts Wing", "kind": "self_help"},
        ])

        svcs = {
            "counselling_centre": SupportService(slug="counselling_centre", name="Campus Counselling Centre", who_it_is_for="Students dealing with stress, anxiety, sleep trouble, homesickness, or overwhelm.", how_to_access="Book a confidential online or in-person slot, or request a callback.", hours="Mon–Sat · 9:30 AM – 6:00 PM", typical_wait_days=14, current_wait_days=14, referral_needed=False, contact_channel="Ext. 5550 · counselling@campusbridge.edu (Demo)", location="Wellness Block, Room W-102 (Private Entrance)", is_crisis=False, languages="English, Hindi, Telugu", department_code="WELLBEING", interim_options=counselling_interim),
            "crisis_line_24x7": SupportService(slug="crisis_line_24x7", name="24/7 Crisis & Immediate Wellbeing Line", who_it_is_for="Anyone in immediate emotional distress, self-harm risk, or urgent crisis.", how_to_access="Call directly anytime or press Request a Callback Today.", hours="24/7 Everyday (No Queue)", typical_wait_days=0, current_wait_days=0, referral_needed=False, contact_channel="Tele-MANAS: 14416 / 1-800-891-4416 · Campus Demo: Ext. 5555", location="Immediate Phone / Wellness Block W-102", is_crisis=True, languages="English, Hindi, Telugu", department_code="WELLBEING", access_type="direct", out_of_hours_alternative="Available 24/7 every day.", interim_options="[]"),
            "medical_centre": SupportService(slug="medical_centre", name="Campus Medical Centre", who_it_is_for="Physical illness, fever, injury, first-aid, ambulance, and medical fitness certificates.", how_to_access="Direct care — walk in or call directly (no online ticket needed).", hours="Doctor OP 9:00 AM – 7:00 PM · 24/7 Nurse & Ambulance", typical_wait_days=0, current_wait_days=0, referral_needed=False, contact_channel="Ext. 4444 · +91-98450-11223 (Demo)", location="East Wing, Ground Floor (Cabin MED-01)", is_crisis=True, languages="English, Hindi, Telugu", department_code=None, access_type="direct", out_of_hours_alternative="After 7 PM Doctor OP hours: Call 24/7 Campus Nurse & Ambulance (Ext. 4444 / +91-98450-99108 Demo) at East Wing Emergency Bay.", interim_options="[]"),
            "scholarship_cell": SupportService(slug="scholarship_cell", name="Scholarship Cell", who_it_is_for="State ePass, NSP, merit scholarships, fee reimbursements, and provisional holds.", how_to_access="Submit a private query or visit Counter 3 with verification docs.", hours="Mon–Sat · 9:30 AM – 4:30 PM", typical_wait_days=3, current_wait_days=4, referral_needed=False, contact_channel="Counter 3 · Ext. 1122 · accounts@campusbridge.edu (Demo)", location="Admin Wing Ground Floor, Counter 3", is_crisis=False, languages="English, Hindi, Telugu", department_code="ACCOUNTS", interim_options=scholarship_interim),
            "accounts_fees": SupportService(slug="accounts_fees", name="Accounts and Fees Office", who_it_is_for="Tuition receipts, installments, fee waivers, challans, and late-fine holds.", how_to_access="Submit via CampusBridge or visit Counters 1–2.", hours="Mon–Sat · 9:30 AM – 4:30 PM", typical_wait_days=1, current_wait_days=1, referral_needed=False, contact_channel="Ext. 1120 · accounts@campusbridge.edu (Demo)", location="Admin Wing Ground Floor, Counters 1–2", is_crisis=False, languages="English, Hindi, Telugu", department_code="ACCOUNTS", interim_options="[]"),
            "hostel_office": SupportService(slug="hostel_office", name="Hostel Office", who_it_is_for="Room maintenance, Wi-Fi, mess issues, outpasses, and hostel fee extensions.", how_to_access="Message Warden Desk or visit Block B Ground Floor.", hours="Daily · 8:00 AM – 8:00 PM", typical_wait_days=1, current_wait_days=1, referral_needed=False, contact_channel="Ext. 3100 · hostel@campusbridge.edu (Demo)", location="Hostel Block B, Warden Office (HST-B01)", is_crisis=False, languages="English, Hindi, Telugu", department_code="HOSTEL", interim_options="[]"),
            "academic_advisor": SupportService(slug="academic_advisor", name="Academic Advisor / HOD", who_it_is_for="Assignment extensions, study materials, attendance concerns, and course guidance.", how_to_access="Message your department advisor or visit during cabin hours.", hours="Mon–Sat · 9:00 AM – 5:00 PM", typical_wait_days=1, current_wait_days=2, referral_needed=False, contact_channel="Ext. 2100 · cse.hod@campusbridge.edu (Demo)", location="Main Academic Block, 2nd Floor (AB-204)", is_crisis=False, languages="English, Hindi, Telugu", department_code="CSE", interim_options="[]"),
            "exam_cell": SupportService(slug="exam_cell", name="Exam Cell", who_it_is_for="Hall tickets, exam schedules, revaluation, transcripts, and grade cards.", how_to_access="Submit an online request or visit Admin Exam Desk.", hours="Mon–Sat · 9:30 AM – 5:00 PM", typical_wait_days=2, current_wait_days=2, referral_needed=False, contact_channel="Ext. 1050 · admin@campusbridge.edu (Demo)", location="Admin Block, Room ADM-103", is_crisis=False, languages="English, Hindi, Telugu", department_code="ADMIN", interim_options="[]"),
            "anti_ragging_icc": SupportService(slug="anti_ragging_icc", name="Anti-Ragging / Internal Complaints Committee", who_it_is_for="Ragging, bullying, sexual harassment, stalking, or inappropriate conduct.", how_to_access="Confidential report routed strictly to ICC — never visible to peers.", hours="Mon–Sat · 9:00 AM – 6:00 PM (24/7 National Helpline)", typical_wait_days=0, current_wait_days=0, referral_needed=False, contact_channel="National Anti-Ragging Helpline: 1800-180-5522 · Campus ICC Demo: Ext. 1088", location="Admin Block, Confidential Room ADM-108", is_crisis=True, languages="English, Hindi, Telugu", department_code="ANTI_RAGGING", interim_options="[]"),
            "disability_support": SupportService(slug="disability_support", name="Disability & Accessibility Support", who_it_is_for="Exam scribes, extra time, assistive tools, and classroom accommodations.", how_to_access="Request confidentially; no public disclosure required.", hours="Mon–Sat · 9:30 AM – 5:00 PM", typical_wait_days=2, current_wait_days=2, referral_needed=False, contact_channel="Ext. 1025 · admin@campusbridge.edu (Demo)", location="Admin Block, Room ADM-105", is_crisis=False, languages="English, Hindi, Telugu", department_code="ADMIN", interim_options="[]"),
            "peer_mentors": SupportService(slug="peer_mentors", name="Peer Mentors", who_it_is_for="Fresher orientation, exam prep tips, clubs, and everyday campus navigation.", how_to_access="Ask Seniors forum or evening mentor drop-in.", hours="Evenings · 6:00 PM – 9:30 PM", typical_wait_days=0, current_wait_days=0, referral_needed=False, contact_channel="Ask Seniors · vikram.mentor@campusbridge.edu (Demo)", location="Central Library Lounge / Online", is_crisis=False, languages="English, Hindi, Telugu", department_code="CSE", interim_options="[]"),
            "student_welfare_dean": SupportService(slug="student_welfare_dean", name="Student Welfare Dean", who_it_is_for="Complex multi-office issues, emergency welfare coordination, and third-party peer concerns.", how_to_access="Direct escalation or confidential office visit.", hours="Mon–Sat · 10:00 AM – 5:00 PM", typical_wait_days=1, current_wait_days=1, referral_needed=False, contact_channel="Ext. 1001 · dean.admin@campusbridge.edu (Demo)", location="Admin Block, Room ADM-101", is_crisis=False, languages="English, Hindi, Telugu", department_code="ADMIN", interim_options="[]"),
            "support_navigator": SupportService(slug="support_navigator", name="Student Support Navigator", who_it_is_for="When you aren't sure which office handles your concern — a real person helps you sort it out once.", how_to_access="Open /support-navigator and choose In-app chat, Callback, or Walk-in desk.", hours="Mon–Sat · 9:00 AM – 6:00 PM", typical_wait_days=1, current_wait_days=1, referral_needed=False, contact_channel="Ext. 1010 · navigator@campusbridge.edu (Demo)", location="Admin Block Ground Foyer Desk (Demo)", is_crisis=False, languages="English, Hindi, Telugu", department_code="STUDENT_SUPPORT", interim_options="[]"),
        }
        db.add_all(svcs.values())
        db.flush()

        # 6. Approved Knowledge Docs (for grounded self-service AI citations)
        db.add_all([
            KnowledgeDoc(
                title="Fee Reimbursement & Tuition Deadline Circular (2026-27)",
                category_slug="fees",
                source_code="Circular FIN-2026 §3.2",
                keywords="fee, fees, reimbursement, credited, tuition, deadline, late fee, receipt, challan, dabbulu, paisa, katte",
                summary="Semester tuition fees without late fine are due by the 15th of the semester start month. State Fee Reimbursement (ePass/RTF) disbursements are credited directly to student/college accounts in batches after biometric verification. If your status shows 'Verified' on the portal for over 21 days without credit, raise a ticket with Accounts Counter 2.",
                official_url_label="Approved Accounts Circular (Demo)",
                last_verified="2026-12-01",
            ),
            KnowledgeDoc(
                title="Scholarship & Fee Waiver Guidelines",
                category_slug="scholarships",
                source_code="Handbook §6.4",
                keywords="scholarship, merit, epass, nsp, waiver, concession, income certificate, financial aid",
                summary="Students applying for Merit-cum-Means waivers or Government Post-Matric Scholarships must submit their income certificate and bonafide verification at Admin Counter 3 / Accounts Wing before the 25th of the month. Provisional fee extensions are granted to scholarship-verified students.",
                official_url_label="Scholarship Cell Guide (Demo)",
                last_verified="2026-11-28",
            ),
            KnowledgeDoc(
                title="Midterm & Practical Exam Schedule Policy",
                category_slug="academics",
                source_code="Academic Calendar 2026 §2.1",
                keywords="exam, midterm, practical, schedule, timetable, hall ticket, attendance, internal, pariksha",
                summary="Mid-semester exams begin in Week 8 and Practical Labs in Week 14. Minimum 75% attendance is required for hall ticket generation (65%–74% eligible for medical condonation with Campus Medical Officer endorsement). Hall tickets are downloadable 5 days before exams.",
                official_url_label="Academic Regulations 2026 (Demo)",
                last_verified="2026-12-02",
            ),
            KnowledgeDoc(
                title="Lab Manuals & Course Material Access Policy",
                category_slug="academics",
                source_code="Academic Circular AC-19",
                keywords="lab manual, notes, syllabus, question bank, missing, outdated, pdf, material, kavali, ledu",
                summary="Official syllabi, lab manuals, and lecture slides are maintained by each Subject Coordinator inside CampusBridge Academic Resources. If a manual is missing or outdated before a practical, submit a Missing Material Request so the Subject Coordinator uploads it once for the entire class.",
                official_url_label="Academic Resource Policy (Demo)",
                last_verified="2026-12-01",
            ),
            KnowledgeDoc(
                title="Hostel Outpass, Mess & Maintenance Rules",
                category_slug="hostel",
                source_code="Hostel Rulebook §2.3",
                keywords="hostel, outpass, outing, curfew, mess, khana, kamra, wifi, room, maintenance",
                summary="Weekend outpasses must be requested at least 12 hours in advance via the Hostel Desk. Hostel curfew is 9:30 PM on weekdays and 10:30 PM on weekends. Room electrical/Wi-Fi complaints are resolved within 24 hours by Hostel Maintenance.",
                official_url_label="Hostel Rulebook 2026 (Demo)",
                last_verified="2026-11-20",
            ),
            KnowledgeDoc(
                title="Bonafide Certificate & ID Card Issuance",
                category_slug="administration",
                source_code="Admin SOP §1.4",
                keywords="bonafide, certificate, id card, transcript, bus pass, transfer, tc, attestation",
                summary="Bonafide certificates (for bank loans, passports, or bus passes) are issued within 2 working days from Admin Room ADM-101 after submitting your roll number and purpose. Replacement ID cards require a ₹150 receipt from Accounts.",
                official_url_label="Admin Office SOP (Demo)",
                last_verified="2026-11-25",
            ),
            KnowledgeDoc(
                title="Confidential Counselling & Medical Support Charter",
                category_slug="mental_health",
                source_code="Student Welfare Charter §8",
                keywords="counselling, mental health, stress, anxiety, medical, clinic, doctor, confidential, privacy",
                summary="CampusBridge separates wellbeing services into Mental Health Counselling (Wellness Block W-102) and General Medical Care (East Wing Ground Floor). All counselling bookings and topics are strictly confidential and never visible to academic faculty or other students.",
                official_url_label="Wellbeing Privacy Charter (Demo)",
                last_verified="2026-12-05",
            ),
        ])

        # 7. Academic Resources
        res1 = AcademicResource(
            title="Data Structures & Algorithms — Complete Unit 1–5 Lecture Notes",
            resource_type="Notes",
            department="CSE",
            year=1,
            semester=2,
            subject="Data Structures",
            subject_code="CS201",
            description="Verified slides & handwritten notes covering Arrays, Trees, Graphs, and Dynamic Programming.",
            content_preview="Unit 1: Asymptotic Analysis (Big-O, Omega, Theta), Linked Lists & Stacks.\nUnit 2: Binary Search Trees, AVL Rotations, Heap Sort.\nUnit 3: BFS, DFS, Dijkstra Shortest Path & Minimum Spanning Trees.\nIncludes 15 solved midterm problems.",
            uploaded_by_id=prof_sharma.id,
            is_verified_official=True,
            downloads_count=184,
        )
        res2 = AcademicResource(
            title="C Programming & Problem Solving — Lab Manual (2026 Edition)",
            resource_type="Lab Manual",
            department="CSE",
            year=1,
            semester=1,
            subject="Problem Solving in C",
            subject_code="CS101",
            description="12 structured lab experiments with sample I/O, viva questions, and rubric.",
            content_preview="Experiment 1: Conditional Branching & Loops.\nExperiment 4: Pointers & Dynamic Memory Allocation.\nExperiment 8: File Handling & Structures.\nViva Checklist: 25 most asked external lab questions.",
            uploaded_by_id=prof_sharma.id,
            is_verified_official=True,
            downloads_count=241,
        )
        res3 = AcademicResource(
            title="Digital Logic & Circuit Design — Question Bank (2022–2025 PYQs)",
            resource_type="Question Bank",
            department="ECE",
            year=2,
            semester=3,
            subject="Digital Logic Design",
            subject_code="EC203",
            description="Topic-wise previous year university exam questions with marking scheme.",
            content_preview="Part A (2 Marks): K-Map Simplification, Multiplexers, Flip-Flop Excitation Tables.\nPart B (10 Marks): Synchronous Counter Design, Mealy vs Moore State Machines.",
            uploaded_by_id=prof_sharma.id,
            is_verified_official=True,
            downloads_count=129,
        )
        res4 = AcademicResource(
            title="B.Tech CSE 1st Year Official Syllabus & Credit Structure",
            resource_type="Syllabus",
            department="CSE",
            year=1,
            semester=1,
            subject="First Year Curriculum",
            subject_code="R26-CSE",
            description="Approved R26 regulation syllabus, credit breakdown, and passing criteria.",
            content_preview="Total Credits Sem 1: 20 Credits (Math-I, Physics, C Programming, Engineering Graphics, Communication Lab). Minimum 40% in end-sem and 50% aggregate required.",
            uploaded_by_id=dean_admin.id,
            is_verified_official=True,
            downloads_count=310,
        )
        res5 = AcademicResource(
            title="Database Management Systems (DBMS) — Normalization & SQL Cheat Sheet",
            resource_type="PDF",
            department="CSE",
            year=2,
            semester=4,
            subject="Database Management Systems",
            subject_code="CS304",
            description="Concise exam revision PDF covering ER diagrams, 1NF–BCNF, Transactions & ACID.",
            content_preview="1NF -> Atomic values\n2NF -> No partial dependency\n3NF -> No transitive dependency\nBCNF -> Every determinant is a candidate key.\nIncludes SQL JOIN & Indexing examples.",
            uploaded_by_id=vikram.id,
            is_verified_official=False,
            downloads_count=156,
        )
        db.add_all([res1, res2, res3, res4, res5])
        db.flush()

        # 8. Missing Material Requests (supports Journey 1 out-of-the-box!)
        mr1 = MaterialRequest(
            requester_id=ananya.id,
            coordinator_id=prof_sharma.id,
            title="Discrete Mathematics (CS202) — Unit 3 & 4 Question Bank",
            department="CSE",
            year=1,
            semester=2,
            subject="Discrete Mathematics",
            resource_type="Question Bank",
            issue_type="missing",
            notes="Midterm-2 is next week and Unit 3 Graph Theory & Lattices question bank isn't uploaded yet.",
            urgency="High",
            status="requested",
        )
        mr2 = MaterialRequest(
            requester_id=rohan.id,
            coordinator_id=prof_sharma.id,
            title="Signals & Systems Lab Manual (Updated 2026 MATLAB Scripts)",
            department="ECE",
            year=2,
            semester=3,
            subject="Signals & Systems",
            resource_type="Lab Manual",
            issue_type="outdated",
            notes="Current PDF has 2021 syllabus experiments; practical exam is in 6 days.",
            urgency="Urgent",
            status="in_review",
        )
        db.add_all([mr1, mr2])
        db.flush()
        db.add_all([
            MaterialRequestDemand(material_request_id=mr1.id, user_id=ananya.id),
            MaterialRequestDemand(material_request_id=mr1.id, user_id=priya.id),
            MaterialRequestDemand(material_request_id=mr1.id, user_id=rohan.id),
            MaterialRequestDemand(material_request_id=mr2.id, user_id=rohan.id),
            MaterialRequestDemand(material_request_id=mr2.id, user_id=priya.id),
        ])

        # 9. Sample Queries / Tickets (covering different statuses, anonymity, and categories)
        now = datetime.utcnow()
        q1 = Query(
            ticket_code="CB-2026-101",
            student_id=ananya.id,
            category_id=cats["fees"].id,
            routed_department_id=depts["ACCOUNTS"].id,
            assigned_to_id=accounts_off.id,
            title="Fee reimbursement shows verified on state portal but not credited",
            description="My ePass scholarship reimbursement was marked biometric-verified 3 weeks ago, yet my semester fee portal still shows pending balance. I'm worried I'll be charged a late fine.",
            ai_summary="Accounts & Fees query [CSE, Year 1]: State fee reimbursement verified 3 weeks ago but not credited to college ledger; student concerned about late fee.",
            triage_level=3,
            priority="High",
            status="in_progress",
            is_anonymous=True,
            branch_context="CSE",
            year_context=1,
            official_source_ref="Circular FIN-2026 §3.2 — Fee Reimbursement & Tuition Deadline",
            created_at=now - timedelta(days=2),
            updated_at=now - timedelta(hours=5),
        )
        q2 = Query(
            ticket_code="CB-2026-102",
            student_id=ananya.id,
            category_id=cats["administration"].id,
            routed_department_id=depts["ADMIN"].id,
            assigned_to_id=dean_admin.id,
            title="Need Bonafide Certificate for student education loan",
            description="Could you confirm the processing time and documents needed for a Bonafide Certificate for an SBI education loan?",
            ai_summary="General Administration query [CSE, Year 1]: Requesting Bonafide Certificate timeline and checklist for education loan.",
            triage_level=3,
            priority="Normal",
            status="resolved",
            is_anonymous=False,
            branch_context="CSE",
            year_context=1,
            official_source_ref="Admin SOP §1.4 — Bonafide Certificate Issuance",
            created_at=now - timedelta(days=5),
            updated_at=now - timedelta(days=3),
        )
        q3 = Query(
            ticket_code="CB-2026-103",
            student_id=rohan.id,
            category_id=cats["hostel"].id,
            routed_department_id=depts["HOSTEL"].id,
            assigned_to_id=warden.id,
            title="Hostel Block B 3rd Floor Wi-Fi router dropping every evening",
            description="Since Monday, the router near Room B-312 disconnects after 7 PM, making it hard to attend evening coding sessions.",
            ai_summary="Hostel & Mess query [ECE, Year 2]: Persistent Wi-Fi drop in Hostel Block B 3rd floor after 7 PM.",
            triage_level=3,
            priority="Normal",
            status="assigned",
            is_anonymous=True,
            branch_context="ECE",
            year_context=2,
            created_at=now - timedelta(days=1),
            updated_at=now - timedelta(hours=12),
        )
        q4 = Query(
            ticket_code="CB-2026-104",
            student_id=priya.id,
            category_id=cats["academics"].id,
            routed_department_id=depts["CSE"].id,
            assigned_to_id=prof_sharma.id,
            title="Clarification on DBMS internal lab evaluation rubric",
            description="Could the CSE department confirm whether SQL query optimization carries separate viva marks in next week's internal lab exam?",
            ai_summary="Academics & Materials query [CSE, Year 2, DBMS]: Clarifying viva weightage for SQL optimization in internal lab.",
            triage_level=3,
            priority="High",
            status="received",
            is_anonymous=False,
            branch_context="CSE",
            year_context=2,
            subject_context="DBMS",
            created_at=now - timedelta(hours=6),
            updated_at=now - timedelta(hours=6),
        )
        q5 = Query(
            ticket_code="CB-2026-105",
            student_id=rohan.id,
            category_id=cats["mental_health"].id,
            routed_department_id=depts["WELLBEING"].id,
            assigned_to_id=dr_meera.id,
            title="Feeling overwhelmed before semester exams and struggling to sleep",
            description="I haven't spoken to anyone on campus yet and feel anxious about falling behind in 2 subjects. Would appreciate a quiet check-in.",
            ai_summary="Mental Health & Counselling query [ECE, Year 2]: Student experiencing exam overwhelm and sleep difficulty; requesting confidential check-in.",
            triage_level=4,
            priority="High",
            status="in_progress",
            is_anonymous=True,
            branch_context="ECE",
            year_context=2,
            official_source_ref="Student Welfare Charter §8",
            sla_hours=4,
            created_at=now - timedelta(days=1),
            updated_at=now - timedelta(hours=3),
        )
        # Pre-seeded overdue unresponded ticket (missed first-contact promise) to demonstrate escalation live
        q6 = Query(
            ticket_code="CB-2026-106",
            student_id=ananya.id,
            category_id=cats["administration"].id,
            routed_department_id=depts["ADMIN"].id,
            assigned_to_id=dean_admin.id,
            primary_service_id=None,
            title="Duplicate ID card request stuck for over 36 hours",
            description="I lost my ID card near the library and submitted my receipt copy, but haven't received a pickup date yet.",
            approved_summary="Student lost ID card near library, submitted fee receipt, and needs pickup confirmation.",
            route_reason="General admin document issuance.",
            first_contact_promise_at=now - timedelta(hours=12),
            first_contact_promise_label="Yesterday, 4:00 PM",
            triage_level=3,
            priority="Normal",
            status="assigned",
            is_anonymous=False,
            ticket_anon_alias=generate_ticket_alias(),
            branch_context="CSE",
            year_context=1,
            official_source_ref="Admin SOP §1.4",
            sla_hours=24,
            created_at=now - timedelta(hours=36),
            updated_at=now - timedelta(hours=36),
        )
        # Seeded Track 01 Flagship Persona: Priya Nair (2nd-year CSE, scholarship delayed, hostel fees due, not sleeping)
        promise_priya, label_priya = compute_first_contact_promise("High", False, now)
        q7_priya = Query(
            ticket_code="CB-2026-107",
            student_id=priya.id,
            category_id=cats["scholarships"].id,
            routed_department_id=depts["ACCOUNTS"].id,
            assigned_to_id=accounts_off.id,
            primary_service_id=svcs["scholarship_cell"].id,
            secondary_service_id=svcs["counselling_centre"].id,
            title="Scholarship not credited for 2 months — hostel fees due and unable to sleep",
            description="My scholarship hasn't been credited for 2 months, hostel fee deadline is this week, and I haven't been sleeping from stress.",
            approved_summary="2nd-year CSE student has a 2-month scholarship delay with upcoming hostel fee due and requests a provisional late-fee hold; also matched to Counselling drop-in for sleep/stress support.",
            contact_preference="portal",
            shared_service_ids=json.dumps([svcs["scholarship_cell"].id, svcs["counselling_centre"].id]),
            route_reason="Primary: Scholarship Cell for ePass delay & fee hold. Secondary: Counselling Centre for sleep & stress support.",
            first_contact_promise_at=promise_priya,
            first_contact_promise_label=label_priya,
            triage_level=3,
            priority="High",
            status="assigned",
            risk_flag=True,
            risk_level="concern",
            is_anonymous=True,
            ticket_anon_alias=generate_ticket_alias(),
            branch_context="CSE",
            year_context=2,
            official_source_ref="Circular FIN-2026 §3.2",
            sla_hours=24,
            created_at=now - timedelta(hours=2),
            updated_at=now - timedelta(hours=2),
        )
        db.add_all([q1, q2, q3, q4, q5, q6, q7_priya])
        db.flush()

        # Additional realistic queue items so ICC, Navigator, Counsellor (helper consult) & Admin queues are non-empty
        q8_icc = Query(
            ticket_code="CB-2026-108",
            student_id=ananya.id,
            category_id=cats["safety_conduct"].id,
            routed_department_id=depts["ANTI_RAGGING"].id,
            assigned_to_id=icc_officer.id,
            primary_service_id=svcs["anti_ragging_icc"].id,
            title="Hostel corridor intimidation reported in Block B",
            description="A group of seniors stopped first-year students near Block B stairs at night and demanded assignments.",
            approved_summary="Confidential report of late-night intimidation near Hostel Block B stairs; student requests ICC intervention without peer visibility.",
            contact_preference="portal",
            route_reason="Safety & conduct concerns route exclusively to Anti-Ragging / ICC.",
            first_contact_promise_at=now + timedelta(hours=3),
            first_contact_promise_label="Today within 4 hours",
            triage_level=4,
            priority="Urgent",
            status="assigned",
            risk_flag=True,
            risk_level="concern",
            is_anonymous=True,
            ticket_anon_alias=generate_ticket_alias(),
            sla_hours=4,
            created_at=now - timedelta(minutes=45),
            updated_at=now - timedelta(minutes=45),
        )
        q9_nav = Query(
            ticket_code="CB-2026-109",
            student_id=rohan.id,
            category_id=cats["navigator"].id,
            routed_department_id=depts["STUDENT_SUPPORT"].id,
            assigned_to_id=navigator_staff.id,
            primary_service_id=svcs["support_navigator"].id,
            title="Talk to Student Support Navigator (In-app chat)",
            description="Unsure whether my summer internship NOC + attendance condonation goes to CSE HOD or Exam Cell.",
            approved_summary="Student asked to talk with a Student Support Navigator via In-app chat (Timing: asap). Note: Unsure whether internship NOC + attendance condonation goes to CSE HOD or Exam Cell.",
            contact_preference="chat",
            route_reason="Student chose to talk directly to a human Student Support Navigator.",
            request_kind="navigator",
            first_contact_promise_at=now + timedelta(hours=18),
            first_contact_promise_label="Tomorrow, 11:00 AM",
            triage_level=3,
            priority="Normal",
            status="assigned",
            is_anonymous=True,
            ticket_anon_alias=generate_ticket_alias(),
            sla_hours=24,
            created_at=now - timedelta(hours=3),
            updated_at=now - timedelta(hours=3),
        )
        q10_helper = Query(
            ticket_code="CB-2026-110",
            student_id=priya.id,
            category_id=cats["mental_health"].id,
            routed_department_id=depts["WELLBEING"].id,
            assigned_to_id=dr_meera.id,
            primary_service_id=svcs["counselling_centre"].id,
            title="Helper Consultation: Supporting a Peer",
            description="Third-party concern: Helper asking advice on how to support a peer (withdrawn, money_stress). No friend identity recorded.",
            approved_summary="Third-party concern: Helper asking advice on how to support a peer who seems withdrawn and stressed about tuition.",
            contact_preference="portal",
            route_reason="Third-party helper support (no friend identity recorded).",
            request_kind="third_party_consult",
            first_contact_promise_at=now + timedelta(hours=4),
            first_contact_promise_label="Today within 4 hours",
            triage_level=4,
            priority="Normal",
            status="assigned",
            is_anonymous=True,
            ticket_anon_alias=generate_ticket_alias(),
            sla_hours=24,
            created_at=now - timedelta(hours=1),
            updated_at=now - timedelta(hours=1),
        )
        db.add_all([q8_icc, q9_nav, q10_helper])
        db.flush()

        # Seeded Arjun Reddy transferred case (HOD -> Exam Cell)
        promise_arjun, label_arjun = compute_first_contact_promise("High", False, now)
        q11_arjun = Query(
            ticket_code="CB-2026-111",
            student_id=arjun.id,
            category_id=cats["administration"].id,
            routed_department_id=depts["ADMIN"].id,
            assigned_to_id=dean_admin.id,
            primary_service_id=svcs["exam_cell"].id,
            title="Attendance at 68% before exam form deadline — condonation letter needed",
            description="My attendance is 68% and the exam form deadline is next week. My mentor sent me to the HOD, the HOD said Exam Cell, and the Exam Cell wants a new letter.",
            approved_summary="3rd-year CSE student (68% attendance) requests attendance condonation decision before next week's exam form deadline. Already reviewed by CSE HOD and transferred to Exam Cell.",
            contact_preference="portal",
            shared_service_ids=json.dumps([svcs["exam_cell"].id]),
            route_reason="Transferred from Academic Advisor / HOD to Exam Cell for final condonation approval.",
            redirect_count=1,
            first_contact_promise_at=promise_arjun,
            first_contact_promise_label=label_arjun,
            triage_level=3,
            priority="High",
            status="assigned",
            is_anonymous=False,
            ticket_anon_alias=generate_ticket_alias(),
            branch_context="CSE",
            year_context=3,
            sla_hours=24,
            created_at=now - timedelta(hours=5),
            updated_at=now - timedelta(hours=2),
        )
        db.add(q11_arjun)
        db.flush()

        # Seed 34 additional 30-day cohort requests (total 45 requests over 30 days)
        # Window 1 (Batch A): 22 answered on-time this week -> with q1,q2,q5 = 25 on-time + 5 missed = 30 answered (~6h median, 83% within promise)
        batch_a_specs = [
            ("scholarship_cell", "scholarships", "ACCOUNTS", accounts_off.id),
            ("accounts_fees", "fees", "ACCOUNTS", accounts_off.id),
            ("academic_advisor", "academics", "CSE", prof_sharma.id),
            ("hostel_office", "hostel", "HOSTEL", warden.id),
            ("counselling_centre", "mental_health", "WELLBEING", dr_meera.id),
            ("support_navigator", "navigator", "STUDENT_SUPPORT", navigator_staff.id),
        ]
        # Half replies at 4-6h, half at 6-8h so 7d median is ~6.0h
        reply_hours_a = [4, 4, 4, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 7, 7, 7, 7, 8, 8, 8]
        for idx in range(22):
            svc_slug, cat_slug, dept_code, handler_id = batch_a_specs[idx % len(batch_a_specs)]
            created_dt = now - timedelta(days=(idx % 6) + 1, hours=(idx % 5) + 8)
            reply_hrs = reply_hours_a[idx]
            # First 6 items in Batch A are multi-transferred attendance condonation loops (redirect_count=4 -> 24)
            is_loop_multi = idx < 6
            redir_cnt = 4 if is_loop_multi else 1
            if is_loop_multi:
                svc_slug, cat_slug, dept_code, handler_id = ("exam_cell", "administration", "ADMIN", dean_admin.id)

            q_a = Query(
                ticket_code=f"CB-2026-{112 + idx}",
                student_id=arjun.id if idx % 3 == 0 else (rohan.id if idx % 3 == 1 else priya.id),
                category_id=cats[cat_slug].id,
                routed_department_id=depts[dept_code].id,
                assigned_to_id=handler_id,
                primary_service_id=svcs[svc_slug].id,
                title=f"{svcs[svc_slug].name} support request #{idx + 1}",
                description="Student submitted support request via guided CampusBridge flow.",
                approved_summary="Student requested clear action and next step without repeating their story.",
                first_contact_promise_at=created_dt + timedelta(hours=24),
                first_contact_promise_label="Within 1 working day",
                triage_level=4 if cat_slug == "mental_health" else 3,
                priority="High" if cat_slug == "mental_health" else "Normal",
                status="resolved",
                is_anonymous=False,
                redirect_count=redir_cnt,
                sla_hours=24,
                created_at=created_dt,
                updated_at=created_dt + timedelta(hours=reply_hrs),
            )
            db.add(q_a)
            db.flush()
            if is_loop_multi:
                db.add(
                    QueryResponse(
                        query_id=q_a.id,
                        responder_id=prof_sharma.id,
                        message="Passed from Academic Advisor / HOD to Exam Cell. You don't need to explain again.",
                        is_official=True,
                        attachment_label="Transfer #1",
                        created_at=created_dt + timedelta(hours=1),
                    )
                )
            db.add(
                QueryResponse(
                    query_id=q_a.id,
                    responder_id=handler_id,
                    message="Reviewed and resolved with clear confirmation for student.",
                    is_official=True,
                    created_at=created_dt + timedelta(hours=reply_hrs),
                )
            )

        # Window 1 (Batch B): 5 missed-promise answered requests this week (2 Exam Cell, 2 Registrar, 1 Hostel)
        batch_b_specs = [
            ("exam_cell", "administration", "ADMIN", dean_admin.id, 8),
            ("exam_cell", "administration", "ADMIN", dean_admin.id, 9),
            (None, "administration", "ADMIN", dean_admin.id, 8),
            (None, "administration", "ADMIN", dean_admin.id, 9),
            ("hostel_office", "hostel", "HOSTEL", warden.id, 10),
        ]
        for idx, (svc_slug, cat_slug, dept_code, handler_id, reply_hrs) in enumerate(batch_b_specs):
            created_dt = now - timedelta(days=2 + (idx % 3), hours=10)
            q_b = Query(
                ticket_code=f"CB-2026-{134 + idx}",
                student_id=rohan.id if idx % 2 == 0 else ananya.id,
                category_id=cats[cat_slug].id,
                routed_department_id=depts[dept_code].id,
                assigned_to_id=handler_id,
                primary_service_id=svcs[svc_slug].id if svc_slug else None,
                title=f"Delayed desk response follow-up #{idx + 1}",
                description="Student followed up after missing first-contact window.",
                approved_summary="Student followed up after missing initial response window.",
                first_contact_promise_at=created_dt + timedelta(hours=4),
                first_contact_promise_label="Within 4 hours",
                triage_level=3,
                priority="Normal",
                status="resolved",
                is_anonymous=False,
                redirect_count=1,
                sla_hours=24,
                created_at=created_dt,
                updated_at=created_dt + timedelta(hours=reply_hrs),
            )
            db.add(q_b)
            db.flush()
            db.add(
                QueryResponse(
                    query_id=q_b.id,
                    responder_id=handler_id,
                    message="Reviewed after initial window — resolution update posted.",
                    is_official=True,
                    created_at=created_dt + timedelta(hours=reply_hrs),
                )
            )

        # Window 2 (Batch C): 7 older requests (days 10-26) -> brings total 30d to 45, Exam Cell missed=6, Registrar missed=5, Hostel missed=2
        # First 2 items also have redirect_count=4 (total multi-transfer >1x = 6 + 2 = 8 requests = 18%)
        # & remaining 5 items have 1 redirect each -> total redirects = 32 + 16 + 5 + 1(q11) + 5(Batch B) = 59 -> 59/45 = 1.3 avg!
        batch_c_specs = [
            ("exam_cell", "administration", "ADMIN", dean_admin.id, 4, True),
            ("exam_cell", "administration", "ADMIN", dean_admin.id, 4, True),
            ("exam_cell", "administration", "ADMIN", dean_admin.id, 1, False),
            ("exam_cell", "administration", "ADMIN", dean_admin.id, 1, False),
            (None, "administration", "ADMIN", dean_admin.id, 1, False),
            (None, "administration", "ADMIN", dean_admin.id, 1, False),
            ("hostel_office", "hostel", "HOSTEL", warden.id, 1, False),
        ]
        for idx, (svc_slug, cat_slug, dept_code, handler_id, redir_cnt, add_loop) in enumerate(batch_c_specs):
            created_dt = now - timedelta(days=11 + idx * 2, hours=4)
            q_c = Query(
                ticket_code=f"CB-2026-{139 + idx}",
                student_id=arjun.id if idx < 2 else priya.id,
                category_id=cats[cat_slug].id,
                routed_department_id=depts[dept_code].id,
                assigned_to_id=handler_id,
                primary_service_id=svcs[svc_slug].id if svc_slug else None,
                title=f"Prior month escalation / condonation record #{idx + 1}",
                description="Student case reviewed past initial deadline.",
                approved_summary="Student case reviewed past initial deadline.",
                first_contact_promise_at=created_dt + timedelta(hours=4),
                first_contact_promise_label="Within 4 hours",
                triage_level=3,
                priority="Normal",
                status="resolved",
                is_anonymous=False,
                redirect_count=redir_cnt,
                sla_hours=24,
                created_at=created_dt,
                updated_at=created_dt + timedelta(hours=14),
            )
            db.add(q_c)
            db.flush()
            if add_loop:
                db.add(
                    QueryResponse(
                        query_id=q_c.id,
                        responder_id=prof_sharma.id,
                        message="Passed from Academic Advisor / HOD to Exam Cell. You don't need to explain again.",
                        is_official=True,
                        attachment_label="Transfer #1",
                        created_at=created_dt + timedelta(hours=2),
                    )
                )
            db.add(
                QueryResponse(
                    query_id=q_c.id,
                    responder_id=handler_id,
                    message="Reviewed past initial promise window — final decision issued.",
                    is_official=True,
                    created_at=created_dt + timedelta(hours=14),
                )
            )

        db.add(
            QueryResponse(
                query_id=q11_arjun.id,
                responder_id=prof_sharma.id,
                message="Passed from Academic Advisor / HOD to Exam Cell. You don't need to explain again.",
                is_official=True,
                attachment_label="Transfer #1",
                created_at=now - timedelta(hours=2),
            )
        )

        db.add_all([
            QueryResponse(query_id=q1.id, responder_id=accounts_off.id, message="We have flagged your anonymous ledger ID for batch-4 reconciliation. No late fine will be charged while state ePass verification is active.", is_official=True, attachment_label="Accounts Late-Fee Exemption Note", created_at=q1.created_at + timedelta(hours=5)),
            QueryResponse(query_id=q2.id, responder_id=dean_admin.id, message="Your Bonafide Certificate is ready for pickup at Admin Block ADM-101 between 10 AM and 4 PM. Please bring your college ID card.", is_official=True, created_at=q2.created_at + timedelta(hours=6)),
            QueryResponse(query_id=q5.id, responder_id=dr_meera.id, message="Thank you for reaching out safely. Everything here stays strictly between us. I've opened an extra private tele-slot tomorrow at 4:00 PM if you'd like to talk, or we can keep chatting here first.", is_official=True, created_at=q5.created_at + timedelta(hours=3)),
        ])

        # Feedback on resolved q2 + sample anonymous experiences
        db.add(Feedback(query_id=q2.id, student_id=ananya.id, resolution_status="resolved", rating=5, comment="Got clear instructions without standing in three different lines!"))
        db.add_all([
            AnonymousExperience(student_id=rohan.id, category_label="Mental Health & Counselling", story="I used Ask Privately because I was embarrassed to admit how stressed I was before internals. Dr. Meera responded kindly within hours and booking an online counselling slot felt completely safe.", helpful_tag="Zero Judgment · Fast Care", consent_given=True, is_approved=True),
            AnonymousExperience(student_id=ananya.id, category_label="Accounts & Fees", story="Asking anonymously about a delayed fee reimbursement saved me so much anxiety. Accounts confirmed no late fee would apply before I even had to visit the counter.", helpful_tag="Clear Official Answer", consent_given=True, is_approved=True),
            AnonymousExperience(student_id=priya.id, category_label="Academic Resources", story="Our class flagged a missing lab manual and 14 of us clicked 'I need this too'. The Subject Coordinator uploaded it the next morning and everyone got notified automatically.", helpful_tag="Shared Demand Worked", consent_given=True, is_approved=True),
        ])

        # 10. Community Posts & Comments (Ask Seniors)
        p1 = CommunityPost(
            author_id=ananya.id,
            title="How should 1st-year students prepare for our first C Programming lab viva?",
            body="I'm a fresher and nervous about the external lab viva next week. Do faculty mostly ask syntax questions or logic tracing?",
            category="Fresher Doubts",
            is_anonymous=True,
            tagged_mentor_id=vikram.id,
            is_faq=True,
            verified_official_note="Official Reminder: Lab exam schedules and rubrics are published in Academic Resources (CS101 Lab Manual).",
        )
        p2 = CommunityPost(
            author_id=rohan.id,
            title="Best quiet spots on campus to study after 6 PM?",
            body="Hostel common room gets noisy during evening hours. Where do seniors usually study late?",
            category="Campus Life",
            is_anonymous=False,
            tagged_mentor_id=sneha_rep.id,
            is_faq=True,
        )
        p3 = CommunityPost(
            author_id=priya.id,
            title="How do tech clubs shortlist 1st and 2nd years for hackathons?",
            body="Do we need full-stack projects already, or can beginners join ideation teams?",
            category="Clubs & Hackathons",
            is_anonymous=False,
            tagged_mentor_id=vikram.id,
            is_faq=False,
        )
        db.add_all([p1, p2, p3])
        db.flush()

        c1 = Comment(post_id=p1.id, author_id=vikram.id, body="Don't worry! Focus on explaining *why* you used a loop or pointer in your own program, plus dry-running 1-2 examples on paper. Pointers vs arrays and file modes (r/w/a) are asked almost every time.", is_verified_answer=True, is_official_info=False)
        c2 = Comment(post_id=p1.id, author_id=prof_sharma.id, body="Official Note: Viva accounts for 20% of lab marks and tests understanding of the 12 experiments listed in the CS101 Lab Manual.", is_verified_answer=True, is_official_info=True)
        c3 = Comment(post_id=p2.id, author_id=sneha_rep.id, body="Central Library 2nd Floor Quiet Reading Wing stays open until 9:30 PM on weekdays and 11:00 PM during exam weeks! Carry your student ID.", is_verified_answer=True, is_official_info=False)
        c4 = Comment(post_id=p3.id, author_id=vikram.id, body="Beginners are super welcome! Clubs pair 1st/2nd year problem-solvers and UI thinkers with 3rd-year devs. Just show up to the Idea Pitch mixer.", is_verified_answer=True, is_official_info=False)
        db.add_all([c1, c2, c3, c4])
        db.flush()

        db.add_all([
            Vote(user_id=ananya.id, target_type="comment", target_id=c1.id),
            Vote(user_id=priya.id, target_type="comment", target_id=c1.id),
            Vote(user_id=rohan.id, target_type="comment", target_id=c1.id),
            Vote(user_id=ananya.id, target_type="post", target_id=p1.id),
            Vote(user_id=rohan.id, target_type="post", target_id=p1.id),
            Vote(user_id=ananya.id, target_type="comment", target_id=c3.id),
        ])

        # 11. Wellbeing Appointments (Counselling slots including 2 bring-a-friend + 4 Navigator slots)
        appt_rohan = Appointment(service_type="counselling", staff_id=dr_meera.id, student_id=rohan.id, mode="online", slot_date="2026-12-11", slot_time="04:00 PM – 04:45 PM", location_or_link="Private Tele-Room · meet.campusbridge.edu/care-demo", status="confirmed", confidential_topic="Exam anxiety & sleep routine", student_notes="Prefer online video call.")
        db.add_all([
            Appointment(service_type="counselling", staff_id=dr_meera.id, mode="online", can_bring_friend=False, slot_kind="counselling", slot_date="2026-12-11", slot_time="10:30 AM – 11:15 AM", location_or_link="Private Tele-Room (Online)", status="available"),
            Appointment(service_type="counselling", staff_id=dr_meera.id, mode="in_person", can_bring_friend=True, slot_kind="counselling", slot_date="2026-12-12", slot_time="02:00 PM – 02:45 PM", location_or_link="Wellness Block, Room W-102 (You can bring a friend)", status="available"),
            Appointment(service_type="counselling", staff_id=dr_meera.id, mode="online", can_bring_friend=False, slot_kind="counselling", slot_date="2026-12-12", slot_time="11:30 AM – 12:15 PM", location_or_link="Private Tele-Room (Online)", status="available"),
            Appointment(service_type="counselling", staff_id=dr_meera.id, mode="in_person", can_bring_friend=True, slot_kind="counselling", slot_date="2026-12-13", slot_time="04:00 PM – 04:45 PM", location_or_link="Wellness Block, Room W-102 (Drop-in · You can bring a friend)", status="available"),
            # 4 Student Support Navigator slots for today & tomorrow
            Appointment(service_type="navigator", staff_id=navigator_staff.id, mode="chat", slot_kind="navigator", slot_date="Today (2026-12-12)", slot_time="02:30 PM – 03:00 PM", location_or_link="In-app Navigator Chat", status="available"),
            Appointment(service_type="navigator", staff_id=navigator_staff.id, mode="callback", slot_kind="navigator", slot_date="Today (2026-12-12)", slot_time="04:30 PM – 05:00 PM", location_or_link="Phone Callback (Demo Ext. 1010)", status="available"),
            Appointment(service_type="navigator", staff_id=navigator_staff.id, mode="walkin", slot_kind="navigator", slot_date="Tomorrow (2026-12-13)", slot_time="10:30 AM – 11:00 AM", location_or_link="Admin Block Ground Foyer Desk", status="available"),
            Appointment(service_type="navigator", staff_id=navigator_staff.id, mode="chat", slot_kind="navigator", slot_date="Tomorrow (2026-12-13)", slot_time="03:00 PM – 03:30 PM", location_or_link="In-app Navigator Chat", status="available"),
            appt_rohan,
        ])
        db.flush()

        # Confidential Counselling Session Records (Strictly Counsellor-only for continuity of care)
        db.add_all([
            CounsellingSession(
                student_id=rohan.id,
                counsellor_id=dr_meera.id,
                appointment_id=appt_rohan.id,
                session_date="2026-12-04",
                reason_category="Exam Anxiety & Sleep",
                presenting_concern="Difficulty sleeping ahead of midterm exams; feeling overwhelmed with 2 backlog subjects.",
                observations="Student receptive to structured study chunking; mild somatic tension, no acute crisis indicators.",
                care_plan_prescribed="4-7-8 breathing routine before sleep, 45-min Pomodoro study blocks, zero-screen wind-down after 10:30 PM. Invited to Stress-Free Exam Prep Workshop.",
                follow_up_recommended="Weekly online check-in scheduled for 2026-12-11",
                risk_level="Moderate",
            ),
            CounsellingSession(
                student_id=ananya.id,
                counsellor_id=dr_meera.id,
                session_date="2026-11-28",
                reason_category="Campus Adjustment",
                presenting_concern="First-semester homesickness and hesitation speaking up in coding labs.",
                observations="Strong academic motivation; needs peer belonging.",
                care_plan_prescribed="Recommended connecting with Senior Mentor Vikram for lab prep + journaling 3 small wins daily.",
                follow_up_recommended="Optional check-in after 2 weeks",
                risk_level="Low",
            ),
        ])

        # 12. Campus Map Locations & Faculty Cabins
        db.add_all([
            CampusLocation(code="AB", name="Main Academic Block (CSE & ECE)", zone_type="academic", floor_info="Ground – 3rd Floor · Classrooms, Labs & HOD Cabins", opening_hours="8:00 AM – 7:00 PM", contact_ext="Ext. 2100", directions="Walk 120m straight from Main Gate past the Central Fountain; turn left into the 4-storey Academic Block.", svg_x=70, svg_y=60, svg_w=175, svg_h=88),
            CampusLocation(code="LIB", name="Central Library & Digital Hub", zone_type="facility", floor_info="Ground – 2nd Floor · Quiet Study Wing on 2nd Floor", opening_hours="8:00 AM – 9:30 PM (11 PM during exams)", contact_ext="Ext. 2305", directions="Located directly opposite the Main Academic Block across the Knowledge Courtyard.", svg_x=295, svg_y=60, svg_w=160, svg_h=88),
            CampusLocation(code="ADM", name="Administration & Registrar Block", zone_type="admin", floor_info="Ground & 1st Floor · Bonafide, ID Cards & Dean Office", opening_hours="9:30 AM – 5:00 PM (Mon–Sat)", contact_ext="Ext. 1001", directions="50m inside Main Gate on the right side. Enter main foyer for Room ADM-101.", svg_x=70, svg_y=195, svg_w=155, svg_h=82),
            CampusLocation(code="ACC", name="Accounts, Fees & Scholarship Wing", zone_type="admin", floor_info="Admin Ground Floor East · Counters 1 to 4", opening_hours="9:30 AM – 4:30 PM (Mon–Sat)", contact_ext="Ext. 1120", directions="Enter Administration Block and take the right corridor to Counters 1–4.", svg_x=250, svg_y=195, svg_w=155, svg_h=82),
            CampusLocation(code="AUD", name="Innovation Auditorium & Seminar Hall", zone_type="facility", floor_info="Main Auditorium + 3 Seminar Rooms", opening_hours="8:30 AM – 8:00 PM", contact_ext="Ext. 2500", directions="Central Campus Plaza next to the Library lawn.", svg_x=495, svg_y=60, svg_w=155, svg_h=88),
            CampusLocation(code="WELL", name="Counselling & Wellness Room (W-102)", zone_type="wellbeing", floor_info="Wellness Annex · Private Side Entrance", opening_hours="9:30 AM – 6:00 PM (24/7 Helpline Ext. 5555)", contact_ext="Ext. 5555", directions="Follow the shaded garden path behind the Library toward the quiet Wellness Annex; private side entrance available.", svg_x=435, svg_y=195, svg_w=165, svg_h=82),
            CampusLocation(code="MED", name="Campus Medical Centre & First-Aid", zone_type="wellbeing", floor_info="East Wing Ground Floor · 24/7 Nurse & Doctor OP", opening_hours="24/7 Emergency · Doctor 9 AM – 7 PM", contact_ext="Ext. 4444", directions="East Gate road next to the Hostel Walkway; ambulance bay directly outside.", svg_x=435, svg_y=315, svg_w=165, svg_h=78),
            CampusLocation(code="HST", name="Student Hostel Complex & Warden Office", zone_type="hostel", floor_info="Blocks A, B, C & Central Mess Hall", opening_hours="Warden Office 8:00 AM – 8:00 PM", contact_ext="Ext. 3100", directions="Take the East Walkway 250m past the Sports Ground. Warden Office is at Block B Ground Floor.", svg_x=70, svg_y=315, svg_w=280, svg_h=78),
        ])

        db.add_all([
            FacultyCabin(name="Prof. Rajesh Sharma", role_title="Subject Coordinator & Associate Prof.", department="CSE", cabin_number="AB-204", building_code="AB", floor="2nd Floor", visiting_hours="10:30 AM – 1:00 PM & 3:00 PM – 4:30 PM", email="prof.sharma@campusbridge.edu"),
            FacultyCabin(name="Dr. Sunita Iyer", role_title="Head of Department (HOD)", department="CSE", cabin_number="AB-201", building_code="AB", floor="2nd Floor", visiting_hours="11:00 AM – 1:00 PM", email="hod.cse@campusbridge.edu"),
            FacultyCabin(name="Dr. Ramesh Babu", role_title="First-Year Faculty Advisor", department="CSE", cabin_number="AB-108", building_code="AB", floor="1st Floor", visiting_hours="9:30 AM – 4:00 PM", email="ramesh.cse@campusbridge.edu"),
            FacultyCabin(name="Prof. Anjali Menon", role_title="Head of Department (HOD)", department="ECE", cabin_number="AB-301", building_code="AB", floor="3rd Floor", visiting_hours="10:00 AM – 12:30 PM", email="hod.ece@campusbridge.edu"),
            FacultyCabin(name="Prof. Karthik Rao", role_title="Signals & Systems Lab Coordinator", department="ECE", cabin_number="AB-312", building_code="AB", floor="3rd Floor", visiting_hours="2:00 PM – 4:30 PM", email="karthik.ece@campusbridge.edu"),
            FacultyCabin(name="Suresh Menon", role_title="Senior Accounts & Scholarship Officer", department="Accounts & Fees", cabin_number="ACC-02", building_code="ACC", floor="Ground Floor", visiting_hours="9:30 AM – 4:30 PM", email="accounts.officer@campusbridge.edu"),
            FacultyCabin(name="Dr. Arvind Kapoor", role_title="Dean of Student Affairs", department="Administration", cabin_number="ADM-101", building_code="ADM", floor="1st Floor", visiting_hours="10:00 AM – 1:00 PM", email="dean.admin@campusbridge.edu"),
            FacultyCabin(name="Kavitha Rao", role_title="Chief Hostel Warden", department="Hostel", cabin_number="HST-B01", building_code="HST", floor="Ground Floor", visiting_hours="8:30 AM – 7:30 PM", email="hostel.warden@campusbridge.edu"),
            FacultyCabin(name="Dr. Meera Krishnan", role_title="Lead Campus Psychologist", department="Counselling", cabin_number="W-102", building_code="WELL", floor="Ground Floor", visiting_hours="9:30 AM – 6:00 PM (By Slot/Walk-in)", email="dr.meera@campusbridge.edu"),
            FacultyCabin(name="Dr. Kiran Deshmukh (MBBS)", role_title="Campus Shift Duty Doctor (Walk-In Clinic)", department="Medical Centre", cabin_number="MED-01", building_code="MED", floor="Ground Floor", visiting_hours="9:00 AM – 7:00 PM (Walk-in / Call Ext. 4444)", email="medical@campusbridge.edu"),
        ])

        # 12b. Office Checklists (Required Documents Before Physical Visits)
        db.add_all([
            OfficeChecklist(
                office_code="ACC",
                office_name="Accounts, Fees & Scholarship Wing",
                category_slug="scholarships",
                visit_purpose="State ePass / Merit Scholarship Biometric & Renewal Verification",
                required_documents="College ID Card (Original + 1 Photocopy)\nAadhaar Card Copy\nLatest Valid Income Certificate\nCurrent Year Bonafide Certificate\nBank Passbook Front Page Copy",
                office_counter="Admin Ground Floor East · Counter 3",
                estimated_time="15–20 mins at counter",
                tips="Apply for Bonafide at ADM-101 first if you don't already have one.",
                updated_by_id=accounts_off.id,
            ),
            OfficeChecklist(
                office_code="ACC",
                office_name="Accounts, Fees & Scholarship Wing",
                category_slug="fees",
                visit_purpose="Fee Reimbursement Reconciliation / Installment / Late-Fee Hold",
                required_documents="College ID Card\nPrinted Fee Payment Challan / UPI Transaction Receipt\nState Portal 'Verified' Status Screenshot\nFee Concession / Installment Request Letter (if applicable)",
                office_counter="Admin Ground Floor East · Counter 2",
                estimated_time="10–15 mins verification",
                tips="If you already have an online ticket ID (e.g. CB-2026-101), mention it at the counter so you don't repeat details.",
                updated_by_id=accounts_off.id,
            ),
            OfficeChecklist(
                office_code="ADM",
                office_name="Administration & Registrar Block",
                category_slug="administration",
                visit_purpose="Bonafide Certificate (Education Loan / Passport / Bus Pass)",
                required_documents="College ID Card\nFilled Bonafide Request Slip (available at ADM-101 desk)\nLast Paid Semester Fee Receipt\nPassport-size Photo (for Bus Pass only)",
                office_counter="Admin Block · Room ADM-101",
                estimated_time="2 working days",
                tips="Submit before 1:00 PM for faster same-batch processing.",
                updated_by_id=dean_admin.id,
            ),
            OfficeChecklist(
                office_code="ADM",
                office_name="Administration & Registrar Block",
                category_slug="administration",
                visit_purpose="Duplicate / Replacement Student ID Card",
                required_documents="₹150 Duplicate ID Fee Receipt (from Accounts Counter 1)\n1 Passport-Size Photograph\nSigned Lost-ID Declaration Form",
                office_counter="Admin Block · Room ADM-102",
                estimated_time="3 working days",
                tips="Pay ₹150 at Accounts Counter 1 before visiting ADM-102.",
                updated_by_id=dean_admin.id,
            ),
            OfficeChecklist(
                office_code="AB",
                office_name="Main Academic Block (CSE & ECE)",
                category_slug="academics",
                visit_purpose="Attendance Condonation / Exam Hall Ticket Clearance",
                required_documents="Attendance Summary Printout from Student Portal\nMedical Certificate & Prescriptions (if claiming 65%–74% medical condonation)\nParent / Mentor Endorsement Signature",
                office_counter="Academic Block · HOD / Faculty Advisor Cabin",
                estimated_time="1 working day",
                tips="For medical condonation, get your medical certificate signed by the Campus Medical Centre duty doctor first.",
                updated_by_id=prof_sharma.id,
            ),
            OfficeChecklist(
                office_code="HST",
                office_name="Student Hostel Complex & Warden Office",
                category_slug="hostel",
                visit_purpose="Long Leave / Outpass Approval & Room Change Request",
                required_documents="Hostel Resident ID Card\nParent Confirmation Message / Consent Email\nFilled Outpass / Room Maintenance Slip",
                office_counter="Hostel Block B · Warden Office (HST-B01)",
                estimated_time="Same day (submit 12h prior)",
                tips="Emergency medical outings are approved immediately without the 12-hour window.",
                updated_by_id=warden.id,
            ),
            OfficeChecklist(
                office_code="ADM",
                office_name="Exam Cell (Admin Block ADM-103)",
                category_slug="administration",
                visit_purpose="Attendance Condonation & Missed Exam Form Approval",
                required_documents="Get a medical certificate from the Medical Centre\nAttendance record / portal printout showing percentage\nApplication letter for condonation (signed by HOD)\nCollege ID Card",
                office_counter="Admin Block · Room ADM-103 (Exam Cell)",
                estimated_time="20 mins",
                tips="Visit Medical Centre (East Wing) first to obtain the medical certificate before submitting at Exam Cell.",
                updated_by_id=dean_admin.id,
            ),
        ])

        # 13. Events & Recent Happenings
        ev1 = Event(
            title="CampusBridge Smart Triage & Civic Tech Hackathon 2026",
            event_type="Competition",
            organizer="Student Innovation Cell & CSE Dept",
            description="24-hour student hackathon building zero-judgment campus utilities, AI triage tools, and accessibility solutions. Beginner tracks available for 1st-year students!",
            venue="Innovation Auditorium & Seminar Hall",
            event_date="2026-12-18",
            event_time="9:00 AM – Next Day 11:00 AM",
            registration_deadline="2026-12-16",
            capacity=120,
            is_registration_open=True,
            highlight_badge="Fresher Friendly",
        )
        ev2 = Event(
            title="Stress-Free Exam Prep & Study Skills Workshop",
            event_type="Workshop",
            organizer="Counselling & Academic Mentors",
            description="Interactive 90-minute session led by Dr. Meera and 4th-year mentors on beating exam overwhelm, memory techniques, and sleep hygiene.",
            venue="Seminar Hall B (Academic Block 1st Floor)",
            event_date="2026-12-14",
            event_time="3:30 PM – 5:00 PM",
            registration_deadline="2026-12-13",
            capacity=80,
            is_registration_open=True,
            highlight_badge="Wellbeing + Academics",
        )
        ev3 = Event(
            title="State ePass & Merit Scholarship Verification Window",
            event_type="Deadline",
            organizer="Accounts & Scholarship Office",
            description="Final verification window for 2026-27 scholarship renewals and biometric checks. Bring Aadhaar, bonafide copy, and income certificate.",
            venue="Accounts Wing Counter 3",
            event_date="2026-12-20",
            event_time="9:30 AM – 4:00 PM",
            registration_deadline="",
            capacity=500,
            is_registration_open=False,
            highlight_badge="Official Deadline",
        )
        ev4 = Event(
            title="Open Mic & Winter Cultural Evening",
            event_type="Club Activity",
            organizer="Music, Drama & Literary Clubs",
            description="Unwind after lab submissions with acoustic music, poetry, and snacks at the Knowledge Courtyard.",
            venue="Central Courtyard Amphitheatre",
            event_date="2026-12-19",
            event_time="5:30 PM – 8:00 PM",
            registration_deadline="2026-12-19",
            capacity=200,
            is_registration_open=True,
            highlight_badge="Open to All",
        )
        db.add_all([ev1, ev2, ev3, ev4])
        db.flush()

        db.add(EventRegistration(event_id=ev2.id, user_id=ananya.id))

        # 14. Notifications
        db.add_all([
            Notification(user_id=ananya.id, title="Update on CB-2026-101", message="There is a private update on support request CB-2026-101. Sign in to view it.", notif_type="query", link_path="/get-support"),
            Notification(user_id=priya.id, title="Support Request CB-2026-107 Matched", message="Your request was matched to Scholarship Cell & Counselling drop-in.", notif_type="query", link_path="/get-support"),
            Notification(user_id=ananya.id, title="Upcoming Workshop: Stress-Free Exam Prep", message="Scheduled for Dec 14 at 3:30 PM in Seminar Hall B.", notif_type="event", link_path="/events"),
            Notification(user_id=vikram.id, title="You were tagged in Ask Seniors", message="Fresher doubt: How should 1st-year students prepare for our first C Programming lab viva?", notif_type="community", link_path="/community"),
            Notification(user_id=prof_sharma.id, title="2 Open Missing Material Requests", message="Discrete Math Question Bank (3 students) and Signals & Systems Lab Manual (2 students) need attention.", notif_type="material", link_path="/staff-dashboard"),
            Notification(user_id=accounts_off.id, title="New Handoff: CB-2026-107", message="A student support handoff has been assigned to Accounts & Scholarship Cell.", notif_type="query", link_path="/staff-dashboard"),
            Notification(user_id=dr_meera.id, title="Wellbeing Update: CB-2026-105", message="A confidential wellbeing request is in your queue.", notif_type="query", link_path="/staff-dashboard"),
        ])

        db.commit()
    finally:
        db.close()
