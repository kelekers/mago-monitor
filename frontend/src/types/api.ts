export type SensorStatus = "optimal" | "warning" | "danger" | "offline";

export type BatchStatus = "active" | "harvested" | "cancelled";

export type BatchPhase = "hatchery" | "feeding" | "harvest_ready" | "overdue";

export type ReminderPhase = BatchPhase | "kasgot";

export type ReminderSeverity = "danger" | "warning" | "info";

export type ReminderCategory =
  | "overdue"
  | "harvest_ready"
  | "hatchery_transfer"
  | "kasgot_maturation";

export type DayOfWeek =
  | "Senin"
  | "Selasa"
  | "Rabu"
  | "Kamis"
  | "Jumat"
  | "Sabtu"
  | "Minggu";

export type ShiftType = "sekolah" | "libur";

export interface HealthResponse {
  status: string;
  service: string;
  active_boxes: number;
}

export interface SensorReadingResponse {
  id: number;
  device_id: string;
  temperature_c: number;
  humidity_pct: number;
  recorded_at: string;
}

export interface SensorLatestResponse {
  reading: SensorReadingResponse | null;
  minutes_since_last: number | null;
  is_offline: boolean;
  status: SensorStatus;
  recommendations: string[];
}

export interface SensorHistoryPoint {
  id: number;
  device_id: string;
  temperature_c: number;
  humidity_pct: number;
  recorded_at: string;
}

export interface SensorHistoryResponse {
  hours: number;
  count: number;
  points: SensorHistoryPoint[];
}

export interface ActiveBatchSummary {
  batch_id: number;
  start_date: string;
  egg_gram: number | null;
  notes: string | null;
  age_days: number;
  phase: BatchPhase;
  reminder_text: string;
}

export interface BoxResponse {
  id: number;
  code: string;
  name: string;
  rack_group: string;
  is_active: boolean;
  created_at: string;
  active_batch: ActiveBatchSummary | null;
}

export interface BoxCreatePayload {
  code: string;
  name: string;
  rack_group: string;
  is_active?: boolean;
}

export interface BoxUpdatePayload {
  name?: string;
  rack_group?: string;
  is_active?: boolean;
}

export interface BatchBoxInfo {
  id: number;
  code: string;
  name: string;
  rack_group: string;
  is_active: boolean;
}

export interface BatchCreatePayload {
  box_id: number;
  start_date?: string;
  egg_gram?: number | null;
  notes?: string | null;
}

export interface BatchUpdatePayload {
  status?: "harvested" | "cancelled";
  harvest_date?: string | null;
  notes?: string | null;
}

export interface BatchResponse {
  id: number;
  box_id: number;
  box: BatchBoxInfo;
  start_date: string;
  egg_gram: number | null;
  status: BatchStatus;
  harvest_date: string | null;
  notes: string | null;
  age_days: number;
  phase: BatchPhase;
  reminder_text: string;
}

export interface ReminderItem {
  priority: number;
  severity: ReminderSeverity;
  category: ReminderCategory;
  batch_id: number;
  box_id: number;
  box_code: string;
  box_name: string;
  rack_group: string;
  start_date: string;
  age_days: number;
  phase: ReminderPhase;
  reminder_text: string;
  kasgot_ready_date?: string | null;
}

export interface PicketResponse {
  id: number;
  day_of_week: DayOfWeek;
  pic_name: string;
  shift_type: ShiftType;
  is_active: boolean;
}

export interface PicketCreatePayload {
  day_of_week: DayOfWeek;
  pic_name: string;
  shift_type: ShiftType;
  is_active?: boolean;
}

export interface PicketUpdatePayload {
  day_of_week?: DayOfWeek;
  pic_name?: string;
  shift_type?: ShiftType;
  is_active?: boolean;
}

export interface PicketTodayResponse {
  date_wib: string;
  day_of_week: DayOfWeek;
  sekolah: PicketResponse[];
  libur: PicketResponse[];
  total: number;
}

export type WasteSource = "RUNA" | "MBG" | "LAINNYA";

export interface WasteLogCreatePayload {
  log_date?: string;
  source: WasteSource;
  weight_kg: number;
  pic_name: string;
  notes?: string | null;
}

export interface WasteLogResponse {
  id: number;
  log_date: string;
  source: WasteSource;
  weight_kg: number;
  pic_name: string;
  notes: string | null;
}

export interface WasteSummary {
  total_kg: number;
  by_source: Record<WasteSource, number>;
  monthly_kg: number;
  total_count: number;
}

export interface WasteListResponse {
  items: WasteLogResponse[];
  summary: WasteSummary;
}

