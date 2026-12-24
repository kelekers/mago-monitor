import type { FeedingPrediction } from "../types/api";

const gramFormatter = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

const kgFormatter = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatGram(grams: number): string {
  return `${gramFormatter.format(grams)} g`;
}

export function formatKg(kg: number): string {
  return `${kgFormatter.format(kg)} kg`;
}

export function getTodayWibIso(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

function parseBackendUtcDate(isoDateTime: string | null | undefined): Date | null {
  if (!isoDateTime) return null;
  const hasTz = /[zZ]|[+-]\d{2}:?\d{2}$/.test(isoDateTime);
  const normalized = hasTz ? isoDateTime : `${isoDateTime}Z`;
  const dt = new Date(normalized);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

/**
 * Format an ISO datetime string (UTC if naive) as compact WIB time:
 * - Same day WIB: "14:32 WIB"
 * - Earlier day WIB: "23 Des, 14:32"
 */
export function formatTimeWib(isoDateTime: string | null | undefined): string | null {
  const dt = parseBackendUtcDate(isoDateTime);
  if (!dt) return null;

  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(dt);
  const y = dateParts.find((p) => p.type === "year")?.value;
  const m = dateParts.find((p) => p.type === "month")?.value;
  const d = dateParts.find((p) => p.type === "day")?.value;
  const isoDay = y && m && d ? `${y}-${m}-${d}` : null;

  const timeParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(dt);
  const hour = timeParts.find((p) => p.type === "hour")?.value;
  const minute = timeParts.find((p) => p.type === "minute")?.value;
  if (!hour || !minute) return null;

  if (isoDay && isoDay !== getTodayWibIso()) {
    const shortDate = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "short",
    }).format(dt);
    return `${shortDate}, ${hour}:${minute}`;
  }

  return `${hour}:${minute} WIB`;
}

/**
 * Full Indonesian date+time in WIB for tooltips: "24 Desember 2026, 07:15 WIB".
 */
export function formatFullDateTimeWib(
  isoDateTime: string | null | undefined,
): string | null {
  const dt = parseBackendUtcDate(isoDateTime);
  if (!dt) return null;

  const dateStr = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(dt);

  const timeParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(dt);
  const hour = timeParts.find((p) => p.type === "hour")?.value;
  const minute = timeParts.find((p) => p.type === "minute")?.value;
  if (!hour || !minute) return dateStr;

  return `${dateStr}, ${hour}:${minute} WIB`;
}

/**
 * Full Indonesian date format: "20 Desember 2026".
 */
export function formatFullDateId(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

/**
 * Short 1-2 word Indonesian label for next feeding time.
 */
export function formatNextFeedShort(prediction: FeedingPrediction): string {
  switch (prediction.feed_status) {
    case "harvest_ready":
      return "Panen!";
    case "no_weight":
      return "Isi larva";
    case "needs_feed":
      return "Sekarang";
    case "soon":
    case "ok": {
      const hrs = prediction.hours_until_next_feed ?? 0;
      if (hrs < 1) return "< 1 jam";
      if (hrs < 24) return `${Math.round(hrs)} jam`;
      const days = Math.round(hrs / 24);
      if (days === 1) return "Besok";
      return `${days} hari`;
    }
  }
}

/**
 * Client-side preview of H+1 daily feed need matching backend formula.
 */
export function estimateDayOneFeedGram(initialLarvaeGram: number): number {
  if (!Number.isFinite(initialLarvaeGram) || initialLarvaeGram <= 0) return 0;
  const raw = (initialLarvaeGram * 250 * 11.27) / 1000;
  return Math.max(50, Math.round(raw / 50) * 50);
}
