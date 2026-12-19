import type {
  BatchCreatePayload,
  BatchResponse,
  BatchUpdatePayload,
  BoxCreatePayload,
  BoxResponse,
  BoxUpdatePayload,
  HealthResponse,
  PicketCreatePayload,
  PicketResponse,
  PicketTodayResponse,
  PicketUpdatePayload,
  ReminderItem,
  SensorHistoryResponse,
  SensorLatestResponse,
  ShiftType,
} from "../types/api";

const RAW_API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api";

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
