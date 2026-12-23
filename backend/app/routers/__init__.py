from app.routers.batches import router as batches_router
from app.routers.boxes import router as boxes_router
from app.routers.harvests import router as harvests_router
from app.routers.iot import router as iot_router

__all__ = [
    "boxes_router",
    "batches_router",
    "harvests_router",
    "iot_router",
]
