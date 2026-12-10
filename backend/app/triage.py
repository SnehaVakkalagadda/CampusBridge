import re
from typing import Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from .models import AcademicResource, CommunityPost, Department, KnowledgeDoc, OfficeChecklist, QueryCategory


CATEGORY_RULES: List[Tuple[str, List[str]]] = [
    (
        "mental_health",
        [
            "depress", "anxious", "anxiety", "panic", "suicide", "self harm", "self-harm",
            "hopeless", "overwhelmed", "stress", "stressed", "mental", "counsel", "counselling",
            "counseling", "lonely", "crying", "burnout", "breakup", "tension", "mann nahi",
            "bhayam", "sad", "therapy", "therapist", "distress",
        ],
    ),
    (
        "medical",
        [
            "sick", "fever", "injury", "injured", "bleeding", "faint", "emergency", "ambulance",
            "doctor", "medical", "clinic", "first aid", "first-aid", "hospital", "pain", "bukhar",
            "tabiyat", "bimar", "health center", "health centre", "allergy", "fracture", "dizzy",
        ],
    ),
    (
        "fees",
        [
            "fee", "fees", "tuition", "payment", "receipt", "challan", "refund", "reimburse",
            "reimbursement", "waiver", "concession", "fine", "late fee", "installment", "accounts",
            "bank", "upi", "dabbulu", "paisa", "katte", "dues",
        ],
    ),
    (
        "scholarships",
        [
            "scholarship", "merit", "epass", "nsp", "stipend", "fellowship", "post-matric",
            "financial aid", "income certificate", "bursary",
        ],
    ),
    (
        "hostel",
        [
            "hostel", "mess", "room", "warden", "roommate", "curfew", "outpass", "outing",
            "water", "wifi", "wi-fi", "laundry", "food", "ragging", "kamra", "khana", "dorm",
        ],
    ),
    (
        "academics",
        [
            "note", "notes", "syllabus", "lab", "manual", "question bank", "pyq", "exam",
            "midterm", "internal", "attendance", "credit", "timetable", "schedule", "assignment",
            "subject", "faculty", "professor", "hod", "dbms", "os", "dsa", "data structures",
            "operating systems", "python", "java", "ece", "cse", "missing", "outdated", "pdf",
            "slide", "slides", "practical", "viva", "pariksha", "padai", "kavali", "ledu",
        ],
    ),
    (
        "administration",
        [
            "bonafide", "certificate", "id card", "id-card", "transcript", "transfer", "tc",
            "migration", "bus pass", "library card", "portal", "login", "document", "attestation",
            "office", "admin", "hall ticket", "admit card", "registrar",
        ],
    ),
]

URGENT_KEYWORDS = [
    "urgent", "emergency", "immediately", "today", "tomorrow", "suicide", "self-harm",
    "self harm", "bleeding", "faint", "ragging", "harass", "unsafe", "hall ticket",
    "practical exam", "deadline today", "hospital", "ambulance", "panic attack",
]

HIGH_PRIORITY_KEYWORDS = [
    "this week", "soon", "missing", "unavailable", "not credited", "blocked", "overdue",
    "exam", "midterm", "practical", "outdated", "broken link", "broken", "cannot access",
    "reimbursement", "fee waiver", "concession", "fever", "sick",
]

