export type SensorStatus = "optimal" | "warning" | "danger" | "offline";

export type BatchPhase = "hatchery" | "feeding" | "harvest_ready" | "overdue";

export type ReminderSeverity = "danger" | "warning" | "info";

export type ReminderCategory =
  | "overdue"
  | "harvest_ready"
  | "hatchery_transfer";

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
  phase: BatchPhase;
  reminder_text: string;
}
