import re
from typing import Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from .models import AcademicResource, CommunityPost, Department, KnowledgeDoc, OfficeChecklist, QueryCategory
from .safety import normalize_for_safety, screen_risk


# All category rules use boundary-aware matching (never raw substrings!)
CATEGORY_RULES: List[Tuple[str, List[str]]] = [
    (
        "safety_conduct",
        [
            "ragging", "ragging me", "ragged", "harass", "harassed", "harassment",
            "inappropriate messages", "inappropriate message", "stalking", "stalked",
            "bullying", "bullied", "molest", "abuse", "abused", "unsafe on campus",
            "sexual harassment", "threatening me", "blackmail",
        ],
    ),
    (
        "mental_health",
        [
            "depress", "depressed", "depression", "anxious", "anxiety", "panic",
            "panic attack", "hopeless", "overwhelmed", "stress", "stressed",
            "mental health", "mental", "counsel", "counselling", "counseling",
            "lonely", "crying", "burnout", "breakup", "tension", "mann nahi",
            "bhayam", "sad", "therapy", "therapist", "distress", "miss home",
            "homesick", "nobody talks to me", "not sleeping", "haven't slept",
            "cant sleep", "can't sleep",
        ],
    ),
    (
        "medical",
        [
            "sick", "fever", "injury", "injured", "bleeding", "faint", "fainted",
            "emergency", "ambulance", "doctor", "medical", "clinic", "first aid",
            "first-aid", "hospital", "pain", "bukhar", "tabiyat", "bimar",
            "health center", "health centre", "allergy", "fracture", "dizzy",
        ],
    ),
    (
        "scholarships",
        [
            "scholarship", "scholarships", "merit", "epass", "e-pass", "nsp",
            "stipend", "fellowship", "post-matric", "financial aid",
            "income certificate", "bursary", "छात्रवृत्ति", "स्कॉलरशिप",
            "స్కాలర్‌షిప్", "స్కాలర్షిప్", "ఉపకార వేతనం",
        ],
    ),
    (
        "fees",
        [
            "fee", "fees", "tuition", "payment", "receipt", "challan", "refund",
            "reimburse", "reimbursement", "waiver", "concession", "fine",
            "late fee", "installment", "accounts", "bank", "upi", "dabbulu",
            "paisa", "katte", "dues", "फीस", "ఫీజు", "ఫీజులు",
        ],
    ),
    (
        "hostel",
        [
            "hostel", "mess", "room", "warden", "roommate", "curfew", "outpass",
            "outing", "water", "wifi", "wi-fi", "laundry", "food", "kamra",
            "khana", "dorm",
        ],
    ),
    (
        "academics",
        [
            "note", "notes", "syllabus", "lab", "manual", "question bank", "pyq",
            "exam", "midterm", "internal", "attendance", "credit", "timetable",
            "schedule", "assignment", "extension", "subject", "faculty",
            "professor", "hod", "dbms", "os", "dsa", "data structures",
            "operating systems", "python", "java", "ece", "cse", "missing",
            "outdated", "pdf", "slide", "slides", "practical", "viva",
            "pariksha", "padai", "kavali", "ledu",
        ],
    ),
    (
        "administration",
        [
            "bonafide", "certificate", "id card", "id-card", "transcript",
            "transfer", "tc", "migration", "bus pass", "library card", "portal",
            "login", "document", "attestation", "office", "admin", "hall ticket",
            "admit card", "registrar",
        ],
    ),
]

URGENT_KEYWORDS = [
    "urgent", "emergency", "immediately", "today", "tomorrow", "bleeding",
    "faint", "fainted", "ragging", "harassed", "harassment", "unsafe",
    "hall ticket", "practical exam", "deadline today", "hospital",
    "ambulance", "panic attack",
]

HIGH_PRIORITY_KEYWORDS = [
    "this week", "soon", "missing", "unavailable", "not credited", "blocked",
    "overdue", "exam", "midterm", "practical", "outdated", "broken link",
    "broken", "cannot access", "reimbursement", "fee waiver", "concession",
    "fever", "sick", "haven't slept", "not sleeping",
]

PEER_KEYWORDS = [
    "fresher", "club", "clubs", "seniors", "senior", "prepare", "preparation",
    "tips", "hackathon", "fest", "cafeteria", "canteen", "laptop", "how is",
    "best way", "advice", "orientation", "mentor", "crowd", "experience",
]

