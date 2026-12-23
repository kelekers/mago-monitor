export type SensorStatus = "optimal" | "warning" | "danger" | "offline";

export type BatchStatus = "active" | "harvested" | "cancelled";

export type BatchPhase = "hatchery" | "feeding" | "harvest_ready" | "overdue";

export type FeedStatus =
  | "needs_feed"
  | "soon"
  | "ok"
  | "harvest_ready"
  | "no_weight";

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

export interface FeedingPrediction {
  daily_need_gram: number | null;
  recommended_feed_gram: number | null;
  remaining_feed_gram: number | null;
  hours_until_next_feed: number | null;
  next_feed_at: string | null;
  feed_status: FeedStatus;
}

export interface ActiveBatchSummary {
  batch_id: number;
  start_date: string;
  initial_larvae_gram: number | null;
  age_days: number;
  phase: BatchPhase;
  total_feed_gram: number;
  today_feed_gram: number;
  last_feed_gram: number | null;
  last_fed_at: string | null;
  feed_count: number;
  prediction: FeedingPrediction;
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
  code?: string;
  name: string;
  rack_group?: string;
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
  initial_larvae_gram: number;
}

export interface BatchUpdatePayload {
  status?: "harvested" | "cancelled";
  harvest_date?: string | null;
  initial_larvae_gram?: number;
}

export interface BatchResponse {
  id: number;
  box_id: number;
  box: BatchBoxInfo;
  start_date: string;
  initial_larvae_gram: number | null;
  status: BatchStatus;
  harvest_date: string | null;
  age_days: number;
  phase: BatchPhase;
  total_feed_gram: number;
  today_feed_gram: number;
  last_feed_gram: number | null;
  last_fed_at: string | null;
  feed_count: number;
  prediction: FeedingPrediction;
}

export interface FeedingLogCreatePayload {
  amount_gram: number;
  feed_date?: string;
}

export interface FeedingLogResponse {
  id: number;
  batch_id: number;
  feed_date: string;
  amount_gram: number;
  created_at: string;
}

export interface FeedingListResponse {
  batch_id: number;
  total_feed_gram: number;
  today_feed_gram: number;
  items: FeedingLogResponse[];
}

export interface HarvestCreatePayload {
  batch_id: number;
  harvest_date?: string;
  maggot_kg: number;
  kasgot_kg?: number;
}

export interface HarvestResponse {
  id: number;
  batch_id: number;
  box_id: number;
  box_name: string;
  harvest_date: string;
  cycle_days: number;
  initial_larvae_gram: number | null;
  total_feed_gram: number;
  maggot_kg: number;
  kasgot_kg: number;
  created_at: string;
}

export interface HarvestSummary {
  total_maggot_kg: number;
  total_kasgot_kg: number;
  total_count: number;
}

export interface HarvestListResponse {
  items: HarvestResponse[];
  summary: HarvestSummary;
}
