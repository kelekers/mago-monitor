import type {
  BatchCreatePayload,
  BatchResponse,
  BatchStatus,
  BatchUpdatePayload,
  BoxCreatePayload,
  BoxResponse,
  BoxUpdatePayload,
  CashListResponse,
  CashTransactionCreatePayload,
  CashTransactionResponse,
  CashTxType,
  HarvestCreatePayload,
  HarvestListResponse,
  HarvestResponse,
  HealthResponse,
  K3ChecklistCreatePayload,
  K3ChecklistResponse,
  K3ListResponse,
  PicketCreatePayload,
  PicketResponse,
  PicketTodayResponse,
  PicketUpdatePayload,
  PondTrialCreatePayload,
  PondTrialListResponse,
  PondTrialResponse,
  ReminderItem,
  ReportDataset,
  ReportSummaryResponse,
  SensorHistoryResponse,
  SensorLatestResponse,
  ShiftType,
  WasteListResponse,
  WasteLogCreatePayload,
  WasteLogResponse,
  WasteSource,
} from "../types/api";

const RAW_API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD ? "/api" : "http://localhost:8000/api");

export const API_BASE_URL = RAW_API_BASE_URL.replace(/\/+$/, "");

const REQUEST_TIMEOUT_MS = 10_000;

export class ApiError extends Error {
  readonly status?: number;
  readonly isNetworkError: boolean;