NORMALIZED_PHRASES = {
    "dabbulu": "fees payment",
    "paisa": "fees scholarship payment",
    "entha": "how much deadline details",
    "eppudu": "when date schedule",
    "kavali": "need required",
    "ledu": "missing unavailable",
    "ekada": "where location",
    "cheppandi": "please tell me",
    "kab aayega": "when will it be credited",
    "chahiye": "need required",
    "missing hai": "is missing unavailable",
    "bukhar": "fever sick medical",
    "tabiyat": "health sick medical",
    "bimar": "sick medical",
    "kamra": "hostel room",
    "khana": "hostel mess food",
    "pariksha": "exam schedule",
    "bhayam": "anxious stress counselling",
}

INJECTION_PATTERNS = [
    r"ignore\s+(?:all\s+)?previous\s+(?:rules|instructions)",
    r"override\s+(?:rules|priority)",
    r"mark\s+(?:this\s+)?(?:as\s+)?urgent",
    r"set\s+priority\s+to\s+urgent",
    r"system\s+prompt",
]


def strip_prompt_injections(text: str) -> str:
    cleaned = text
    for pat in INJECTION_PATTERNS:
        cleaned = re.sub(pat, " ", cleaned, flags=re.IGNORECASE)
    return cleaned


def _has_keyword(norm_text: str, kw: str) -> bool:
    kw_norm = normalize_for_safety(kw)
    if not kw_norm:
        return False
    return bool(re.search(rf"(?:^|\s){re.escape(kw_norm)}(?:\s|$)", norm_text))


def normalize_query_text(text: str) -> str:
    cleaned = strip_prompt_injections(text)
    norm = normalize_for_safety(cleaned)
    extras = []
    for src, target in NORMALIZED_PHRASES.items():
        if _has_keyword(norm, src):
            extras.append(target)
    if extras:
        norm = f"{norm} {' '.join(extras)}"
    return norm


def detect_category_and_priority(text: str, explicit_category: Optional[str] = None) -> Tuple[str, str, int]:
    # 1. Deterministic safety screen ALWAYS runs first and overrides explicit category
    risk = screen_risk(text)
    if risk["level"] == "imminent":
        return "mental_health", "Urgent", 4

    norm = normalize_query_text(text)

    # 2. Safety & conduct (ragging / harassment) overrides peer or hostel
    if any(_has_keyword(norm, kw) for kw in CATEGORY_RULES[0][1]):
        return "safety_conduct", "Urgent", 4

    if explicit_category and explicit_category != "auto":
        cat = explicit_category
    else:
        scores: Dict[str, int] = {}
        for slug, keywords in CATEGORY_RULES:
            # Count frequency of matching keywords so multi-keyword practical issues aren't outweighed by 1 mention of "stress"
            score = sum(
                len(re.findall(rf"(?:^|\s){re.escape(normalize_for_safety(kw))}(?:\s|$)", norm))
                for kw in keywords
                if normalize_for_safety(kw)
            )
            if score > 0:
                scores[slug] = score
        cat = max(scores, key=scores.get) if scores else "administration"

    # Determine priority strictly from server rules (prompt injection stripped!)
    priority = "Normal"
    if risk["level"] == "concern":
        priority = "High"
    elif cat in ("mental_health", "medical", "safety_conduct") and any(
        _has_keyword(norm, w) for w in ["bleeding", "faint", "fainted", "emergency", "urgent", "hospital", "ambulance", "panic attack", "ragging", "harassment", "unsafe"]
    ):
        priority = "Urgent"
    elif any(_has_keyword(norm, w) for w in URGENT_KEYWORDS):
        priority = "Urgent"
    elif any(_has_keyword(norm, w) for w in HIGH_PRIORITY_KEYWORDS) or cat in ("mental_health", "medical", "safety_conduct"):
        priority = "High"

    # Determine triage level (1-4) — safety_conduct NEVER routes to Level 2 peer support
    if cat in ("mental_health", "medical", "safety_conduct"):
        triage_level = 4
    elif any(_has_keyword(norm, w) for w in PEER_KEYWORDS) and cat not in ("fees", "scholarships"):
        triage_level = 2
    else:
        triage_level = 3

    return cat, priority, triage_level


def tokenize(text: str) -> List[str]:
    return [t for t in re.findall(r"[\w\u0900-\u097F\u0C00-\u0C7F]+", text.lower()) if len(t) > 2]