export interface HarvestCreatePayload {
  batch_id: number;
  harvest_date?: string;
  fresh_maggot_kg: number;
  roasted_input_kg?: number;
  dry_maggot_kg?: number;
  kasgot_kg?: number;
  kasgot_ready_date?: string | null;
  notes?: string | null;
  mark_batch_harvested?: boolean;
}

export interface HarvestResponse {
  id: number;
  batch_id: number;
  box_id: number | null;
  box_code: string | null;
  box_name: string | null;
  rack_group: string | null;
  harvest_date: string;
  fresh_maggot_kg: number;
  roasted_input_kg: number;
  dry_maggot_kg: number;
  shrinkage_pct: number | null;
  kasgot_kg: number;
  kasgot_ready_date: string | null;
  notes: string | null;
}

export interface HarvestSummary {
  total_fresh_kg: number;
  total_roasted_input_kg: number;
  total_dry_kg: number;
  avg_shrinkage_pct: number | null;
  total_kasgot_kg: number;
  total_count: number;
}

export interface HarvestListResponse {
  items: HarvestResponse[];
  summary: HarvestSummary;
}

export type PondType = "uji" | "kontrol";

export interface PondTrialCreatePayload {
  trial_date?: string;
  partner_name: string;
  pond_type: PondType;
  sample_fish_count: number;
  avg_weight_gram: number;
  pellet_saved_rp?: number;
  mortality_count?: number;
  notes?: string | null;
}

export interface PondTrialResponse {
  id: number;
  trial_date: string;
  partner_name: string;
  pond_type: PondType;
  sample_fish_count: number;
  avg_weight_gram: number;
  pellet_saved_rp: number;
  mortality_count: number;
  notes: string | null;
}

export interface PondTrialSummary {
  avg_weight_uji_gram: number | null;
  avg_weight_kontrol_gram: number | null;
  total_pellet_saved_rp: number;
  mortality_uji: number;
  mortality_kontrol: number;
  partner_count: number;
  total_count: number;
}

export interface PondTrialListResponse {
  items: PondTrialResponse[];
  summary: PondTrialSummary;
}

export type CashTxType = "income" | "expense";

export interface CashTransactionCreatePayload {
  tx_date?: string;
  tx_type: CashTxType;
  category: string;
  amount_rp: number;
  description?: string | null;
}

export interface CashTransactionResponse {
  id: number;
  tx_date: string;
  tx_type: CashTxType;
  category: string;
  amount_rp: number;
  kader_share_rp: number;
  lembaga_share_rp: number;
  ops_share_rp: number;
  description: string | null;
}

export interface CashSummary {
  total_income_rp: number;
  total_expense_rp: number;
  net_balance_rp: number;
  total_kader_share_rp: number;
  total_lembaga_share_rp: number;
  total_ops_share_rp: number;
  remaining_ops_fund_rp: number;
  total_count: number;
}

export interface CashListResponse {
  items: CashTransactionResponse[];
  summary: CashSummary;
}

export interface K3ChecklistCreatePayload {
  check_date?: string;
  pic_name: string;
  gloves_mask: boolean;
  handwash: boolean;
  box_hygiene: boolean;
  gas_hose_safe: boolean;
  notes?: string | null;
}

export interface K3ChecklistResponse {
  id: number;
  check_date: string;
  pic_name: string;
  gloves_mask: boolean;
  handwash: boolean;
  box_hygiene: boolean;
  gas_hose_safe: boolean;
  notes: string | null;
  all_safe: boolean;
}

export interface K3Summary {
  today_completed: boolean;
  today_all_safe: boolean;
  gas_safe_today: boolean;
  total_checks: number;
  compliance_rate_pct: number;
}

export interface K3ListResponse {
  items: K3ChecklistResponse[];
  summary: K3Summary;
}

export type ReportDataset =
  | "summary"
  | "waste"
  | "harvests"
  | "pond_trials"
  | "cash"
  | "sensor"
  | "k3";

export interface ReportSummaryResponse {
  active_boxes_count: number;
  active_batches_count: number;
  harvested_batches_count: number;
  total_waste_kg: number;
  waste_runa_kg: number;
  waste_mbg_kg: number;
  waste_other_kg: number;
  total_fresh_maggot_kg: number;
  total_dry_maggot_kg: number;
  total_kasgot_kg: number;
  avg_temp_c: number | null;
  avg_humidity_pct: number | null;
  sensor_reading_count: number;
  pond_trial_count: number;
  total_pellet_saved_rp: number;
  total_income_rp: number;
  total_expense_rp: number;
  kader_share_rp: number;
  lembaga_share_rp: number;
  ops_share_rp: number;
  remaining_ops_fund_rp: number;
  k3_total_checks: number;
  k3_compliance_rate_pct: number;
}
