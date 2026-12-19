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
