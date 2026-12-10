from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query as FastQuery
from sqlalchemy.orm import Session, joinedload

from ..auth import get_current_user
from ..database import get_db
from ..models import (
    AcademicResource,
    MaterialRequest,
    MaterialRequestDemand,
    Notification,
    User,
)
from ..schemas import (
    FulfillMaterialRequest,
    MaterialRequestCreate,
    ResourceCreateRequest,
    ResourceUpdateRequest,
)

router = APIRouter(prefix="/api/resources", tags=["Academic Resources & Requests"])


def _serialize_resource(r: AcademicResource) -> dict:
    return {
        "id": r.id,
        "title": r.title,
        "resource_type": r.resource_type,
        "department": r.department,
        "year": r.year,
        "semester": r.semester,
        "subject": r.subject,
        "subject_code": r.subject_code,
        "description": r.description,
        "file_url": r.file_url,
        "content_preview": r.content_preview,
        "uploaded_by": r.uploaded_by.full_name if r.uploaded_by else "Department Faculty",
        "is_verified_official": r.is_verified_official,
        "downloads_count": r.downloads_count,
        "created_at": r.created_at.isoformat(),
    }


def _serialize_request(mr: MaterialRequest, viewer_id: int) -> dict:
    demand_user_ids = {d.user_id for d in mr.demands}
    return {
        "id": mr.id,
        "title": mr.title,
        "department": mr.department,
        "year": mr.year,
        "semester": mr.semester,
        "subject": mr.subject,
        "resource_type": mr.resource_type,
        "issue_type": mr.issue_type,
        "notes": mr.notes,
        "urgency": mr.urgency,
        "status": mr.status,
        "requester_name": mr.requester.full_name if mr.requester else "Student",
        "coordinator_name": mr.coordinator.full_name if mr.coordinator else "Subject Coordinator",
        "demand_count": len(demand_user_ids),
        "user_has_demanded": viewer_id in demand_user_ids,
        "fulfilled_resource_id": mr.fulfilled_resource_id,
        "created_at": mr.created_at.isoformat(),
    }


