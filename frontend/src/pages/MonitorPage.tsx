import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Box,
  CheckCircle2,
  Clock,
  Droplets,
  Info,
  RefreshCw,
  School,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Thermometer,
  Users,
  WifiOff,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  ApiError,
  getBoxes,
  getK3Logs,
  getLatestSensor,
  getReminders,
  getSensorHistory,
  getTodayPickets,
} from "../lib/api";
import type {
  BoxResponse,
  K3Summary,
  PicketTodayResponse,
  ReminderItem,
  SensorHistoryPoint,
  SensorLatestResponse,
  SensorStatus,
} from "../types/api";
import type { BoxesSubTab } from "./BoxesPage";
import type { FinanceSubTab } from "./FinanceK3Page";

const POLL_INTERVAL_MS = 30_000;

type ChartMetric = "temperature" | "humidity";

interface MonitorPageProps {
  refreshSignal: number;
  onStatusChange: (online: boolean | null) => void;
  onRefreshingChange: (refreshing: boolean) => void;
  onNavigateToBoxes: (subTab?: BoxesSubTab) => void;
  onNavigateToFinance: (subTab?: FinanceSubTab) => void;
}

interface ChartDatum {
  timeLabel: string;
  fullTimeWib: string;
  temperature_c: number;
  humidity_pct: number;
}

function formatWibTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function formatWibDateTime(dateInput: Date | string): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "-";
  const formatted = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${formatted} WIB`;
}

function formatRelativeMinutes(minutes: number | null): string {
  if (minutes === null) return "belum ada data";
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${Math.round(minutes)} menit lalu`;
  const hours = Math.floor(minutes / 60);
  const remMins = Math.round(minutes % 60);
  if (remMins === 0) return `${hours} jam lalu`;
  return `${hours} jam ${remMins} menit lalu`;
}

function getTempTone(temp: number | null, isOffline: boolean) {
  if (temp === null || isOffline) {
    return {
      label: isOffline ? "Offline" : "Menunggu",
      valueClass: "text-[#52655A]",
      badgeClass: "bg-[#F1F5F3] text-[#52655A] border-[#D6E4DC]",
      cardBorder: "border-[#D6E4DC]",
    };
  }
  if (temp > 32) {
    return {
      label: "Bahaya",
      valueClass: "text-[#DC2626]",
      badgeClass: "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]",
      cardBorder: "border-[#FCA5A5]",
    };
  }
  if (temp > 30 || temp < 27) {
    return {
      label: "Waspada",
      valueClass: "text-[#D97706]",
      badgeClass: "bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]",
      cardBorder: "border-[#FCD34D]",
    };
  }
  return {
    label: "Optimal",
    valueClass: "text-[#1F6E43]",
    badgeClass: "bg-[#EAF3EE] text-[#1F6E43] border-[#BFE0CD]",
    cardBorder: "border-[#C6DFD1]",
  };
}

function getHumidityTone(hum: number | null, isOffline: boolean) {
  if (hum === null || isOffline) {
    return {
      label: isOffline ? "Offline" : "Menunggu",
      valueClass: "text-[#52655A]",
      badgeClass: "bg-[#F1F5F3] text-[#52655A] border-[#D6E4DC]",
      cardBorder: "border-[#D6E4DC]",
    };
  }
  if (hum < 60 || hum > 75) {
    return {
      label: "Waspada",
      valueClass: "text-[#D97706]",
      badgeClass: "bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]",
      cardBorder: "border-[#FCD34D]",
    };
  }
  if (hum <= 70) {
    return {
      label: "Optimal",
      valueClass: "text-[#1F6E43]",
      badgeClass: "bg-[#EAF3EE] text-[#1F6E43] border-[#BFE0CD]",
      cardBorder: "border-[#C6DFD1]",
    };
  }
  return {
    label: "Aman",
    valueClass: "text-[#2E8B57]",
    badgeClass: "bg-[#EAF3EE] text-[#2E8B57] border-[#BFE0CD]",
    cardBorder: "border-[#C6DFD1]",
  };
}

