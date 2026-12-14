from datetime import datetime
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from .database import Base


class Role(Base):
    __tablename__ = "roles"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), unique=True, nullable=False)  # student, mentor, staff, counsellor, admin
    display_name = Column(String(100), nullable=False)
    description = Column(Text, default="")

    users = relationship("User", back_populates="role")


class Department(Base):
    __tablename__ = "departments"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(30), unique=True, nullable=False)
    name = Column(String(120), nullable=False)
    category_scope = Column(String(80), nullable=False)
    contact_email = Column(String(120), default="")
    office_location = Column(String(150), default="")
    opening_hours = Column(String(100), default="9:00 AM – 5:00 PM (Mon–Sat)")

    users = relationship("User", back_populates="department")
    queries = relationship("Query", back_populates="routed_department")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(150), unique=True, index=True, nullable=False)
    password_hash = Column(String(256), nullable=False)
    full_name = Column(String(120), nullable=False)
    anon_alias = Column(String(60), nullable=False)  # e.g. "Campus Member #CB-1042"
    role_id = Column(Integer, ForeignKey("roles.id"), nullable=False)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    designation = Column(String(120), default="")
    phone = Column(String(30), default="")
    is_lead_counsellor = Column(Boolean, default=False)
    avatar_color = Column(String(30), default="#0D9488")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    role = relationship("Role", back_populates="users")
    department = relationship("Department", back_populates="users")
    student_profile = relationship("StudentProfile", back_populates="user", uselist=False)


class StudentProfile(Base):
    __tablename__ = "student_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    roll_number = Column(String(40), unique=True, nullable=False)
    branch = Column(String(60), nullable=False)
    year = Column(Integer, nullable=False)
    semester = Column(Integer, nullable=False)
    hostel_resident = Column(Boolean, default=False)
    mentor_bio = Column(Text, default="")
    is_council_member = Column(Boolean, default=False)
    council_role = Column(String(100), default="")
    helpful_points = Column(Integer, default=0)

    user = relationship("User", back_populates="student_profile")


class QueryCategory(Base):
    __tablename__ = "query_categories"

    id = Column(Integer, primary_key=True, index=True)
    slug = Column(String(50), unique=True, nullable=False)
    name = Column(String(100), nullable=False)
    description = Column(Text, default="")
    default_department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    is_sensitive = Column(Boolean, default=False)  # Restricted visibility for mental health, medical, financial

    default_department = relationship("Department")


class Query(Base):
    __tablename__ = "queries"

    id = Column(Integer, primary_key=True, index=True)
    ticket_code = Column(String(20), unique=True, index=True, nullable=False)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    category_id = Column(Integer, ForeignKey("query_categories.id"), nullable=False)
    routed_department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    assigned_to_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    ai_summary = Column(Text, default="")
    triage_level = Column(Integer, default=3)  # 1: Self-service, 2: Peer, 3: Official, 4: Professional/Urgent
    priority = Column(String(20), default="Normal")  # Normal, High, Urgent
    status = Column(String(30), default="received")  # received, assigned, in_progress, resolved
    is_anonymous = Column(Boolean, default=False)
    identity_revealed = Column(Boolean, default=False)
    branch_context = Column(String(60), default="")
    year_context = Column(Integer, nullable=True)
    subject_context = Column(String(120), default="")
    official_source_ref = Column(String(200), default="")
    risk_flag = Column(Boolean, default=False)
    risk_level = Column(String(20), default="none")  # none, concern, imminent
    ticket_anon_alias = Column(String(60), default="")
    approved_summary = Column(Text, default="")
    contact_preference = Column(String(60), default="portal")
    shared_service_ids = Column(String(120), default="")
    route_reason = Column(Text, default="")
    primary_service_id = Column(Integer, ForeignKey("support_services.id"), nullable=True)
    secondary_service_id = Column(Integer, ForeignKey("support_services.id"), nullable=True)
    request_kind = Column(String(40), default="standard")  # standard, third_party_consult, navigator
    routed_from_query_id = Column(Integer, nullable=True)
    redirect_count = Column(Integer, default=0)
    first_contact_promise_at = Column(DateTime, nullable=True)
    first_contact_promise_label = Column(String(100), default="")
    first_contact_at = Column(DateTime, nullable=True)
    checkin_due_at = Column(DateTime, nullable=True)
    checkin_status = Column(String(30), default="pending")  # pending, yes, partly, no
    checkin_note = Column(Text, default="")
    sla_hours = Column(Integer, default=48)
    is_escalated = Column(Boolean, default=False)
    escalated_at = Column(DateTime, nullable=True)
    escalation_reason = Column(String(250), default="")
    escalated_to_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    student = relationship("User", foreign_keys=[student_id])
    assigned_to = relationship("User", foreign_keys=[assigned_to_id])
    escalated_to = relationship("User", foreign_keys=[escalated_to_id])
    primary_service = relationship("SupportService", foreign_keys=[primary_service_id])
    secondary_service = relationship("SupportService", foreign_keys=[secondary_service_id])
    category = relationship("QueryCategory")
    routed_department = relationship("Department", back_populates="queries")
    responses = relationship("QueryResponse", back_populates="query", order_by="QueryResponse.created_at")
    feedback = relationship("Feedback", back_populates="query", uselist=False)


