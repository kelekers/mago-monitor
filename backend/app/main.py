from contextlib import asynccontextmanager

from fastapi import APIRouter, Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select
from sqlalchemy.orm import Session

import app.models  # noqa: F401 - ensure all SQLAlchemy models are registered on Base.metadata
from app.config import settings
from app.database import Base, SessionLocal, engine, ensure_schema_columns, get_db
from app.models.biopond import BiopondBox
from app.routers import batches_router, boxes_router, harvests_router, iot_router
from app.services.seeder import seed_default_boxes


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns(engine)
    db = SessionLocal()
    try:
        seed_default_boxes(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="0.3.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api_router = APIRouter(prefix="/api")


@api_router.get("/health", tags=["Health"])
def health_check(db: Session = Depends(get_db)) -> dict[str, object]:
    active_boxes = (
        db.scalar(select(func.count(BiopondBox.id)).where(BiopondBox.is_active.is_(True))) or 0
    )
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "active_boxes": active_boxes,
    }


api_router.include_router(boxes_router)
api_router.include_router(batches_router)
api_router.include_router(harvests_router)
api_router.include_router(iot_router)

app.include_router(api_router)
