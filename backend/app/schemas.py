from typing import List, Optional
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str
    password: str


class DemoSwitchRequest(BaseModel):
    role: str


class RegisterRequest(BaseModel):
    email: str
    password: str = Field(min_length=4)
    full_name: str = Field(min_length=2)
    branch: str = "CSE"
    year: int = 1
    semester: int = 1
    hostel_resident: bool = False


class QueryCreateRequest(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    description: str = Field(min_length=2)
    category_slug: Optional[str] = None
    is_anonymous: bool = False
    priority: Optional[str] = None
    branch_context: Optional[str] = ""
    year_context: Optional[int] = None
    subject_context: Optional[str] = ""
    approved_summary: Optional[str] = ""
    contact_preference: Optional[str] = "portal"
    shared_service_ids: Optional[List[int]] = None
    primary_service_id: Optional[int] = None
    secondary_service_id: Optional[int] = None
    route_reason: Optional[str] = ""
    tier: Optional[str] = ""


class TriageV2Request(BaseModel):
    message: str = Field(min_length=2)
    language: Optional[str] = "auto"  # auto, en, hi, te, hinglish, tenglish
    follow_up_answers: Optional[List[str]] = None
    branch: Optional[str] = "CSE"
    year: Optional[int] = 1


class CheckInRequest(BaseModel):
    outcome: str  # yes, partly, no
    note: Optional[str] = ""


class ChangeRouteRequest(BaseModel):
    service_id: int
    reason: Optional[str] = ""


class QueryStatusUpdateRequest(BaseModel):
    status: str  # received, assigned, in_progress, resolved
    assigned_to_id: Optional[int] = None
    priority: Optional[str] = None


class QueryResponseCreateRequest(BaseModel):
    message: str = Field(min_length=2)
    attachment_label: Optional[str] = ""


class AssistantChatRequest(BaseModel):
    message: str = Field(min_length=2)
    branch: Optional[str] = "CSE"
    year: Optional[int] = 1


class MaterialRequestCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    department: str
    year: int
    semester: int
    subject: str
    resource_type: str
    issue_type: str = "missing"
    notes: str = ""
    urgency: str = "Normal"


class FulfillMaterialRequest(BaseModel):
    title: str
    resource_type: str
    description: str
    file_url: Optional[str] = ""
    content_preview: str


class ResourceCreateRequest(BaseModel):
    title: str
    resource_type: str
    department: str
    year: int
    semester: int
    subject: str
    subject_code: str = ""
    description: str = ""
    content_preview: str = ""


class ResourceUpdateRequest(BaseModel):
    title: Optional[str] = None
    resource_type: Optional[str] = None
    subject: Optional[str] = None
    description: Optional[str] = None
    content_preview: Optional[str] = None


class EventCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    event_type: str  # Workshop, Competition, Club Activity, Announcement, Deadline
    organizer: str = Field(min_length=2, max_length=120)
    description: str = Field(min_length=6)
    venue: str = Field(min_length=2, max_length=150)
    event_date: str
    event_time: str
    registration_deadline: str = ""
    capacity: int = 100
    is_registration_open: bool = True
    highlight_badge: str = ""


class EventStatusUpdateRequest(BaseModel):
    is_registration_open: bool


class CommunityPostCreate(BaseModel):
    title: str = Field(min_length=4, max_length=200)
    body: str = Field(min_length=6)
    category: str = "Fresher Doubts"
    is_anonymous: bool = False
    tagged_mentor_id: Optional[int] = None


class CommentCreate(BaseModel):
    body: str = Field(min_length=2)
    is_anonymous: bool = False
    is_official_info: bool = False


class ReportPostRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=250)


class AppointmentBookRequest(BaseModel):
    mode: str = "online"
    confidential_topic: str = Field(min_length=3, max_length=200)
    student_notes: str = ""


class AppointmentStatusUpdate(BaseModel):
    status: str  # confirmed, completed, cancelled
    staff_notes: Optional[str] = None
    location_or_link: Optional[str] = None


class AppointmentFeedbackRequest(BaseModel):
    rating: int = Field(ge=1, le=5)
    note: str = ""


class CounsellingSessionCreateRequest(BaseModel):
    student_id: int
    appointment_id: Optional[int] = None
    session_date: str
    reason_category: str
    presenting_concern: str = Field(min_length=4)
    observations: str = ""
    care_plan_prescribed: str = Field(min_length=4)
    follow_up_recommended: str = ""
    risk_level: str = "Low"  # Low, Moderate, High


class CounsellingSlotCreateRequest(BaseModel):
    slot_date: str
    slot_time: str
    mode: str = "online"


class OfficeChecklistCreateRequest(BaseModel):
    office_code: str
    office_name: str
    category_slug: str = "administration"
    visit_purpose: str = Field(min_length=4, max_length=160)
    required_documents: str = Field(min_length=4)
    office_counter: str = ""
    estimated_time: str = "Same day"
    tips: str = ""


class OfficeChecklistUpdateRequest(BaseModel):
    visit_purpose: Optional[str] = None
    required_documents: Optional[str] = None
    office_counter: Optional[str] = None
    estimated_time: Optional[str] = None
    tips: Optional[str] = None


class FeedbackCreateRequest(BaseModel):
    resolution_status: str  # resolved, partially_resolved, unresolved
    rating: int = Field(ge=1, le=5)
    comment: str = ""
    share_anonymous_experience: bool = False
    experience_story: Optional[str] = ""
    experience_category: Optional[str] = ""
    consent_given: bool = False


class ExperienceModerationRequest(BaseModel):
    is_approved: bool


class HelperConsultRequest(BaseModel):
    model_config = {"extra": "forbid"}

    noticed: List[str] = Field(default_factory=list)
    note_masked: Optional[str] = ""
    urgent: bool = False


class NavigatorRequestCreate(BaseModel):
    contact_method: str = "chat"  # chat | callback | walkin
    timing: str = "asap"  # asap or slot id string
    slot_id: Optional[int] = None
    callback_phone: Optional[str] = ""
    note: Optional[str] = Field(default="", max_length=500)
    is_anonymous: bool = True


class NavigatorRouteToServiceRequest(BaseModel):
    service_id: int
    reason: Optional[str] = ""


class QueryTransferRequest(BaseModel):
    target_service_id: int
    reason: Optional[str] = ""