class QueryResponse(Base):
    __tablename__ = "query_responses"

    id = Column(Integer, primary_key=True, index=True)
    query_id = Column(Integer, ForeignKey("queries.id"), nullable=False)
    responder_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    message = Column(Text, nullable=False)
    is_official = Column(Boolean, default=True)
    attachment_label = Column(String(150), default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    query = relationship("Query", back_populates="responses")
    responder = relationship("User")


class AcademicResource(Base):
    __tablename__ = "academic_resources"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    resource_type = Column(String(50), nullable=False)  # Notes, PDF, Syllabus, Question Bank, Lab Manual
    department = Column(String(60), nullable=False)
    year = Column(Integer, nullable=False)
    semester = Column(Integer, nullable=False)
    subject = Column(String(120), nullable=False)
    subject_code = Column(String(30), default="")
    description = Column(Text, default="")
    file_url = Column(String(300), default="")
    content_preview = Column(Text, default="")
    uploaded_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    is_verified_official = Column(Boolean, default=True)
    downloads_count = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

    uploaded_by = relationship("User")


class MaterialRequest(Base):
    __tablename__ = "material_requests"

    id = Column(Integer, primary_key=True, index=True)
    requester_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    coordinator_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    title = Column(String(200), nullable=False)
    department = Column(String(60), nullable=False)
    year = Column(Integer, nullable=False)
    semester = Column(Integer, nullable=False)
    subject = Column(String(120), nullable=False)
    resource_type = Column(String(50), nullable=False)
    issue_type = Column(String(40), default="missing")  # missing, outdated, broken_link
    notes = Column(Text, default="")
    urgency = Column(String(20), default="Normal")
    status = Column(String(30), default="requested")  # requested, in_review, fulfilled
    fulfilled_resource_id = Column(Integer, ForeignKey("academic_resources.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    requester = relationship("User", foreign_keys=[requester_id])
    coordinator = relationship("User", foreign_keys=[coordinator_id])
    fulfilled_resource = relationship("AcademicResource")
    demands = relationship("MaterialRequestDemand", back_populates="material_request")


class MaterialRequestDemand(Base):
    __tablename__ = "material_request_demands"
    __table_args__ = (UniqueConstraint("material_request_id", "user_id", name="uq_request_user_demand"),)

    id = Column(Integer, primary_key=True, index=True)
    material_request_id = Column(Integer, ForeignKey("material_requests.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    material_request = relationship("MaterialRequest", back_populates="demands")
    user = relationship("User")


class CommunityPost(Base):
    __tablename__ = "community_posts"

    id = Column(Integer, primary_key=True, index=True)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    title = Column(String(200), nullable=False)
    body = Column(Text, nullable=False)
    category = Column(String(60), default="Fresher Doubts")
    is_anonymous = Column(Boolean, default=False)
    tagged_mentor_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    is_faq = Column(Boolean, default=False)
    is_reported = Column(Boolean, default=False)
    report_reason = Column(String(250), default="")
    verified_official_note = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    author = relationship("User", foreign_keys=[author_id])
    tagged_mentor = relationship("User", foreign_keys=[tagged_mentor_id])
    comments = relationship("Comment", back_populates="post", order_by="Comment.created_at")


class Comment(Base):
    __tablename__ = "comments"

    id = Column(Integer, primary_key=True, index=True)
    post_id = Column(Integer, ForeignKey("community_posts.id"), nullable=False)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    body = Column(Text, nullable=False)
    is_anonymous = Column(Boolean, default=False)
    is_verified_answer = Column(Boolean, default=False)  # True when senior/mentor/staff gives verified guidance
    is_official_info = Column(Boolean, default=False)  # Clearly separates official college info vs peer opinion
    created_at = Column(DateTime, default=datetime.utcnow)

    post = relationship("CommunityPost", back_populates="comments")
    author = relationship("User")


class Vote(Base):
    __tablename__ = "votes"
    __table_args__ = (UniqueConstraint("user_id", "target_type", "target_id", name="uq_vote_target"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    target_type = Column(String(20), nullable=False)  # post, comment
    target_id = Column(Integer, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class Appointment(Base):
    __tablename__ = "appointments"

    id = Column(Integer, primary_key=True, index=True)
    service_type = Column(String(30), nullable=False)  # counselling, medical, navigator
    staff_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    mode = Column(String(20), default="in_person")  # online, in_person, chat, callback
    can_bring_friend = Column(Boolean, default=False)
    slot_kind = Column(String(30), default="counselling")  # counselling, navigator
    slot_date = Column(String(20), nullable=False)  # YYYY-MM-DD
    slot_time = Column(String(40), nullable=False)  # e.g. 10:30 AM - 11:15 AM
    location_or_link = Column(String(200), default="")
    status = Column(String(30), default="available")  # available, requested, confirmed, completed, cancelled
    confidential_topic = Column(String(200), default="")
    student_notes = Column(Text, default="")
    staff_notes = Column(Text, default="")
    access_feedback_rating = Column(Integer, nullable=True)
    access_feedback_note = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    staff = relationship("User", foreign_keys=[staff_id])
    student = relationship("User", foreign_keys=[student_id])


class CounsellingSession(Base):
    __tablename__ = "counselling_sessions"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    counsellor_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    appointment_id = Column(Integer, ForeignKey("appointments.id"), nullable=True)
    session_date = Column(String(20), nullable=False)
    reason_category = Column(String(80), nullable=False)  # Exam Anxiety, Sleep & Burnout, Adjustment, Family/Personal, etc.
    presenting_concern = Column(Text, nullable=False)
    observations = Column(Text, default="")
    care_plan_prescribed = Column(Text, nullable=False)  # Coping strategies, therapy plan, or specialist referral
    follow_up_recommended = Column(String(120), default="")
    risk_level = Column(String(20), default="Low")  # Low, Moderate, High
    created_at = Column(DateTime, default=datetime.utcnow)

    student = relationship("User", foreign_keys=[student_id])
    counsellor = relationship("User", foreign_keys=[counsellor_id])
    appointment = relationship("Appointment")


class Event(Base):
    __tablename__ = "events"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    event_type = Column(String(40), nullable=False)  # Workshop, Competition, Club Activity, Announcement, Deadline
    organizer = Column(String(120), nullable=False)
    description = Column(Text, nullable=False)
    venue = Column(String(150), nullable=False)
    event_date = Column(String(40), nullable=False)
    event_time = Column(String(50), nullable=False)
    registration_deadline = Column(String(40), default="")
    capacity = Column(Integer, default=100)
    is_registration_open = Column(Boolean, default=True)
    highlight_badge = Column(String(60), default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    registrations = relationship("EventRegistration", back_populates="event")


class EventRegistration(Base):
    __tablename__ = "event_registrations"
    __table_args__ = (UniqueConstraint("event_id", "user_id", name="uq_event_user_reg"),)

    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    status = Column(String(30), default="registered")
    registered_at = Column(DateTime, default=datetime.utcnow)

    event = relationship("Event", back_populates="registrations")
    user = relationship("User")


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    title = Column(String(180), nullable=False)
    message = Column(Text, nullable=False)
    notif_type = Column(String(40), default="info")  # query, material, event, appointment, community
    link_path = Column(String(150), default="/")
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class Feedback(Base):
    __tablename__ = "feedback"

    id = Column(Integer, primary_key=True, index=True)
    query_id = Column(Integer, ForeignKey("queries.id"), unique=True, nullable=False)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    resolution_status = Column(String(30), nullable=False)  # resolved, partially_resolved, unresolved
    rating = Column(Integer, nullable=False)  # 1-5
    comment = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    query = relationship("Query", back_populates="feedback")
    student = relationship("User")


class AnonymousExperience(Base):
    __tablename__ = "anonymous_experiences"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    category_label = Column(String(80), nullable=False)
    story = Column(Text, nullable=False)
    helpful_tag = Column(String(80), default="Supportive & Timely")
    consent_given = Column(Boolean, default=True)
    is_approved = Column(Boolean, default=False)  # Moderated before public display
    created_at = Column(DateTime, default=datetime.utcnow)


class KnowledgeDoc(Base):
    __tablename__ = "knowledge_docs"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    category_slug = Column(String(50), nullable=False)
    source_code = Column(String(100), nullable=False)  # e.g. "Handbook §4.2"
    keywords = Column(Text, nullable=False)
    summary = Column(Text, nullable=False)
    official_url_label = Column(String(150), default="Official College Circular (Demo)")
    last_verified = Column(String(30), default="2026-12-01")


class CampusLocation(Base):
    __tablename__ = "campus_locations"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(20), unique=True, nullable=False)
    name = Column(String(120), nullable=False)
    zone_type = Column(String(50), nullable=False)  # academic, admin, wellbeing, hostel, facility
    floor_info = Column(String(100), default="")
    opening_hours = Column(String(100), default="9:00 AM – 5:00 PM")
    contact_ext = Column(String(60), default="")
    directions = Column(Text, nullable=False)
    svg_x = Column(Float, nullable=False)
    svg_y = Column(Float, nullable=False)
    svg_w = Column(Float, default=130)
    svg_h = Column(Float, default=72)


class FacultyCabin(Base):
    __tablename__ = "faculty_cabins"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    role_title = Column(String(120), nullable=False)
    department = Column(String(80), nullable=False)
    cabin_number = Column(String(30), nullable=False)
    building_code = Column(String(20), ForeignKey("campus_locations.code"), nullable=False)
    floor = Column(String(40), nullable=False)
    visiting_hours = Column(String(100), default="10:00 AM – 4:00 PM")
    email = Column(String(120), default="")


class OfficeChecklist(Base):
    __tablename__ = "office_checklists"

    id = Column(Integer, primary_key=True, index=True)
    office_code = Column(String(20), ForeignKey("campus_locations.code"), nullable=False)
    office_name = Column(String(120), nullable=False)
    category_slug = Column(String(50), default="administration")
    visit_purpose = Column(String(160), nullable=False)
    required_documents = Column(Text, nullable=False)  # newline-separated checklist items
    office_counter = Column(String(120), default="")
    estimated_time = Column(String(80), default="Same day")
    tips = Column(Text, default="")
    updated_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class SupportService(Base):
    __tablename__ = "support_services"

    id = Column(Integer, primary_key=True, index=True)
    slug = Column(String(60), unique=True, nullable=False)
    name = Column(String(120), nullable=False)
    who_it_is_for = Column(Text, nullable=False)
    how_to_access = Column(Text, nullable=False)
    hours = Column(String(120), nullable=False)
    typical_wait_days = Column(Integer, default=1)
    current_wait_days = Column(Integer, default=1)
    referral_needed = Column(Boolean, default=False)
    contact_channel = Column(String(160), nullable=False)
    location = Column(String(160), nullable=False)
    is_crisis = Column(Boolean, default=False)
    languages = Column(String(120), default="English, Hindi, Telugu")
    department_code = Column(String(30), nullable=True)
    access_type = Column(String(20), default="request")  # direct | request
    out_of_hours_alternative = Column(String(250), default="")
    interim_options = Column(Text, default="")  # JSON list of verified while-you-wait options
