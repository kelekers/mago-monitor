import type {
  BoxResponse,
  HealthResponse,
  ReminderItem,
  SensorHistoryResponse,
  SensorLatestResponse,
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

  try {
    const response = await fetch(url, {
      ...init,
      headers: {
        Accept: "application/json",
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

export function getReminders(): Promise<ReminderItem[]> {
  return fetchJson<ReminderItem[]>("/reminders");
}