function getStatusBannerConfig(status: SensorStatus) {
  switch (status) {
    case "danger":
      return {
        label: "Bahaya",
        title: "Tindakan Segera Diperlukan",
        wrapperClass: "bg-[#FEF2F2] border-[#FCA5A5]",
        badgeClass: "bg-[#DC2626] text-white",
        iconColor: "text-[#DC2626]",
        bulletColor: "bg-[#DC2626]",
        Icon: ShieldAlert,
      };
    case "warning":
      return {
        label: "Waspada",
        title: "Rekomendasi Aksi Manual",
        wrapperClass: "bg-[#FFFBEB] border-[#FCD34D]",
        badgeClass: "bg-[#D97706] text-white",
        iconColor: "text-[#D97706]",
        bulletColor: "bg-[#D97706]",
        Icon: AlertTriangle,
      };
    case "optimal":
    default:
      return {
        label: "Optimal",
        title: "Kondisi Kandang Optimal",
        wrapperClass: "bg-[#EAF3EE] border-[#BFE0CD]",
        badgeClass: "bg-[#1F6E43] text-white",
        iconColor: "text-[#1F6E43]",
        bulletColor: "bg-[#1F6E43]",
        Icon: CheckCircle2,
      };
  }
}

function getReminderStyle(severity: ReminderItem["severity"]) {
  switch (severity) {
    case "danger":
      return {
        badge: "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]",
        label: "Mendesak",
        border: "border-l-[#DC2626]",
      };
    case "warning":
      return {
        badge: "bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]",
        label: "Perhatian",
        border: "border-l-[#D97706]",
      };
    default:
      return {
        badge: "bg-[#EAF3EE] text-[#1F6E43] border-[#BFE0CD]",
        label: "Info",
        border: "border-l-[#2E8B57]",
      };
  }
}

