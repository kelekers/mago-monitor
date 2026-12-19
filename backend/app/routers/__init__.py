from app.routers.batches import router as batches_router
from app.routers.boxes import router as boxes_router
from app.routers.cash import router as cash_router
from app.routers.harvests import router as harvests_router
from app.routers.iot import router as iot_router
from app.routers.k3 import router as k3_router
from app.routers.pickets import router as pickets_router
from app.routers.pond_trials import router as pond_trials_router
from app.routers.reports import router as reports_router
from app.routers.waste import router as waste_router

__all__ = [
    "boxes_router",
    "batches_router",
    "iot_router",
    "pickets_router",
    "waste_router",
    "harvests_router",
    "pond_trials_router",
    "cash_router",
    "k3_router",
    "reports_router",
]
