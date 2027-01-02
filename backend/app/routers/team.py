from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import TeamMember, User
from app.schemas import TeamMemberCreate, TeamMemberOut
from app.security import get_optional_user, require_roles

router = APIRouter(prefix="/api/team", tags=["team"])


@router.get("", response_model=list[TeamMemberOut])
def list_team_members(
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> list[TeamMember]:
    require_roles(current_user, {"admin", "lead", "agent"}, "view team members")
    return db.query(TeamMember).order_by(TeamMember.name.asc()).all()


@router.post("", response_model=TeamMemberOut, status_code=status.HTTP_201_CREATED)
def create_team_member(
    payload: TeamMemberCreate,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> TeamMember:
    require_roles(current_user, {"admin", "lead"}, "add team members")
    clean_name = payload.name.strip()
    if len(clean_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Member name must be at least 2 characters",
        )
    existing = (
        db.query(TeamMember)
        .filter(func.lower(TeamMember.name) == clean_name.lower())
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Team member '{clean_name}' already exists",
        )
    member = TeamMember(
        name=clean_name,
        role=payload.role.strip() or "Support Engineer",
        email=payload.email.strip(),
    )
    db.add(member)
    db.commit()
    db.refresh(member)
    return member


@router.delete("/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_team_member(
    member_id: int,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> Response:
    require_roles(current_user, {"admin"}, "remove team members")
    member = db.query(TeamMember).filter(TeamMember.id == member_id).first()
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team member not found")
    db.delete(member)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