export function MonitorPage({
  refreshSignal,
  onStatusChange,
  onRefreshingChange,
  onNavigateToBoxes,
  onNavigateToFinance,
}: MonitorPageProps) {
  const [latest, setLatest] = useState<SensorLatestResponse | null>(null);
  const [historyPoints, setHistoryPoints] = useState<SensorHistoryPoint[]>([]);
  const [boxes, setBoxes] = useState<BoxResponse[]>([]);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [todayPickets, setTodayPickets] = useState<PicketTodayResponse | null>(
    null,
  );
  const [k3Summary, setK3Summary] = useState<K3Summary | null>(null);

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<Date | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [chartMetric, setChartMetric] = useState<ChartMetric>("temperature");

  const fetchAllData = useCallback(
    async (manual = false) => {
      if (manual) {
        setIsRefreshing(true);
      }
      onRefreshingChange(true);

      try {
        const [
          latestRes,
          historyRes,
          boxesRes,
          remindersRes,
          todayPicketsRes,
          k3Res,
        ] = await Promise.all([
          getLatestSensor(),
          getSensorHistory(24),
          getBoxes(false),
          getReminders(),
          getTodayPickets(),
          getK3Logs(1),
        ]);

        setLatest(latestRes);
        setHistoryPoints(historyRes.points);
        setBoxes(boxesRes);
        setReminders(remindersRes);
        setTodayPickets(todayPicketsRes);
        setK3Summary(k3Res.summary);
        setErrorMessage(null);
        setLastFetchedAt(new Date());
        onStatusChange(!latestRes.is_offline && latestRes.reading !== null);
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : "Terjadi kendala saat mengambil data dari server.";
        setErrorMessage(message);
        onStatusChange(false);
      } finally {
        setIsInitialLoading(false);
        setIsRefreshing(false);
        onRefreshingChange(false);
      }
    },
    [onRefreshingChange, onStatusChange],
  );

  // Initial load + 30-second auto-polling with proper cleanup
  useEffect(() => {
    void fetchAllData(false);

    const pollId = window.setInterval(() => {
      void fetchAllData(false);
    }, POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(pollId);
    };
  }, [fetchAllData]);

  // Respond to manual refresh button clicks from the top header
  useEffect(() => {
    if (refreshSignal > 0) {
      void fetchAllData(true);
    }
  }, [refreshSignal, fetchAllData]);

  // Keep relative "X menit lalu" indicator fresh every 30s
  useEffect(() => {
    const tickId = window.setInterval(() => {
      setNowTick(Date.now());
    }, 30_000);
    return () => window.clearInterval(tickId);
  }, []);

  const chartData = useMemo<ChartDatum[]>(() => {
    return historyPoints.map((pt) => ({
      timeLabel: formatWibTime(pt.recorded_at),
      fullTimeWib: formatWibDateTime(pt.recorded_at),
      temperature_c: Number(pt.temperature_c.toFixed(1)),
      humidity_pct: Number(pt.humidity_pct.toFixed(1)),
    }));
  }, [historyPoints]);

  const activeBoxCount = useMemo(
    () => boxes.filter((b) => b.is_active).length,
    [boxes],
  );

  const filledBoxCount = useMemo(
    () => boxes.filter((b) => b.is_active && b.active_batch !== null).length,
    [boxes],
  );

  const topReminders = useMemo(() => reminders.slice(0, 3), [reminders]);

  const isSensorOffline = !latest || latest.is_offline || !latest.reading;
  const currentTemp = latest?.reading?.temperature_c ?? null;
  const currentHumidity = latest?.reading?.humidity_pct ?? null;

  const tempTone = getTempTone(currentTemp, isSensorOffline);
  const humidityTone = getHumidityTone(currentHumidity, isSensorOffline);

  const lastUpdatedLabel = useMemo(() => {
    if (!lastFetchedAt) return "Belum diperbarui";
    const diffMins = Math.max(0, (nowTick - lastFetchedAt.getTime()) / 60_000);
    if (diffMins < 1) {
      return `Terakhir diperbarui baru saja (${formatWibTime(lastFetchedAt.toISOString())} WIB)`;
    }
    return `Terakhir diperbarui ${Math.floor(diffMins)} menit lalu (${formatWibTime(lastFetchedAt.toISOString())} WIB)`;
  }, [lastFetchedAt, nowTick]);

  return (
    <div className="space-y-4">
      {/* Sub-header: Last updated + quick refresh */}
      <div className="flex items-center justify-between gap-2 text-xs text-[#52655A]">
        <div className="flex items-center gap-1.5 min-w-0">
          <Clock className="w-3.5 h-3.5 shrink-0 text-[#2E8B57]" aria-hidden="true" />
          <span className="truncate">{lastUpdatedLabel}</span>
        </div>
        <button
          type="button"
          onClick={() => void fetchAllData(true)}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1 font-semibold text-[#1F6E43] hover:underline shrink-0 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>Muat ulang</span>
        </button>
      </div>

      {/* Network / Server Error Banner */}
      {errorMessage && (
        <section
          role="alert"
          className="rounded-2xl bg-[#FEF2F2] border border-[#FCA5A5] p-4 space-y-3"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert
              className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1 flex-1">
              <h2 className="text-sm font-bold text-[#991B1B]">
                Koneksi Server Terganggu
              </h2>
              <p className="text-sm text-[#7F1D1D] leading-relaxed">
                {errorMessage}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void fetchAllData(true)}
            disabled={isRefreshing}
            className="w-full min-h-[44px] rounded-xl bg-[#DC2626] text-white text-sm font-semibold hover:bg-[#B91C1C] active:scale-[0.99] transition cursor-pointer disabled:opacity-60"
          >
            {isRefreshing ? "Menghubungkan..." : "Coba Hubungkan Ulang"}
          </button>
        </section>
      )}

      {/* Initial Loading Skeleton */}
      {isInitialLoading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Memuat data monitor">
          <div className="h-36 rounded-2xl bg-[#EAF3EE] animate-pulse" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-36 rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] animate-pulse" />
            <div className="h-36 rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] animate-pulse" />
          </div>
          <div className="h-64 rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] animate-pulse" />
        </div>
      ) : (
        <>
          {/* 1. Kartu Status & Rekomendasi Aksi Manual (Paling Atas) */}
          {isSensorOffline ? (
            <section
              aria-label="Peringatan sensor offline"
              className="rounded-2xl bg-[#FEF2F2] border-2 border-[#FCA5A5] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#DC2626] text-white flex items-center justify-center shrink-0">
                    <WifiOff className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-[#DC2626]">
                      Perhatian Perangkat
                    </span>
                    <h2 className="text-base font-bold text-[#1A241E] leading-snug">
                      Sensor Offline / Cek Wi-Fi atau Daya ESP32
                    </h2>
                  </div>
                </div>
              </div>

              <p className="text-sm text-[#4A2525] leading-relaxed">
                {latest?.reading
                  ? `Data terakhir diterima ${formatRelativeMinutes(latest.minutes_since_last)} (${formatWibDateTime(latest.reading.recorded_at)}).`
                  : "Belum ada data pembacaan DHT22 yang masuk dari perangkat ESP32."}
              </p>

              <div className="rounded-xl bg-[#FFFFFF] border border-[#FECACA] p-3 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-[#991B1B]">
                  Langkah Pengecekan Fisik
                </p>
                <ul className="space-y-1.5 text-sm text-[#1A241E]">
                  <li className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626] mt-2 shrink-0" />
                    <span>
                      Pastikan adaptor listrik / kabel USB daya ESP32 terpasang
                      kencang dan lampu indikator menyala.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626] mt-2 shrink-0" />
                    <span>
                      Periksa jaringan Wi-Fi kandang aktif, lalu tekan tombol
                      reset ESP32 jika perlu.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626] mt-2 shrink-0" />
                    <span>
                      Pastikan kabel sensor DHT22 tidak kendur atau lembap
                      terkena air.
                    </span>
                  </li>
                </ul>
              </div>
            </section>
          ) : (
            (() => {
              const cfg = getStatusBannerConfig(latest.status);
              const StatusIcon = cfg.Icon;
              return (
                <section
                  aria-label="Status dan rekomendasi aksi manual"
                  className={`rounded-2xl border p-4 space-y-3 ${cfg.wrapperClass}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <StatusIcon
                        className={`w-5 h-5 shrink-0 ${cfg.iconColor}`}
                        aria-hidden="true"
                      />
                      <h2 className="text-base font-bold text-[#1A241E] truncate">
                        {cfg.title}
                      </h2>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 ${cfg.badgeClass}`}
                    >
                      {cfg.label}
                    </span>
                  </div>

                  <div className="rounded-xl bg-[#FFFFFF] border border-[#D6E4DC]/80 p-3.5">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#52655A] mb-2">
                      Tindakan Manual Kader
                    </p>
                    <ul className="space-y-2">
                      {latest.recommendations.map((rec, idx) => (
                        <li
                          key={`${idx}-${rec.slice(0, 20)}`}
                          className="flex items-start gap-2.5 text-sm font-medium text-[#1A241E] leading-relaxed"
                        >
                          <span
                            className={`w-2 h-2 rounded-full mt-2 shrink-0 ${cfg.bulletColor}`}
                            aria-hidden="true"
                          />
                          <span>{rec}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {latest.reading && (
                    <p className="text-xs text-[#52655A]">
                      Perangkat{" "}
                      <span className="font-semibold text-[#1A241E]">
                        {latest.reading.device_id}
                      </span>{" "}
                      • Data masuk {formatRelativeMinutes(latest.minutes_since_last)} (
                      {formatWibDateTime(latest.reading.recorded_at)})
                    </p>
                  )}
                </section>
              );
            })()
          )}

          {/* 2. Kartu Metrik Utama (Grid 2 Kolom) */}
          <section aria-label="Metrik sensor DHT22" className="grid grid-cols-2 gap-3">
            {/* Suhu Kandang */}
            <div
              className={`rounded-2xl bg-[#FFFFFF] border p-4 flex flex-col justify-between gap-3 ${tempTone.cardBorder}`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52655A]">
                  <Thermometer
                    className="w-4 h-4 text-[#1F6E43]"
                    aria-hidden="true"
                  />
                  <span>Suhu Kandang</span>
                </span>
              </div>

              <div>
                <div
                  className={`text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums ${tempTone.valueClass}`}
                >
                  {currentTemp !== null ? `${currentTemp.toFixed(1)}°C` : "--.-°C"}
                </div>
                <p className="mt-1 text-xs font-medium text-[#52655A]">
                  Optimal: 27–30°C
                </p>
              </div>

              <div>
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold border ${tempTone.badgeClass}`}
                >
                  {tempTone.label}
                </span>
              </div>
            </div>

            {/* Kelembapan */}
            <div
              className={`rounded-2xl bg-[#FFFFFF] border p-4 flex flex-col justify-between gap-3 ${humidityTone.cardBorder}`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52655A]">
                  <Droplets
                    className="w-4 h-4 text-[#2E8B57]"
                    aria-hidden="true"
                  />
                  <span>Kelembapan</span>
                </span>
              </div>

              <div>
                <div
                  className={`text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums ${humidityTone.valueClass}`}
                >
                  {currentHumidity !== null
                    ? `${currentHumidity.toFixed(1)}%`
                    : "--.-%"}
                </div>
                <p className="mt-1 text-xs font-medium text-[#52655A]">
                  Optimal: 60–70%
                </p>
              </div>

              <div>
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold border ${humidityTone.badgeClass}`}
                >
                  {humidityTone.label}
                </span>
              </div>
            </div>
          </section>

          {/* 3. Grafik Tren 24 Jam (Recharts) */}
          <section
            aria-label="Grafik tren 24 jam"
            className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-4 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h2 className="text-base font-bold text-[#1A241E]">
                  Tren 24 Jam Terakhir
                </h2>
                <p className="text-xs text-[#52655A]">
                  Area hijau menunjukkan zona optimal{" "}
                  {chartMetric === "temperature" ? "27–30°C" : "60–70%"}
                </p>
              </div>

              {/* Tab Switch: Suhu vs Kelembapan */}
              <div
                role="tablist"
                aria-label="Pilih metrik grafik"
                className="inline-grid grid-cols-2 p-1 rounded-xl bg-[#EAF3EE] border border-[#C6DFD1] self-start sm:self-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={chartMetric === "temperature"}
                  onClick={() => setChartMetric("temperature")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    chartMetric === "temperature"
                      ? "bg-[#1F6E43] text-white"
                      : "text-[#1F6E43] hover:bg-[#DCECE3]"
                  }`}
                >
                  Suhu (°C)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={chartMetric === "humidity"}
                  onClick={() => setChartMetric("humidity")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    chartMetric === "humidity"
                      ? "bg-[#1F6E43] text-white"
                      : "text-[#1F6E43] hover:bg-[#DCECE3]"
                  }`}
                >
                  Kelembapan (%)
                </button>
              </div>
            </div>

            {chartData.length === 0 ? (
              <div className="rounded-xl bg-[#F8FAF9] border border-dashed border-[#C6DFD1] py-10 px-4 text-center space-y-1.5">
                <Info
                  className="w-6 h-6 text-[#2E8B57] mx-auto"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-[#1A241E]">
                  Belum ada riwayat data dalam 24 jam terakhir
                </p>
                <p className="text-xs text-[#52655A]">
                  Grafik akan muncul otomatis setelah sensor DHT22 mengirim data
                  ke server.
                </p>
              </div>
            ) : (
              <div className="w-full h-[230px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={chartData}
                    margin={{ top: 10, right: 12, left: -16, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#E2ECE6"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="timeLabel"
                      tick={{ fontSize: 11, fill: "#52655A" }}
                      tickLine={false}
                      axisLine={{ stroke: "#D6E4DC" }}
                      minTickGap={24}
                    />
                    <YAxis
                      domain={
                        chartMetric === "temperature"
                          ? [20, 40]
                          : [30, 100]
                      }
                      tick={{ fontSize: 11, fill: "#52655A" }}
                      tickLine={false}
                      axisLine={false}
                      unit={chartMetric === "temperature" ? "°" : "%"}
                    />
                    <ReferenceArea
                      y1={chartMetric === "temperature" ? 27 : 60}
                      y2={chartMetric === "temperature" ? 30 : 70}
                      fill="#EAF3EE"
                      fillOpacity={0.95}
                      stroke="#2E8B57"
                      strokeOpacity={0.35}
                      strokeDasharray="4 4"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#C6DFD1",
                        borderRadius: "12px",
                        fontSize: "12px",
                        color: "#1A241E",
                      }}
                      labelFormatter={(_label, payload) => {
                        const first = payload?.[0]?.payload as
                          | ChartDatum
                          | undefined;
                        return first?.fullTimeWib ?? "";
                      }}
                      formatter={(value) => {
                        const num = Number(value);
                        return chartMetric === "temperature"
                          ? [`${num.toFixed(1)} °C`, "Suhu"]
                          : [`${num.toFixed(1)} %`, "Kelembapan"];
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey={
                        chartMetric === "temperature"
                          ? "temperature_c"
                          : "humidity_pct"
                      }
                      stroke={
                        chartMetric === "temperature" ? "#1F6E43" : "#2E8B57"
                      }
                      strokeWidth={2.5}
                      dot={chartData.length <= 24 ? { r: 3, fill: "#1F6E43" } : false}
                      activeDot={{ r: 5, fill: "#1F6E43" }}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* 4. Ringkasan Operasional Boks & Pengingat Hari Ini */}
          <section
            aria-label="Ringkasan operasional boks dan pengingat"
            className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-4 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Box className="w-5 h-5 text-[#1F6E43]" aria-hidden="true" />
                <h2 className="text-base font-bold text-[#1A241E]">
                  Operasional Boks & Pengingat
                </h2>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#EAF3EE] text-[#1F6E43]">
                {activeBoxCount} Boks Aktif
              </span>
            </div>

            {/* Dynamic Box Stats Strip */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-[#EAF3EE] p-3">
                <p className="text-xs font-medium text-[#52655A]">
                  Total Boks Aktif
                </p>
                <p className="text-2xl font-extrabold text-[#1F6E43] tabular-nums mt-0.5">
                  {activeBoxCount}
                </p>
              </div>
              <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-3">
                <p className="text-xs font-medium text-[#52655A]">
                  Terisi Batch Aktif
                </p>
                <p className="text-2xl font-extrabold text-[#1A241E] tabular-nums mt-0.5">
                  {filledBoxCount}{" "}
                  <span className="text-xs font-semibold text-[#52655A]">
                    / {activeBoxCount}
                  </span>
                </p>
              </div>
            </div>

            {/* Top 3 Reminders */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#52655A] flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-[#2E8B57]" aria-hidden="true" />
                  <span>Pengingat Prioritas Hari Ini</span>
                </h3>
                {reminders.length > 3 && (
                  <span className="text-xs font-semibold text-[#2E8B57]">
                    +{reminders.length - 3} lainnya
                  </span>
                )}
              </div>

              {topReminders.length === 0 ? (
                <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-4 text-center">
                  <p className="text-sm font-medium text-[#52655A]">
                    Belum ada pengingat mendesak hari ini
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {topReminders.map((item) => {
                    const style = getReminderStyle(item.severity);
                    return (
                      <li
                        key={`${item.batch_id}-${item.category}`}
                        className={`rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] border-l-4 p-3 space-y-1.5 ${style.border}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#1A241E]">
                            {item.box_name}{" "}
                            <span className="text-xs font-medium text-[#52655A]">
                              ({item.rack_group} • Hari ke-{item.age_days})
                            </span>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${style.badge}`}
                          >
                            {style.label}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-[#1A241E] leading-relaxed">
                          {item.reminder_text}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Button to Boks tab */}
            <button
              type="button"
              onClick={() => onNavigateToBoxes("boxes")}
              className="w-full min-h-[48px] px-4 rounded-xl bg-[#1F6E43] text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#195A36] active:scale-[0.99] transition cursor-pointer"
            >
              <span>Kelola Semua Boks</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </section>

          {/* 5. Kartu Ringkas Piket Hari Ini */}
          <section
            aria-label="Piket hari ini"
            className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-[#1F6E43]" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-bold text-[#1A241E]">
                    Piket Hari Ini
                  </h2>
                  {todayPickets && (
                    <p className="text-xs font-medium text-[#2E8B57]">
                      Hari {todayPickets.day_of_week} (WIB)
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateToBoxes("pickets")}
                className="text-xs font-bold text-[#1F6E43] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Atur Jadwal</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {todayPickets && todayPickets.total > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[#EAF3EE] border border-[#C6DFD1] p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1F6E43]">
                    <School className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Shift Sekolah</span>
                  </div>
                  <p className="text-sm font-bold text-[#1A241E]">
                    {todayPickets.sekolah.length > 0
                      ? todayPickets.sekolah.map((p) => p.pic_name).join(", ")
                      : "Belum diatur"}
                  </p>
                </div>

                <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#B45309]">
                    <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Shift Libur</span>
                  </div>
                  <p className="text-sm font-bold text-[#1A241E]">
                    {todayPickets.libur.length > 0
                      ? todayPickets.libur.map((p) => p.pic_name).join(", ")
                      : "Belum diatur"}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-3 text-center">
                <p className="text-xs sm:text-sm text-[#52655A]">
                  Belum ada petugas piket yang dijadwalkan untuk hari ini.
                </p>
              </div>
            )}
          </section>

          {/* 6. Indikator Ringkas Status K3 Hari Ini */}
          <section
            aria-label="Status K3 hari ini"
            className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${
              k3Summary?.today_completed && k3Summary.today_all_safe
                ? "bg-[#EAF3EE] border-[#BFE0CD]"
                : k3Summary?.today_completed && !k3Summary.gas_safe_today
                  ? "bg-[#FEF2F2] border-[#FCA5A5]"
                  : "bg-[#FFFBEB] border-[#FCD34D]"
            }`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white ${
                  k3Summary?.today_completed && k3Summary.today_all_safe
                    ? "bg-[#1F6E43]"
                    : k3Summary?.today_completed && !k3Summary.gas_safe_today
                      ? "bg-[#DC2626]"
                      : "bg-[#D97706]"
                }`}
              >
                {k3Summary?.today_completed && k3Summary.today_all_safe ? (
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="w-5 h-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#1A241E]">
                  {k3Summary?.today_completed
                    ? k3Summary.today_all_safe
                      ? "Checklist K3 Hari Ini Aman"
                      : !k3Summary.gas_safe_today
                        ? "K3: Selang Gas Roaster Belum Aman"
                        : "Checklist K3 Hari Ini Perlu Perhatian"
                    : "Checklist K3 Hari Ini Belum Diisi"}
                </h2>
                <p className="text-xs text-[#52655A] mt-0.5">
                  {k3Summary?.today_completed
                    ? k3Summary.today_all_safe
                      ? "APD, kebersihan boks, dan keamanan gas roaster sudah terverifikasi."
                      : "Periksa ulang poin keselamatan sebelum operasional & sangrai."
                    : "Isi checklist APD & cek selang kompor gas sebelum mulai kerja."}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigateToFinance("k3")}
              className={`shrink-0 px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                k3Summary?.today_completed && k3Summary.today_all_safe
                  ? "bg-white text-[#1F6E43] border border-[#BFE0CD] hover:bg-[#F8FAF9]"
                  : k3Summary?.today_completed && !k3Summary.gas_safe_today
                    ? "bg-[#DC2626] text-white hover:bg-[#B91C1C]"
                    : "bg-[#1F6E43] text-white hover:bg-[#195936]"
              }`}
            >
              <span>
                {k3Summary?.today_completed ? "Lihat K3" : "Isi K3"}
              </span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </section>
        </>
      )}
    </div>
  );
}