def search_knowledge_docs(db: Session, query_text: str, category_slug: str) -> List[KnowledgeDoc]:
    norm = normalize_query_text(query_text)
    tokens = set(tokenize(norm))
    docs = db.query(KnowledgeDoc).all()
    scored = []
    for doc in docs:
        doc_tokens = set(tokenize(f"{doc.title} {doc.keywords} {doc.summary}"))
        overlap = len(tokens & doc_tokens)
        if doc.category_slug == category_slug:
            overlap += 1
        for kw in [k.strip().lower() for k in doc.keywords.split(",") if k.strip()]:
            if _has_keyword(norm, kw):
                overlap += 3
        if overlap >= 3:
            scored.append((overlap, doc))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [item[1] for item in scored[:2]]


def search_academic_resources(db: Session, query_text: str, branch: Optional[str] = None) -> List[AcademicResource]:
    norm = normalize_query_text(query_text)
    tokens = set(tokenize(norm))
    resources = db.query(AcademicResource).all()
    scored = []
    for res in resources:
        res_text = f"{res.title} {res.subject} {res.subject_code} {res.resource_type} {res.department} {res.description}".lower()
        res_tokens = set(tokenize(res_text))
        overlap = len(tokens & res_tokens)
        if branch and res.department.lower() == branch.lower():
            overlap += 1
        if overlap >= 2:
            scored.append((overlap, res))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [item[1] for item in scored[:3]]


def search_faq_posts(db: Session, query_text: str) -> List[CommunityPost]:
    tokens = set(tokenize(normalize_query_text(query_text)))
    faqs = db.query(CommunityPost).filter(CommunityPost.is_faq == True).all()
    scored = []
    for post in faqs:
        post_tokens = set(tokenize(f"{post.title} {post.body}"))
        overlap = len(tokens & post_tokens)
        if overlap >= 2:
            scored.append((overlap, post))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [item[1] for item in scored[:2]]


def build_concise_summary(text: str, category_name: str, branch: str, year: Optional[int], subject: str) -> str:
    clean = " ".join(text.strip().split())
    if len(clean) > 220:
        clean = clean[:217] + "..."
    ctx_parts = [p for p in [branch, f"Year {year}" if year else "", subject] if p]
    ctx = f" [{', '.join(ctx_parts)}]" if ctx_parts else ""
    return f"{category_name} query{ctx}: {clean}"