@router.get("")
def list_resources(
    q: Optional[str] = FastQuery(default=None),
    department: Optional[str] = FastQuery(default=None),
    year: Optional[int] = FastQuery(default=None),
    semester: Optional[int] = FastQuery(default=None),
    resource_type: Optional[str] = FastQuery(default=None),
    subject: Optional[str] = FastQuery(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(AcademicResource).options(joinedload(AcademicResource.uploaded_by))
    if department and department != "ALL":
        query = query.filter(AcademicResource.department == department)
    if year:
        query = query.filter(AcademicResource.year == year)
    if semester:
        query = query.filter(AcademicResource.semester == semester)
    if resource_type and resource_type != "ALL":
        query = query.filter(AcademicResource.resource_type == resource_type)
    if subject and subject != "ALL":
        query = query.filter(AcademicResource.subject.ilike(f"%{subject}%"))

    items = query.order_by(AcademicResource.created_at.desc()).all()
    if q:
        needle = q.lower().strip()
        items = [
            r
            for r in items
            if needle in f"{r.title} {r.subject} {r.subject_code} {r.description} {r.department} {r.resource_type}".lower()
        ]
    return [_serialize_resource(r) for r in items]


@router.post("/{resource_id}/download")
def record_download(resource_id: int, db: Session = Depends(get_db)):
    res = db.query(AcademicResource).filter(AcademicResource.id == resource_id).first()
    if not res:
        raise HTTPException(status_code=404, detail="Resource not found.")
    res.downloads_count += 1
    db.commit()
    return {"id": res.id, "downloads_count": res.downloads_count}


def _require_academic_staff(user: User):
    is_non_academic_dept = user.department and user.department.code in ("ACCOUNTS", "HOSTEL")
    if user.role.name not in ("staff", "admin") or is_non_academic_dept:
        raise HTTPException(
            status_code=403,
            detail="Only academic faculty or admin can manage study materials.",
        )


@router.post("")
def create_resource(
    payload: ResourceCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role.name != "mentor":
        _require_academic_staff(current_user)

    res = AcademicResource(
        title=payload.title.strip(),
        resource_type=payload.resource_type,
        department=payload.department.upper(),
        year=payload.year,
        semester=payload.semester,
        subject=payload.subject.strip(),
        subject_code=payload.subject_code.strip(),
        description=payload.description.strip(),
        content_preview=payload.content_preview.strip() or payload.description.strip(),
        uploaded_by_id=current_user.id,
        is_verified_official=current_user.role.name in ("staff", "admin"),
    )
    db.add(res)
    db.commit()
    db.refresh(res)
    return _serialize_resource(res)


@router.patch("/{resource_id}")
def update_resource(
    resource_id: int,
    payload: ResourceUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_academic_staff(current_user)
    res = db.query(AcademicResource).filter(AcademicResource.id == resource_id).first()
    if not res:
        raise HTTPException(status_code=404, detail="Resource not found.")

    if payload.title is not None:
        res.title = payload.title.strip()
    if payload.resource_type is not None:
        res.resource_type = payload.resource_type
    if payload.subject is not None:
        res.subject = payload.subject.strip()
    if payload.description is not None:
        res.description = payload.description.strip()
    if payload.content_preview is not None:
        res.content_preview = payload.content_preview.strip()

    db.commit()
    db.refresh(res)
    return _serialize_resource(res)


@router.delete("/{resource_id}")
def delete_resource(
    resource_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_academic_staff(current_user)
    res = db.query(AcademicResource).filter(AcademicResource.id == resource_id).first()
    if not res:
        raise HTTPException(status_code=404, detail="Resource not found.")

    # Clear references from fulfilled material requests before deleting
    db.query(MaterialRequest).filter(MaterialRequest.fulfilled_resource_id == resource_id).update(
        {"fulfilled_resource_id": None}
    )
    db.delete(res)
    db.commit()
    return {"ok": True}


@router.get("/requests")
def list_material_requests(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reqs = (
        db.query(MaterialRequest)
        .options(
            joinedload(MaterialRequest.requester),
            joinedload(MaterialRequest.coordinator),
            joinedload(MaterialRequest.demands),
        )
        .order_by(MaterialRequest.created_at.desc())
        .all()
    )
    return [_serialize_request(mr, current_user.id) for mr in reqs]


@router.post("/requests")
def create_material_request(
    payload: MaterialRequestCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    coordinator = (
        db.query(User)
        .filter(User.email == "prof.sharma@campusbridge.edu")
        .first()
    )
    mr = MaterialRequest(
        requester_id=current_user.id,
        coordinator_id=coordinator.id if coordinator else None,
        title=payload.title.strip(),
        department=payload.department.upper(),
        year=payload.year,
        semester=payload.semester,
        subject=payload.subject.strip(),
        resource_type=payload.resource_type,
        issue_type=payload.issue_type,
        notes=payload.notes.strip(),
        urgency=payload.urgency,
        status="requested",
    )
    db.add(mr)
    db.flush()
    db.add(MaterialRequestDemand(material_request_id=mr.id, user_id=current_user.id))

    if coordinator:
        db.add(
            Notification(
                user_id=coordinator.id,
                title=f"Missing Material Request: {payload.subject}",
                message=f"{payload.title} ({payload.department} Year {payload.year}) requested with {payload.urgency} urgency.",
                notif_type="material",
                link_path="/staff-dashboard",
            )
        )
    db.commit()

    mr = (
        db.query(MaterialRequest)
        .options(
            joinedload(MaterialRequest.requester),
            joinedload(MaterialRequest.coordinator),
            joinedload(MaterialRequest.demands),
        )
        .filter(MaterialRequest.id == mr.id)
        .first()
    )
    return _serialize_request(mr, current_user.id)


@router.post("/requests/{request_id}/need-too")
def toggle_need_too(
    request_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    mr = db.query(MaterialRequest).filter(MaterialRequest.id == request_id).first()
    if not mr:
        raise HTTPException(status_code=404, detail="Material request not found.")

    existing = (
        db.query(MaterialRequestDemand)
        .filter(
            MaterialRequestDemand.material_request_id == request_id,
            MaterialRequestDemand.user_id == current_user.id,
        )
        .first()
    )
    if existing:
        if mr.requester_id != current_user.id:
            db.delete(existing)
    else:
        db.add(MaterialRequestDemand(material_request_id=request_id, user_id=current_user.id))
    db.commit()

    mr = (
        db.query(MaterialRequest)
        .options(
            joinedload(MaterialRequest.requester),
            joinedload(MaterialRequest.coordinator),
            joinedload(MaterialRequest.demands),
        )
        .filter(MaterialRequest.id == request_id)
        .first()
    )
    return _serialize_request(mr, current_user.id)


@router.post("/requests/{request_id}/fulfill")
def fulfill_material_request(
    request_id: int,
    payload: FulfillMaterialRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_academic_staff(current_user)

    mr = (
        db.query(MaterialRequest)
        .options(joinedload(MaterialRequest.demands))
        .filter(MaterialRequest.id == request_id)
        .first()
    )
    if not mr:
        raise HTTPException(status_code=404, detail="Material request not found.")

    res = AcademicResource(
        title=payload.title.strip(),
        resource_type=payload.resource_type,
        department=mr.department,
        year=mr.year,
        semester=mr.semester,
        subject=mr.subject,
        subject_code="",
        description=payload.description.strip(),
        file_url=payload.file_url or "",
        content_preview=payload.content_preview.strip(),
        uploaded_by_id=current_user.id,
        is_verified_official=True,
    )
    db.add(res)
    db.flush()

    mr.status = "fulfilled"
    mr.fulfilled_resource_id = res.id

    notified_users = set()
    for d in mr.demands:
        if d.user_id not in notified_users:
            notified_users.add(d.user_id)
            db.add(
                Notification(
                    user_id=d.user_id,
                    title=f"Requested Material Available: {mr.subject}",
                    message=f"'{res.title}' has been uploaded by {current_user.full_name} and added to Academic Resources.",
                    notif_type="material",
                    link_path="/resources",
                )
            )
    db.commit()
    return {"ok": True, "resource": _serialize_resource(res), "request_id": mr.id}
