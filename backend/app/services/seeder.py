from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.biopond import BiopondBox

DEFAULT_BOXES_SPEC: tuple[tuple[str, str, str], ...] = (
    ("BOX-01", "Boks 1", "Rak A"),
    ("BOX-02", "Boks 2", "Rak A"),
    ("BOX-03", "Boks 3", "Rak A"),
    ("BOX-04", "Boks 4", "Rak B"),
    ("BOX-05", "Boks 5", "Rak B"),
    ("BOX-06", "Boks 6", "Rak B"),
    ("BOX-07", "Boks 7", "Rak C"),
    ("BOX-08", "Boks 8", "Rak C"),
    ("BOX-09", "Boks 9", "Rak C"),
    ("BOX-10", "Boks 10", "Rak D"),
    ("BOX-11", "Boks 11", "Rak D"),
    ("BOX-12", "Boks 12", "Rak D"),
)


def seed_default_boxes(db: Session) -> int:
    """Seed 12 initial biopond boxes only when biopond_boxes is empty."""
    existing_count = db.scalar(select(func.count(BiopondBox.id))) or 0
    if existing_count > 0:
        return 0

    boxes = [
        BiopondBox(
            code=code,
            name=name,
            rack_group=rack_group,
            is_active=True,
        )
        for code, name, rack_group in DEFAULT_BOXES_SPEC
    ]
    db.add_all(boxes)
    db.commit()
    return len(boxes)