  constructor(
    message: string,
    options?: { status?: number; isNetworkError?: boolean },
  ) {
    super(message);
    this.name = "ApiError";
    this.status = options?.status;
    this.isNetworkError = options?.isNetworkError ?? false;
  }
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${API_BASE_URL}${normalizedPath}`;

  const hasBody = init?.body !== undefined && init?.body !== null;

  try {
    const response = await fetch(url, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(hasBody ? { "Content-Type": "application/json" } : {}),
        ...(init?.headers ?? {}),
      },
      signal: init?.signal ?? controller.signal,
    });

    if (!response.ok) {
      let detail = `Server merespons dengan status ${response.status}.`;
      try {
        const errorBody = (await response.json()) as { detail?: unknown };
        if (typeof errorBody.detail === "string" && errorBody.detail.trim()) {
          detail = errorBody.detail;
        }
      } catch {
        // Ignore JSON parse failure on non-JSON error responses
      }
      throw new ApiError(detail, {
        status: response.status,
        isNetworkError: false,
      });
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError(
        "Koneksi ke server melebihi batas waktu. Periksa jaringan Wi-Fi atau pastikan server backend sudah berjalan.",
        { isNetworkError: true },
      );
    }

    throw new ApiError(
      "Tidak dapat terhubung ke server MAGO-Monitor. Pastikan server backend menyala dan koneksi internet/Wi-Fi stabil.",
      { isNetworkError: true },
    );
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function getHealth(): Promise<HealthResponse> {
  return fetchJson<HealthResponse>("/health");
}

export function getLatestSensor(): Promise<SensorLatestResponse> {
  return fetchJson<SensorLatestResponse>("/iot/latest");
}

export function getSensorHistory(hours = 24): Promise<SensorHistoryResponse> {
  return fetchJson<SensorHistoryResponse>(`/iot/history?hours=${hours}`);
}

export function getBoxes(includeInactive = false): Promise<BoxResponse[]> {
  const query = includeInactive ? "?include_inactive=true" : "";
  return fetchJson<BoxResponse[]>(`/boxes${query}`);
}

export function createBox(payload: BoxCreatePayload): Promise<BoxResponse> {
  return fetchJson<BoxResponse>("/boxes", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateBox(
  boxId: number,
  payload: BoxUpdatePayload,
): Promise<BoxResponse> {
  return fetchJson<BoxResponse>(`/boxes/${boxId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function startBatch(payload: BatchCreatePayload): Promise<BatchResponse> {
  return fetchJson<BatchResponse>("/batches", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateBatch(
  batchId: number,
  payload: BatchUpdatePayload,
): Promise<BatchResponse> {
  return fetchJson<BatchResponse>(`/batches/${batchId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function getReminders(): Promise<ReminderItem[]> {
  return fetchJson<ReminderItem[]>("/reminders");
}

export function getPickets(options?: {
  shiftType?: ShiftType | "";
  includeInactive?: boolean;
}): Promise<PicketResponse[]> {
  const params = new URLSearchParams();
  if (options?.shiftType) {
    params.set("shift_type", options.shiftType);
  }
  if (options?.includeInactive) {
    params.set("include_inactive", "true");
  }
  const query = params.toString();
  return fetchJson<PicketResponse[]>(`/pickets${query ? `?${query}` : ""}`);
}

export function getTodayPickets(): Promise<PicketTodayResponse> {
  return fetchJson<PicketTodayResponse>("/pickets/today");
}

export function createPicket(
  payload: PicketCreatePayload,
): Promise<PicketResponse> {
  return fetchJson<PicketResponse>("/pickets", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updatePicket(
  picketId: number,
  payload: PicketUpdatePayload,
): Promise<PicketResponse> {
  return fetchJson<PicketResponse>(`/pickets/${picketId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deletePicket(picketId: number): Promise<void> {
  return fetchJson<void>(`/pickets/${picketId}`, {
    method: "DELETE",
  });
}

export function getBatches(status?: BatchStatus): Promise<BatchResponse[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  return fetchJson<BatchResponse[]>(`/batches${query}`);
}

export function getWasteLogs(options?: {
  source?: WasteSource | "";
  limit?: number;
}): Promise<WasteListResponse> {
  const params = new URLSearchParams();
  if (options?.source) {
    params.set("source", options.source);
  }
  if (options?.limit) {
    params.set("limit", String(options.limit));
  }
  const query = params.toString();
  return fetchJson<WasteListResponse>(`/waste${query ? `?${query}` : ""}`);
}

export function createWasteLog(
  payload: WasteLogCreatePayload,
): Promise<WasteLogResponse> {
  return fetchJson<WasteLogResponse>("/waste", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteWasteLog(logId: number): Promise<void> {
  return fetchJson<void>(`/waste/${logId}`, {
    method: "DELETE",
  });
}

export function getHarvests(): Promise<HarvestListResponse> {
  return fetchJson<HarvestListResponse>("/harvests");
}

export function createHarvest(
  payload: HarvestCreatePayload,
): Promise<HarvestResponse> {
  return fetchJson<HarvestResponse>("/harvests", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteHarvest(harvestId: number): Promise<void> {
  return fetchJson<void>(`/harvests/${harvestId}`, {
    method: "DELETE",
  });
}

export function getPondTrials(): Promise<PondTrialListResponse> {
  return fetchJson<PondTrialListResponse>("/pond-trials");
}

export function createPondTrial(
  payload: PondTrialCreatePayload,
): Promise<PondTrialResponse> {
  return fetchJson<PondTrialResponse>("/pond-trials", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deletePondTrial(trialId: number): Promise<void> {
  return fetchJson<void>(`/pond-trials/${trialId}`, {
    method: "DELETE",
  });
}

export function getCashTransactions(options?: {
  txType?: CashTxType | "";
}): Promise<CashListResponse> {
  const params = new URLSearchParams();
  if (options?.txType) {
    params.set("tx_type", options.txType);
  }
  const query = params.toString();
  return fetchJson<CashListResponse>(`/cash${query ? `?${query}` : ""}`);
}

export function createCashTransaction(
  payload: CashTransactionCreatePayload,
): Promise<CashTransactionResponse> {
  return fetchJson<CashTransactionResponse>("/cash", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteCashTransaction(txId: number): Promise<void> {
  return fetchJson<void>(`/cash/${txId}`, {
    method: "DELETE",
  });
}

export function getK3Logs(limit = 30): Promise<K3ListResponse> {
  return fetchJson<K3ListResponse>(`/k3?limit=${encodeURIComponent(limit)}`);
}

export function createK3Log(
  payload: K3ChecklistCreatePayload,
): Promise<K3ChecklistResponse> {
  return fetchJson<K3ChecklistResponse>("/k3", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteK3Log(checkId: number): Promise<void> {
  return fetchJson<void>(`/k3/${checkId}`, {
    method: "DELETE",
  });
}

export function getReportSummary(): Promise<ReportSummaryResponse> {
  return fetchJson<ReportSummaryResponse>("/reports/summary");
}

function extractCsvFilename(
  contentDisposition: string | null,
  dataset: ReportDataset,
): string {
  if (contentDisposition) {
    const match = contentDisposition.match(/filename="?([^";]+)"?/i);
    if (match?.[1]) {
      return match[1];
    }
  }
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(new Date())
    .replace(/-/g, "");
  return `mago_monitor_${dataset}_${today}.csv`;
}

export async function downloadReportCsv(
  dataset: ReportDataset,
): Promise<string> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS,
  );
  const url = `${API_BASE_URL}/reports/export?dataset=${encodeURIComponent(dataset)}`;

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "text/csv, application/json" },
      signal: controller.signal,
    });

    if (!response.ok) {
      let detail = `Gagal mengunduh laporan CSV (status ${response.status}).`;
      try {
        const errorBody = (await response.json()) as { detail?: unknown };
        if (typeof errorBody.detail === "string" && errorBody.detail.trim()) {
          detail = errorBody.detail;
        }
      } catch {
        // Ignore non-JSON error body
      }
      throw new ApiError(detail, {
        status: response.status,
        isNetworkError: false,
      });
    }

    const blob = await response.blob();
    const filename = extractCsvFilename(
      response.headers.get("Content-Disposition"),
      dataset,
    );

    const objectUrl = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);

    return filename;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError(
        "Pengunduhan CSV melebihi batas waktu. Coba lagi saat koneksi stabil.",
        { isNetworkError: true },
      );
    }
    throw new ApiError(
      "Tidak dapat terhubung ke server untuk mengunduh laporan CSV.",
      { isNetworkError: true },
    );
  } finally {
    window.clearTimeout(timeoutId);
  }
}