PEER_KEYWORDS = [
    "fresher", "club", "clubs", "seniors", "senior", "prepare", "preparation", "tips",
    "hackathon", "fest", "cafeteria", "canteen", "laptop", "how is", "best way", "advice",
    "orientation", "mentor", "crowd", "experience",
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


def normalize_query_text(text: str) -> str:
    lower = text.lower().strip()
    for src, target in NORMALIZED_PHRASES.items():
        if src in lower:
            lower = f"{lower} {target}"
    return lower


def detect_category_and_priority(text: str, explicit_category: Optional[str] = None) -> Tuple[str, str, int]:
    norm = normalize_query_text(text)

    if explicit_category and explicit_category != "auto":
        cat = explicit_category
    else:
        scores: Dict[str, int] = {}
        for slug, keywords in CATEGORY_RULES:
            score = sum(1 for kw in keywords if kw in norm)
            if score > 0:
                scores[slug] = score
        cat = max(scores, key=scores.get) if scores else "administration"

    # Determine priority
    priority = "Normal"
    if cat in ("mental_health", "medical") and any(
        w in norm for w in ["suicide", "self harm", "self-harm", "bleeding", "faint", "emergency", "panic", "urgent", "hospital", "ambulance"]
    ):
        priority = "Urgent"
    elif any(w in norm for w in URGENT_KEYWORDS):
        priority = "Urgent"
    elif any(w in norm for w in HIGH_PRIORITY_KEYWORDS) or cat in ("mental_health", "medical"):
        priority = "High"

    # Determine triage level (1-4)
    if cat in ("mental_health", "medical"):
        triage_level = 4
    elif any(w in norm for w in PEER_KEYWORDS) and cat not in ("fees", "scholarships"):
        triage_level = 2
    else:
        triage_level = 3

    return cat, priority, triage_level


def tokenize(text: str) -> List[str]:
    return [t for t in re.findall(r"[a-z0-9]+", text.lower()) if len(t) > 2]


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
        # Boost direct keyword phrase match
        for kw in [k.strip().lower() for k in doc.keywords.split(",") if k.strip()]:
            if kw in norm:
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
    tokens = tokenize(normalize_query_text(trimmed))

    # Ambiguous or very short message -> ask friendly clarifying question
    if len(tokens) < 2 and len(trimmed) < 18:
        return {
            "engine_mode": "CampusBridge Triage Engine (Grounded Local Demo Mode)",
            "needs_clarification": True,
            "clarifying_question": "I'd love to point you to the right place! Could you share a little more detail — for example, is this about a subject/notes, fees or scholarships, hostel, campus offices, or wellbeing support?",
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
    faqs = search_faq_posts(db, trimmed)
    checklists = (
        db.query(OfficeChecklist)
        .filter(OfficeChecklist.category_slug == cat_slug)
        .limit(2)
        .all()
    )

    norm = normalize_query_text(trimmed)
    mentions_missing = any(w in norm for w in ["missing", "unavailable", "not found", "outdated", "broken", "don't have", "cant find", "can't find", "need notes", "need lab", "kavali", "ledu"])

    # Level 4: Urgent or Wellbeing/Medical support always prioritizes human care
    if cat_slug in ("mental_health", "medical"):
        triage_level = 4
        triage_label = "Level 4 · Professional & Urgent Support"
        if cat_slug == "mental_health":
            reply = (
                "Thank you for reaching out — you are not alone, and everything you share about wellbeing stays strictly private. "
                + (
                    "Because this sounds urgent, please don't wait in a booking queue: reach our 24/7 Campus Counselling Helpline at Ext. 5555 or Tele-MANAS (14416) immediately. "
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
                    "For urgent medical help, bypass queues and call the Campus Medical Emergency Desk (Ext. 4444) or go directly to the Medical Centre (Ground Floor, East Wing). "
                    if priority == "Urgent"
                    else "Our Campus Medical Centre is open for walk-ins and online/in-person nurse/doctor slots. "
                )
                + "I can connect you immediately to medical support."
            )
            actions = [
                {"label": "Open Medical & First-Aid Support", "action": "navigate", "path": "/wellbeing?tab=medical"},
                {"label": "Send Urgent Medical Ticket", "action": "route_query", "category_slug": cat_slug, "priority": priority},
            ]
    elif mentions_missing and cat_slug == "academics":
        triage_level = 3
        triage_label = "Level 3 · Academic Material Routing"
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
        triage_label = "Level 2 · Peer & Senior Support"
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
        triage_label = "Level 1 · Instant Self-Service (Verified Source)"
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
        triage_label = "Level 3 · Smart Department Routing"
        reply = (
            "I couldn't find an approved college circular that directly answers this specific case, and CampusBridge never guesses official college policies. "
            f"Based on your query, the right destination is **{department.name}** (`{priority}` priority). "
            "Review the routing card below and submit with one click — you can keep your identity hidden."
        )
        actions = [
            {"label": f"Submit Privately to {department.name}", "action": "route_query", "category_slug": cat_slug, "priority": priority},
            {"label": "Ask Seniors Community", "action": "navigate", "path": "/community"},
        ]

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
