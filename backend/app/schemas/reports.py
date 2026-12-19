from pydantic import BaseModel


class ReportSummaryResponse(BaseModel):
    active_boxes_count: int
    active_batches_count: int
    harvested_batches_count: int
    total_waste_kg: float
    waste_runa_kg: float
    waste_mbg_kg: float
    waste_other_kg: float
    total_fresh_maggot_kg: float
    total_dry_maggot_kg: float
    total_kasgot_kg: float
    avg_temp_c: float | None
    avg_humidity_pct: float | None
    sensor_reading_count: int
    pond_trial_count: int
    total_pellet_saved_rp: int
    total_income_rp: int
    total_expense_rp: int
    kader_share_rp: int
    lembaga_share_rp: int
    ops_share_rp: int
    remaining_ops_fund_rp: int
    k3_total_checks: int
    k3_compliance_rate_pct: float
