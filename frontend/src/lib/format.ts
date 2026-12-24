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
