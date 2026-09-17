"""
routes/auth.py

Authentication endpoints:
- POST /register  -> create a new user
- POST /login     -> verify credentials, return a JWT
- GET  /me        -> return the currently authenticated user's profile
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database.database import get_db, db_execute, db_commit, db_refresh
from backend.models.user import User
from backend.schemas.user import UserCreate, UserLogin, UserResponse, UserUpdate
from backend.utils.security import hash_password, verify_password
from backend.auth.jwt_handler import create_access_token
from backend.auth.dependencies import get_current_user

router = APIRouter(tags=["Authentication"])


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
@router.post("/auth/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(user_in: UserCreate, db: AsyncSession = Depends(get_db)):
    # Duplicate email check
    result = await db_execute(db, select(User).filter(User.email == user_in.email))
    existing_user = result.scalars().first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")

    new_user = User(
        full_name=user_in.full_name,
        email=user_in.email,
        password_hash=hash_password(user_in.password),
    )
    db.add(new_user)
    await db_commit(db)
    await db_refresh(db, new_user)  # populate new_user.id and new_user.created_at
    return new_user


@router.post("/login")
@router.post("/auth/login")
async def login(credentials: UserLogin, db: AsyncSession = Depends(get_db)):
    result = await db_execute(db, select(User).filter(User.email == credentials.email))
    user = result.scalars().first()

    # Deliberately vague error message — don't reveal whether the email
    # exists or the password was wrong, to avoid leaking account info.
    if not user or not verify_password(credentials.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    access_token = create_access_token(data={"sub": str(user.id)})
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "role": getattr(user, "role", "user"),
            "created_at": user.created_at.isoformat() if user.created_at else None,
        },
    }


@router.get("/me", response_model=UserResponse)
@router.get("/auth/me", response_model=UserResponse)
async def read_current_user(current_user: User = Depends(get_current_user)):
    return current_user


@router.patch("/me", response_model=UserResponse)
@router.patch("/auth/me", response_model=UserResponse)
async def update_current_user(
    update_data: UserUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update current user profile (full name, email)."""
    if update_data.full_name is not None:
        current_user.full_name = update_data.full_name.strip()
    if update_data.email is not None and update_data.email != current_user.email:
        # Check if email is already taken
        result = await db_execute(db, select(User).filter(User.email == update_data.email))
        existing_user = result.scalars().first()
        if existing_user and existing_user.id != current_user.id:
            raise HTTPException(status_code=400, detail="Email already in use by another account")
        current_user.email = update_data.email

    db.add(current_user)
    await db_commit(db)
    await db_refresh(db, current_user)
    return current_user

