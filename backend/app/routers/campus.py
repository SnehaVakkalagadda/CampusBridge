from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query as FastQuery
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import CampusLocation, FacultyCabin, OfficeChecklist, User
from ..schemas import OfficeChecklistCreateRequest, OfficeChecklistUpdateRequest

router = APIRouter(prefix="/api/campus", tags=["Campus Map, Cabins & Office Checklists"])


def _serialize_checklist(c: OfficeChecklist) -> dict:
    return {
        "id": c.id,
        "office_code": c.office_code,
        "office_name": c.office_name,
        "category_slug": c.category_slug,
        "visit_purpose": c.visit_purpose,
        "required_documents": [line.strip() for line in c.required_documents.splitlines() if line.strip()],
        "required_documents_raw": c.required_documents,
        "office_counter": c.office_counter,
        "estimated_time": c.estimated_time,
        "tips": c.tips,
        "updated_at": c.updated_at.isoformat() if c.updated_at else "",
    }


@router.get("/locations")
def list_locations(q: Optional[str] = FastQuery(default=None), db: Session = Depends(get_db)):
    locs = db.query(CampusLocation).order_by(CampusLocation.id).all()
    if q:
        needle = q.lower().strip()
        locs = [
            loc
            for loc in locs
            if needle in f"{loc.name} {loc.code} {loc.zone_type} {loc.directions} {loc.floor_info}".lower()
        ]
    return [
        {
            "id": l.id,
            "code": l.code,
            "name": l.name,
            "zone_type": l.zone_type,
            "floor_info": l.floor_info,
            "opening_hours": l.opening_hours,
            "contact_ext": l.contact_ext,
            "directions": l.directions,
            "svg_x": l.svg_x,
            "svg_y": l.svg_y,
            "svg_w": l.svg_w,
            "svg_h": l.svg_h,
        }
        for l in locs
    ]


@router.get("/cabins")
def list_faculty_cabins(
    q: Optional[str] = FastQuery(default=None),
    department: Optional[str] = FastQuery(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(FacultyCabin)
    if department and department != "ALL":
        query = query.filter(FacultyCabin.department == department)
    cabins = query.order_by(FacultyCabin.department, FacultyCabin.name).all()
    if q:
        needle = q.lower().strip()
        cabins = [
            c
            for c in cabins
            if needle in f"{c.name} {c.role_title} {c.department} {c.cabin_number} {c.building_code}".lower()
        ]
    return [
        {
            "id": c.id,
            "name": c.name,
            "role_title": c.role_title,
            "department": c.department,
            "cabin_number": c.cabin_number,
            "building_code": c.building_code,
            "floor": c.floor,
            "visiting_hours": c.visiting_hours,
            "email": c.email,
        }
        for c in cabins
    ]


@router.get("/checklists")
def list_office_checklists(
    office_code: Optional[str] = FastQuery(default=None),
    category_slug: Optional[str] = FastQuery(default=None),
    q: Optional[str] = FastQuery(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(OfficeChecklist)
    if office_code and office_code != "ALL":
        query = query.filter(OfficeChecklist.office_code == office_code)
    if category_slug and category_slug != "ALL":
        query = query.filter(OfficeChecklist.category_slug == category_slug)
    items = query.order_by(OfficeChecklist.office_code, OfficeChecklist.id).all()
    if q:
        needle = q.lower().strip()
        items = [
            c
            for c in items
            if needle in f"{c.office_name} {c.visit_purpose} {c.required_documents} {c.tips}".lower()
        ]
    return [_serialize_checklist(c) for c in items]


@router.post("/checklists")
def create_office_checklist(
    payload: OfficeChecklistCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role.name not in ("staff", "counsellor", "admin"):
        raise HTTPException(status_code=403, detail="Only staff, counsellor, or admin can add office checklists.")

    item = OfficeChecklist(
        office_code=payload.office_code.upper(),
        office_name=payload.office_name.strip(),
        category_slug=payload.category_slug,
        visit_purpose=payload.visit_purpose.strip(),
        required_documents=payload.required_documents.strip(),
        office_counter=payload.office_counter.strip(),
        estimated_time=payload.estimated_time.strip(),
        tips=payload.tips.strip(),
        updated_by_id=current_user.id,
        updated_at=datetime.utcnow(),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _serialize_checklist(item)


@router.patch("/checklists/{checklist_id}")
def update_office_checklist(
    checklist_id: int,
    payload: OfficeChecklistUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role.name not in ("staff", "counsellor", "admin"):
        raise HTTPException(status_code=403, detail="Only staff, counsellor, or admin can update office checklists.")
    item = db.query(OfficeChecklist).filter(OfficeChecklist.id == checklist_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Office checklist not found.")

    if payload.visit_purpose is not None:
        item.visit_purpose = payload.visit_purpose.strip()
    if payload.required_documents is not None:
        item.required_documents = payload.required_documents.strip()
    if payload.office_counter is not None:
        item.office_counter = payload.office_counter.strip()
    if payload.estimated_time is not None:
        item.estimated_time = payload.estimated_time.strip()
    if payload.tips is not None:
        item.tips = payload.tips.strip()
    item.updated_by_id = current_user.id
    item.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(item)
    return _serialize_checklist(item)


@router.delete("/checklists/{checklist_id}")
def delete_office_checklist(
    checklist_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role.name not in ("staff", "counsellor", "admin"):
        raise HTTPException(status_code=403, detail="Only staff, counsellor, or admin can delete office checklists.")
    item = db.query(OfficeChecklist).filter(OfficeChecklist.id == checklist_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Office checklist not found.")
    db.delete(item)
    db.commit()
    return {"ok": True}