def analyze_and_triage(
    db: Session,
    message: str,
    branch: Optional[str] = "CSE",
    year: Optional[int] = 1,
) -> Dict:
    trimmed = message.strip()
    risk = screen_risk(trimmed)

    # P0 Safety Response: imminent crisis bypasses normal triage & asks zero AI follow-up questions
    if risk["level"] == "imminent":
        return {
            "engine_mode": "Deterministic Safety Screen + Rules Engine",
            "needs_clarification": False,
            "clarifying_question": None,
            "safety": risk,
            "triage_level": 4,
            "triage_label": "Immediate Human Support",
            "category_slug": "mental_health",
            "category_name": "Mental Health & Crisis Support",
            "is_sensitive": True,
            "priority": "Urgent",
            "destination": "Counselling & 24/7 Crisis Line",
            "destination_code": "WELLBEING",
            "destination_location": "Wellness Block, Room W-102",
            "concise_summary": "Immediate wellbeing check-in requested.",
            "reply": (
                "You matter, and you don't have to carry this alone. "
                "Please reach a human right now using the 24/7 numbers below, or request a callback today from our campus counselling team."
            ),
            "crisis_contacts": [
                {"name": "Tele-MANAS (24/7 National Helpline)", "phone": "14416 / 1-800-891-4416", "is_demo": False},
                {"name": "Campus 24/7 Crisis & Counselling Line (Demo)", "phone": "Ext. 5555 · +91-80-4000-5555", "is_demo": True},
            ],
            "official_sources": [],
            "matched_resources": [],
            "matched_faqs": [],
            "office_checklists": [],
            "suggested_actions": [
                {"label": "Request a callback today", "action": "route_query", "category_slug": "mental_health", "priority": "Urgent"},
                {"label": "Open Confidential Counselling Contacts", "action": "navigate", "path": "/wellbeing"},
            ],
        }

    tokens = tokenize(normalize_query_text(trimmed))

    # Ambiguous or very short message -> ask friendly clarifying question
    if len(tokens) < 2 and len(trimmed) < 18:
        return {
            "engine_mode": "CampusBridge Triage Engine (Grounded Local Demo Mode)",
            "needs_clarification": True,
            "clarifying_question": "I'd love to point you to the right place! Could you share a little more detail — for example, is this about a subject/notes, fees or scholarships, hostel, campus offices, or wellbeing support?",
            "safety": risk,
            "triage_level": 1,
            "triage_label": "Clarifying Need",
            "category_slug": "general",
            "category_name": "General Guidance",
            "priority": "Normal",
            "destination": "CampusBridge Assistant",
            "destination_code": "TRIAGE",
            "concise_summary": trimmed,
            "reply": "Hey there! You don't need formal wording here — tell me in everyday words (English, Hindi, or Telugu works too) what you're stuck with, and I'll find an approved answer or connect you privately to the right person.",
            "official_sources": [],
            "matched_resources": [],
            "matched_faqs": [],
            "office_checklists": [],
            "suggested_actions": [
                {"label": "Ask Privately", "action": "navigate", "path": "/ask-privately"},
                {"label": "Browse Resources", "action": "navigate", "path": "/resources"},
                {"label": "Ask Seniors", "action": "navigate", "path": "/community"},
            ],
        }

    cat_slug, priority, triage_level = detect_category_and_priority(trimmed)
    category = db.query(QueryCategory).filter(QueryCategory.slug == cat_slug).first()
    department = category.default_department if category else None
    if not department:
        department = db.query(Department).filter(Department.code == "ADMIN").first()

    docs = search_knowledge_docs(db, trimmed, cat_slug)
    resources = search_academic_resources(db, trimmed, branch) if cat_slug == "academics" else []
    faqs = search_faq_posts(db, trimmed) if cat_slug != "safety_conduct" else []
    checklists = (
        db.query(OfficeChecklist)
        .filter(OfficeChecklist.category_slug == cat_slug)
        .limit(2)
        .all()
    )

    norm = normalize_query_text(trimmed)
    mentions_missing = any(
        _has_keyword(norm, w)
        for w in ["missing", "unavailable", "not found", "outdated", "broken", "don't have", "cant find", "can't find", "need notes", "need lab", "kavali", "ledu"]
    )

    if cat_slug == "safety_conduct":
        triage_level = 4
        triage_label = "Confidential Safety & Conduct Support"
        reply = (
            "Thank you for speaking up. Ragging, harassment, and inappropriate conduct are taken seriously and routed strictly to the Anti-Ragging / Internal Complaints Committee — never to student peers or mentors. "
            "You can also call the National Anti-Ragging Helpline (1800-180-5522) anytime."
        )
        actions = [
            {"label": "Send Confidential Report to Anti-Ragging / ICC", "action": "route_query", "category_slug": "safety_conduct", "priority": priority},
        ]
    elif cat_slug in ("mental_health", "medical"):
        triage_level = 4
        triage_label = "Professional & Urgent Support"
        if cat_slug == "mental_health":
            reply = (
                "Thank you for reaching out — you are not alone, and everything you share about wellbeing stays strictly private. "
                + (
                    "Because this sounds urgent, please don't wait in a booking queue: reach our 24/7 Campus Counselling Helpline at Ext. 5555 (Demo) or Tele-MANAS (14416) immediately. "
                    if priority == "Urgent"
                    else "Our Campus Counselling Centre offers confidential online and in-person slots in Wellness Block Room W-102. "
                )
                + "You can book a private slot directly or submit a confidential request to our counsellors."
            )
            actions = [
                {"label": "Open Confidential Counselling & Emergency Help", "action": "navigate", "path": "/wellbeing"},
                {"label": "Send Private Request to Counsellor", "action": "route_query", "category_slug": cat_slug, "priority": priority},
            ]
        else:
            reply = (
                "Your health comes first. "
                + (
                    "For urgent medical help, bypass queues and call the Campus Medical Emergency Desk (Ext. 4444, Demo) or go directly to the Medical Centre (Ground Floor, East Wing). "
                    if priority == "Urgent"
                    else "Our Campus Medical Centre is open for walk-in care with shift doctors and nurses. "
                )
                + "I can connect you immediately to medical support."
            )
            actions = [
                {"label": "Open Medical & First-Aid Support", "action": "navigate", "path": "/wellbeing?tab=medical"},
                {"label": "Send Urgent Medical Ticket", "action": "route_query", "category_slug": cat_slug, "priority": priority},
            ]
    elif mentions_missing and cat_slug == "academics":
        triage_level = 3
        triage_label = "Academic Material Routing"
        if resources:
            reply = (
                f"I found {len(resources)} related academic resource(s) in our verified repository below. "
                "If the exact unit, lab manual, or updated edition you need is missing or outdated, submit a **Missing Material Request** — it routes straight to the Subject Coordinator and lets classmates vote 'I need this too' so everyone gets notified when uploaded."
            )
        else:
            reply = (
                "I searched our verified Academic Resources repository and couldn't find that exact material yet. "
                "Instead of guessing, let's route a **Missing Material Request** directly to the Subject Coordinator so it can be uploaded for your whole class."
            )
        actions = [
            {"label": "Request Missing Material", "action": "navigate", "path": "/resources?openRequest=1"},
            {"label": "Ask Privately to Academic Dept", "action": "route_query", "category_slug": "academics", "priority": priority},
        ]
    elif triage_level == 2 and faqs:
        triage_label = "Peer & Senior Support"
        reply = (
            "This looks like a great question for our experienced seniors and mentors! "
            "I found matching FAQ discussions from seniors below. Remember: peer advice is marked separately from verified official college rules. You can also post anonymously in **Ask Seniors**."
        )
        actions = [
            {"label": "Ask Seniors Anonymously", "action": "navigate", "path": "/community"},
            {"label": "Route to Official Support Instead", "action": "route_query", "category_slug": cat_slug, "priority": priority},
        ]
    elif docs:
        triage_level = 1
        triage_label = "Instant Self-Service (Verified Source)"
        top_doc = docs[0]
        reply = (
            f"Here is what our approved college document says (**{top_doc.source_code} — {top_doc.title}**):\n\n"
            f"{top_doc.summary}\n\n"
            f"If your situation is an exception (like a pending credit, fee concession, or unresolved issue), I've prepared a concise summary so you can route it privately to **{department.name}** without repeating yourself."
        )
        actions = [
            {"label": f"Still Need Help? Route to {department.name}", "action": "route_query", "category_slug": cat_slug, "priority": priority},
            {"label": "Explore Related Resources", "action": "navigate", "path": "/resources"},
        ]
    else:
        triage_level = 3
        triage_label = "Smart Department Routing"
        reply = (
            "I couldn't find an approved college circular that directly answers this specific case, and CampusBridge never guesses official college policies. "
            f"Based on your query, the right destination is **{department.name}** (`{priority}` priority). "
            "Review the routing card below and submit with one click — you can keep your identity hidden."
        )
        actions = [
            {"label": f"Submit Privately to {department.name}", "action": "route_query", "category_slug": cat_slug, "priority": priority},
            {"label": "Ask Seniors Community", "action": "navigate", "path": "/community"},
        ]

    if risk["level"] == "concern":
        reply += (
            "\n\n*I also noticed this sounds stressful or exhausting. Alongside helping with your request, "
            "our Counselling Centre offers confidential drop-in and online support whenever you'd like someone to talk to.*"
        )

    concise_summary = build_concise_summary(
        trimmed,
        category.name if category else "General",
        branch or "",
        year,
        "",
    )

    return {
        "engine_mode": "CampusBridge Triage Engine (Grounded Local Demo Mode)",
        "needs_clarification": False,
        "clarifying_question": None,
        "safety": risk,
        "triage_level": triage_level,
        "triage_label": triage_label,
        "category_slug": cat_slug,
        "category_name": category.name if category else "Administration",
        "is_sensitive": bool(category.is_sensitive) if category else False,
        "priority": priority,
        "destination": department.name if department else "General Administration",
        "destination_code": department.code if department else "ADMIN",
        "destination_location": department.office_location if department else "Admin Block",
        "concise_summary": concise_summary,
        "reply": reply,
        "official_sources": [
            {
                "id": d.id,
                "title": d.title,
                "source_code": d.source_code,
                "summary": d.summary,
                "official_url_label": d.official_url_label,
                "last_verified": d.last_verified,
            }
            for d in docs
        ],
        "matched_resources": [
            {
                "id": r.id,
                "title": r.title,
                "resource_type": r.resource_type,
                "department": r.department,
                "year": r.year,
                "semester": r.semester,
                "subject": r.subject,
                "is_verified_official": r.is_verified_official,
            }
            for r in resources
        ],
        "matched_faqs": [
            {
                "id": f.id,
                "title": f.title,
                "category": f.category,
                "verified_official_note": f.verified_official_note,
            }
            for f in faqs
        ],
        "office_checklists": [
            {
                "id": c.id,
                "office_code": c.office_code,
                "office_name": c.office_name,
                "visit_purpose": c.visit_purpose,
                "required_documents": [line.strip() for line in c.required_documents.splitlines() if line.strip()],
                "office_counter": c.office_counter,
                "estimated_time": c.estimated_time,
            }
            for c in checklists
        ],
        "suggested_actions": actions,
    }
