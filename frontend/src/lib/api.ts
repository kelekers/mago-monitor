import type {
  BatchCreatePayload,
  BatchResponse,
  BatchUpdatePayload,
  BoxCreatePayload,
  BoxResponse,
  BoxUpdatePayload,
  FeedingListResponse,
  FeedingLogCreatePayload,
  FeedingLogResponse,
  HarvestCreatePayload,
  HarvestListResponse,
  HarvestResponse,
  SensorLatestResponse,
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
  const timeoutId = window.setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS,
  );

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
      let detail = `Gagal (${response.status}).`;
      try {
        const errorBody = (await response.json()) as { detail?: unknown };
        if (typeof errorBody.detail === "string" && errorBody.detail.trim()) {
          detail = errorBody.detail;
        }
      } catch {
        // Ignore non-JSON error responses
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
      throw new ApiError("Koneksi lambat. Coba lagi.", {
        isNetworkError: true,
      });
    }

    throw new ApiError("Tidak bisa terhubung ke server.", {
      isNetworkError: true,
    });
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function getLatestSensor(): Promise<SensorLatestResponse> {
  return fetchJson<SensorLatestResponse>("/iot/latest");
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

export function getBatchFeedings(
  batchId: number,
): Promise<FeedingListResponse> {
  return fetchJson<FeedingListResponse>(`/batches/${batchId}/feedings`);
}

export function addBatchFeeding(
  batchId: number,
  payload: FeedingLogCreatePayload,
): Promise<FeedingLogResponse> {
  return fetchJson<FeedingLogResponse>(`/batches/${batchId}/feedings`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteBatchFeeding(
  batchId: number,
  feedingId: number,
): Promise<void> {
  return fetchJson<void>(`/batches/${batchId}/feedings/${feedingId}`, {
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
