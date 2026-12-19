import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Box,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Droplets,
  Info,
  ShieldAlert,
  ShieldCheck,
  Sprout,
  Thermometer,
  TrendingUp,
  Users,
  Wallet,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { MaggotMascot } from "../components/MaggotMascot";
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
const INITIAL_VISIBLE_BOXES = 6;

type ChartMetric = "temperature" | "humidity";

interface MonitorPageProps {
  refreshSignal: number;
  onStatusChange: (online: boolean | null) => void;
  onRefreshingChange: (refreshing: boolean) => void;
  onNavigateToBoxes: (subTab?: BoxesSubTab) => void;
  onNavigateToLogbook: () => void;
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
  })
    .format(date)
    .replace(":", ".");
}

function formatWibFriendlyTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Belum ada data";

  const wibFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const isToday = wibFormatter.format(date) === wibFormatter.format(new Date());
  const timeStr = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);

  if (isToday) {
    return `Hari ini, ${timeStr} WIB`;
  }

  const dateStr = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
  }).format(date);
  return `${dateStr}, ${timeStr} WIB`;
}

function getTempDisplay(temp: number | null, isOffline: boolean) {
  if (temp === null || isOffline) {
    return {
      statusLabel: isOffline ? "Offline" : "Menunggu",
      iconBg: "bg-[#EEF2F0]",
      iconColor: "text-[#64748B]",
      valueColor: "text-[#475569]",
      pillClass: "bg-[#EEF2F0] text-[#475569]",
    };
  }
  if (temp > 32) {
    return {
      statusLabel: "Terlalu Panas",
      iconBg: "bg-[#FEE2E2]",
      iconColor: "text-[#DC2626]",
      valueColor: "text-[#B91C1C]",
      pillClass: "bg-[#FEE2E2] text-[#B91C1C]",
    };
  }
  if (temp > 30) {
    return {
      statusLabel: "Agak Panas",
      iconBg: "bg-[#FEF3C7]",
      iconColor: "text-[#D97706]",
      valueColor: "text-[#B45309]",
      pillClass: "bg-[#FEF3C7] text-[#B45309]",
    };
  }
  if (temp < 27) {
    return {
      statusLabel: "Agak Dingin",
      iconBg: "bg-[#E0F2FE]",
      iconColor: "text-[#0284C7]",
      valueColor: "text-[#0369A1]",
      pillClass: "bg-[#E0F2FE] text-[#0369A1]",
    };
  }
  return {
    statusLabel: "Aman",
    iconBg: "bg-[#E2F5E8]",
    iconColor: "text-[#1E7E45]",
    valueColor: "text-[#123A24]",
    pillClass: "bg-[#E2F5E8] text-[#1A6E3C]",
  };
}

function getHumidityDisplay(hum: number | null, isOffline: boolean) {
  if (hum === null || isOffline) {
    return {
      statusLabel: isOffline ? "Offline" : "Menunggu",
      iconBg: "bg-[#EEF2F0]",
      iconColor: "text-[#64748B]",
      valueColor: "text-[#475569]",
      pillClass: "bg-[#EEF2F0] text-[#475569]",
    };
  }
  if (hum < 60) {
    return {
      statusLabel: "Agak Kering",
      iconBg: "bg-[#FEF3C7]",
      iconColor: "text-[#D97706]",
      valueColor: "text-[#B45309]",
      pillClass: "bg-[#FEF3C7] text-[#B45309]",
    };
  }
  if (hum > 75) {
    return {
      statusLabel: "Terlalu Basah",
      iconBg: "bg-[#FEF3C7]",
      iconColor: "text-[#D97706]",
      valueColor: "text-[#B45309]",
      pillClass: "bg-[#FEF3C7] text-[#B45309]",
    };
  }
  return {
    statusLabel: "Aman",
    iconBg: "bg-[#DFF1FE]",
    iconColor: "text-[#0284C7]",
    valueColor: "text-[#123A24]",
    pillClass: "bg-[#DFF1FE] text-[#0369A1]",
  };
}

function formatFriendlyRecommendation(text: string): string {
  return text.replace(/(\d)\s*C\b/g, "$1°C");
}

function getBannerStyle(status: SensorStatus, isOffline: boolean) {
  if (isOffline) {
    return {
      title: "Sensor Sedang Offline",
      summary: "Periksa colokan listrik atau Wi-Fi di kandang Magobox.",
      containerClass: "bg-[#FEE7E5] border-[#F7B2AC]",
      iconBg: "bg-[#DC2626] text-white",
      titleColor: "text-[#8F1D1D]",
      textColor: "text-[#5C1F1F]",
      bulletColor: "bg-[#DC2626]",
      Icon: WifiOff,
    };
  }
  switch (status) {
    case "danger":
      return {
        title: "Segera Cek Kandang!",
        summary: "Suhu kandang terlalu panas. Segera buka jaring & ventilasi.",
        containerClass: "bg-[#FEE7E5] border-[#F7B2AC]",
        iconBg: "bg-[#DC2626] text-white",
        titleColor: "text-[#8F1D1D]",
        textColor: "text-[#5C1F1F]",
        bulletColor: "bg-[#DC2626]",
        Icon: ShieldAlert,
      };
    case "warning":
      return {
        title: "Rekomendasi Tindakan",
        summary: "Kondisi kandang perlu sedikit penyesuaian.",
        containerClass: "bg-[#FEF1C7] border-[#F5CA63]",
        iconBg: "bg-[#E07112] text-white",
        titleColor: "text-[#7A3A06]",
        textColor: "text-[#53300E]",
        bulletColor: "bg-[#D97706]",
        Icon: AlertTriangle,
      };
    case "optimal":
    default:
      return {
        title: "Kandang Nyaman & Aman",
        summary: "Suhu dan kelembapan pas untuk maggot. Pertahankan sirkulasi udara.",
        containerClass: "bg-[#E8F6EC] border-[#B4E2C4]",
        iconBg: "bg-[#1F8449] text-white",
        titleColor: "text-[#144E2C]",
        textColor: "text-[#224A33]",
        bulletColor: "bg-[#1F8449]",
        Icon: CheckCircle2,
      };
  }
}

function getBoxTileStyle(box: BoxResponse) {
  const batch = box.active_batch;
  if (!batch) {
    return {
      tileClass: "bg-[#F4F7F4] border-[#DCE5DE]",
      dayText: "Kosong",
      dayClass: "text-[13px] font-bold text-[#6A7E72]",
      barColor: "bg-[#D1DDD5]",
      progressPct: 0,
      showCheck: false,
      showAlert: false,
    };
  }

  const pct = Math.min(100, Math.max(12, Math.round((batch.age_days / 21) * 100)));

  switch (batch.phase) {
    case "overdue":
      return {
        tileClass: "bg-[#FEE7E5] border-[#F59E9A]",
        dayText: `H${batch.age_days}`,
        dayClass: "text-xl font-extrabold text-[#B91C1C]",
        barColor: "bg-[#DC2626]",
        progressPct: 100,
        showCheck: false,
        showAlert: true,
      };
    case "harvest_ready":
      return {
        tileClass: "bg-[#FEF5D6] border-[#F2C14E] ring-1 ring-[#F2C14E]/60",
        dayText: `H${batch.age_days}`,
        dayClass: "text-xl font-extrabold text-[#92400E]",
        barColor: "bg-[#D97706]",
        progressPct: 100,
        showCheck: true,
        showAlert: false,
      };
    case "hatchery":
      return {
        tileClass: "bg-[#E8F6FF] border-[#A8DAFC]",
        dayText: `H${batch.age_days}`,
        dayClass: "text-xl font-extrabold text-[#075985]",
        barColor: "bg-[#0EA5E9]",
        progressPct: pct,
        showCheck: false,
        showAlert: false,
      };
    case "feeding":
    default:
      return {
        tileClass: "bg-[#EAF8EE] border-[#B6E3C6]",
        dayText: `H${batch.age_days}`,
        dayClass: "text-xl font-extrabold text-[#165B33]",
        barColor: "bg-[#229A52]",
        progressPct: pct,
        showCheck: false,
        showAlert: false,
      };
  }
}

function getShortReminderLabel(item: ReminderItem): string {
  switch (item.category) {
    case "overdue":
      return `${item.box_name}: segera panen (H${item.age_days})`;
    case "harvest_ready":
      return `${item.box_name}: siap panen sekarang!`;
    case "hatchery_transfer":
      return `${item.box_name}: pindahkan ke Magobox`;
    case "kasgot_maturation":
      return `${item.box_name}: aduk pupuk Kasgot`;
    default:
      return `${item.box_name}: ${item.reminder_text}`;
  }
}

function getShortBoxLabel(box: BoxResponse): string {
  const match = box.name.match(/\d+/);
  if (match && box.name.toLowerCase().includes("boks")) {
    return `Boks ${match[0]}`;
  }
  return box.name.length > 9 ? box.code : box.name;
}

export function MonitorPage({
  refreshSignal,
  onStatusChange,
  onRefreshingChange,
  onNavigateToBoxes,
  onNavigateToLogbook,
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
  const [chartMetric, setChartMetric] = useState<ChartMetric>("temperature");
  const [showMoreTips, setShowMoreTips] = useState(false);
  const [showAllBoxes, setShowAllBoxes] = useState(false);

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
        onStatusChange(!latestRes.is_offline && latestRes.reading !== null);
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : "Tidak bisa terhubung ke server.";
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

  useEffect(() => {
    void fetchAllData(false);

    const pollId = window.setInterval(() => {
      void fetchAllData(false);
    }, POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(pollId);
    };
  }, [fetchAllData]);

  useEffect(() => {
    if (refreshSignal > 0) {
      void fetchAllData(true);
    }
  }, [refreshSignal, fetchAllData]);

  const chartData = useMemo<ChartDatum[]>(() => {
    return historyPoints.map((pt) => ({
      timeLabel: formatWibTime(pt.recorded_at),
      fullTimeWib: formatWibFriendlyTime(pt.recorded_at),
      temperature_c: Number(pt.temperature_c.toFixed(1)),
      humidity_pct: Number(pt.humidity_pct.toFixed(1)),
    }));
  }, [historyPoints]);

  const activeBoxes = useMemo(
    () => boxes.filter((b) => b.is_active),
    [boxes],
  );

  const visibleBoxes = useMemo(() => {
    if (showAllBoxes || activeBoxes.length <= INITIAL_VISIBLE_BOXES) {
      return activeBoxes;
    }
    return activeBoxes.slice(0, INITIAL_VISIBLE_BOXES);
  }, [activeBoxes, showAllBoxes]);

  const nextHarvestBox = useMemo(() => {
    const growing = activeBoxes
      .filter((b) => b.active_batch && b.active_batch.age_days < 18)
      .sort(
        (a, b) =>
          (b.active_batch?.age_days ?? 0) - (a.active_batch?.age_days ?? 0),
      );
    return growing[0] ?? null;
  }, [activeBoxes]);

  const isSensorOffline = !latest || latest.is_offline || !latest.reading;
  const currentTemp = latest?.reading?.temperature_c ?? null;
  const currentHumidity = latest?.reading?.humidity_pct ?? null;

  const tempDisplay = getTempDisplay(currentTemp, isSensorOffline);
  const humidityDisplay = getHumidityDisplay(currentHumidity, isSensorOffline);

  const sensorStatus: SensorStatus = isSensorOffline
    ? "offline"
    : latest.status;
  const bannerStyle = getBannerStyle(sensorStatus, isSensorOffline);
  const BannerIcon = bannerStyle.Icon;

  const mascotMood = isSensorOffline
    ? "sleepy"
    : sensorStatus === "warning" || sensorStatus === "danger"
      ? "warm"
      : "happy";

  const primaryRecommendation = useMemo(() => {
    if (isSensorOffline) {
      return bannerStyle.summary;
    }
    if (sensorStatus === "optimal") {
      return "Suhu dan kelembapan aman. Pastikan sirkulasi udara berjalan baik.";
    }
    const firstRec = latest?.recommendations?.[0];
    return firstRec && firstRec.trim().length > 0
      ? formatFriendlyRecommendation(firstRec)
      : bannerStyle.summary;
  }, [isSensorOffline, sensorStatus, latest, bannerStyle.summary]);

  const extraRecommendations = useMemo(() => {
    if (isSensorOffline) {
      return [
        "Pastikan adaptor listrik ESP32 terpasang kencang.",
        "Cek koneksi Wi-Fi kandang menyala.",
        "Pastikan kabel sensor tidak kendur atau basah.",
      ];
    }
    if (sensorStatus === "optimal") {
      return [];
    }
    return (latest?.recommendations ?? [])
      .slice(1)
      .map(formatFriendlyRecommendation);
  }, [isSensorOffline, sensorStatus, latest]);

  const hasExpandableTips = extraRecommendations.length > 0;

  const picketNames = useMemo(() => {
    if (!todayPickets || todayPickets.total === 0) return [];
    const all = [...todayPickets.sekolah, ...todayPickets.libur].map(
      (p) => p.pic_name,
    );
    return Array.from(new Set(all));
  }, [todayPickets]);

  const topReminder = reminders[0] ?? null;

  const lastReadingTime = latest?.reading
    ? formatWibFriendlyTime(latest.reading.recorded_at)
    : "Menunggu data sensor";

  const k3Status = useMemo(() => {
    if (k3Summary?.today_completed && k3Summary.today_all_safe) {
      return {
        title: "Cek K3 Hari Ini Aman",
        subtitle: "APD, kebersihan & gas aman",
        pill: "Aman",
        rowBg: "bg-[#ECF8F0] border-[#BBE5C8]",
        iconBg: "bg-[#1F8449] text-white",
        pillClass: "bg-[#FFFFFF] text-[#196E3C]",
        Icon: CheckCircle2,
      };
    }
    if (k3Summary?.today_completed && !k3Summary.gas_safe_today) {
      return {
        title: "Cek Selang Gas Roaster!",
        subtitle: "Periksa keamanan gas sebelum sangrai",
        pill: "Periksa",
        rowBg: "bg-[#FEE7E5] border-[#F7B2AC]",
        iconBg: "bg-[#DC2626] text-white",
        pillClass: "bg-[#DC2626] text-white",
        Icon: ShieldAlert,
      };
    }
    return {
      title: "Isi Checklist K3 Hari Ini",
      subtitle: "Cek APD & selang gas dulu",
      pill: "Isi K3",
      rowBg: "bg-[#FEF4D7] border-[#F5CF6E]",
      iconBg: "bg-[#E07B12] text-white",
      pillClass: "bg-[#1F8449] text-white",
      Icon: ShieldCheck,
    };
  }, [k3Summary]);

  const K3RowIcon = k3Status.Icon;

  return (
    <div className="space-y-4">
      {/* Network Error Banner */}
      {errorMessage && (
        <section
          role="alert"
          className="rounded-3xl bg-[#FEE7E5] border border-[#F7B2AC] p-4 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#DC2626] text-white flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-[#8F1D1D]">
                Koneksi Terganggu
              </h2>
              <p className="text-sm text-[#6B2121] line-clamp-2">
                {errorMessage}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void fetchAllData(true)}
            disabled={isRefreshing}
            className="shrink-0 min-h-[44px] px-4 rounded-2xl bg-[#DC2626] text-white text-sm font-bold hover:bg-[#B91C1C] active:scale-95 transition cursor-pointer disabled:opacity-60"
          >
            {isRefreshing ? "..." : "Coba Lagi"}
          </button>
        </section>
      )}

      {/* Initial Loading Skeleton */}
      {isInitialLoading ? (
        <div
          className="space-y-4"
          aria-busy="true"
          aria-label="Memuat data monitor"
        >
          <div className="h-52 rounded-3xl bg-[#E4F4E8] animate-pulse" />
          <div className="h-24 rounded-3xl bg-[#FEF1C7] animate-pulse" />
          <div className="h-60 rounded-3xl bg-white border border-[#DCEAE0] animate-pulse" />
          <div className="h-44 rounded-3xl bg-white border border-[#DCEAE0] animate-pulse" />
        </div>
      ) : (
        <>
          {/* 1. HERO CARD: Data Terbaru (Suhu & Kelembapan + Mascot Magobox) */}
          <section
            aria-label="Data sensor terbaru"
            className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#E4F5E8] via-[#ECF8EE] to-[#DDF1E3] border border-[#C3E5CE] p-4 sm:p-5 shadow-[0_3px_14px_rgba(25,94,52,0.06)]"
          >
            {/* Mascot Illustration in Top Right */}
            <div className="pointer-events-none absolute -top-1 right-1 sm:right-3 select-none">
              <MaggotMascot
                mood={mascotMood}
                className="w-28 h-20 sm:w-32 sm:h-24 drop-shadow-xs"
              />
            </div>

            {/* Card Header */}
            <div className="relative z-10 flex items-center gap-3 pr-24 mb-4">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  isSensorOffline
                    ? "bg-[#FEE4E2] text-[#DC2626]"
                    : "bg-[#FFFFFF]/85 text-[#1F8449]"
                }`}
              >
                {isSensorOffline ? (
                  <WifiOff className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Wifi className="w-5 h-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-extrabold text-[#123321] leading-tight">
                  Data Terbaru
                </h2>
                <p className="text-sm font-semibold text-[#3C624D] truncate">
                  {lastReadingTime}
                </p>
              </div>
            </div>

            {/* Big Readable Metric Cards (Suhu & Kelembapan) */}
            <div className="relative z-10 grid grid-cols-2 gap-3">
              {/* Suhu */}
              <div className="rounded-2xl bg-[#FFFFFF] p-3.5 sm:p-4 shadow-xs border border-[#FFFFFF] flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-1.5">
                  <div
                    className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${tempDisplay.iconBg} ${tempDisplay.iconColor}`}
                  >
                    <Thermometer className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[13px] font-bold ${tempDisplay.pillClass}`}
                  >
                    {tempDisplay.statusLabel}
                  </span>
                </div>

                <div>
                  <div
                    className={`text-[30px] sm:text-4xl font-extrabold tracking-tight tabular-nums leading-none ${tempDisplay.valueColor}`}
                  >
                    {currentTemp !== null
                      ? `${currentTemp.toFixed(1)}°C`
                      : "--°C"}
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-[#496354]">
                    Suhu
                  </p>
                </div>
              </div>

              {/* Kelembapan */}
              <div className="rounded-2xl bg-[#FFFFFF] p-3.5 sm:p-4 shadow-xs border border-[#FFFFFF] flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-1.5">
                  <div
                    className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${humidityDisplay.iconBg} ${humidityDisplay.iconColor}`}
                  >
                    <Droplets className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[13px] font-bold ${humidityDisplay.pillClass}`}
                  >
                    {humidityDisplay.statusLabel}
                  </span>
                </div>

                <div>
                  <div
                    className={`text-[30px] sm:text-4xl font-extrabold tracking-tight tabular-nums leading-none ${humidityDisplay.valueColor}`}
                  >
                    {currentHumidity !== null
                      ? `${currentHumidity.toFixed(1)}%`
                      : "--%"}
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-[#496354]">
                    Kelembapan
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 2. BANNER REKOMENDASI TINDAKAN (Single Glanceable Tip, Expandable if More) */}
          <section
            aria-label="Rekomendasi tindakan"
            className={`rounded-3xl border p-4 transition ${bannerStyle.containerClass}`}
          >
            <button
              type="button"
              onClick={() => {
                if (hasExpandableTips) {
                  setShowMoreTips((prev) => !prev);
                }
              }}
              aria-expanded={hasExpandableTips ? showMoreTips : undefined}
              className={`w-full flex items-center gap-3.5 text-left ${
                hasExpandableTips ? "cursor-pointer" : "cursor-default"
              }`}
            >
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${bannerStyle.iconBg}`}
              >
                <BannerIcon className="w-6 h-6" aria-hidden="true" />
              </div>

              <div className="flex-1 min-w-0">
                <h2
                  className={`text-base font-extrabold leading-snug ${bannerStyle.titleColor}`}
                >
                  {bannerStyle.title}
                </h2>
                <p
                  className={`text-[15px] font-medium leading-snug mt-0.5 ${bannerStyle.textColor}`}
                >
                  {primaryRecommendation}
                </p>
              </div>

              {hasExpandableTips && (
                <span
                  className={`w-9 h-9 rounded-full bg-white/60 flex items-center justify-center shrink-0 ${bannerStyle.titleColor}`}
                  aria-hidden="true"
                >
                  {showMoreTips ? (
                    <ChevronDown className="w-5 h-5" />
                  ) : (
                    <ChevronRight className="w-5 h-5" />
                  )}
                </span>
              )}
            </button>

            {showMoreTips && extraRecommendations.length > 0 && (
              <ul className="mt-3 pt-3 border-t border-black/10 space-y-2">
                {extraRecommendations.map((tip, idx) => (
                  <li
                    key={`${idx}-${tip.slice(0, 16)}`}
                    className={`flex items-start gap-2.5 text-sm font-medium leading-relaxed ${bannerStyle.textColor}`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full mt-2 shrink-0 ${bannerStyle.bulletColor}`}
                      aria-hidden="true"
                    />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 3. GRAFIK TREN 24 JAM */}
          <section
            aria-label="Grafik tren 24 jam"
            className="rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-4 sm:p-5 shadow-[0_2px_10px_rgba(20,41,30,0.03)] space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    chartMetric === "temperature"
                      ? "bg-[#E2F5E8] text-[#1E7E45]"
                      : "bg-[#DFF1FE] text-[#0284C7]"
                  }`}
                >
                  <TrendingUp className="w-5 h-5" aria-hidden="true" />
                </span>
                <h2 className="text-lg font-extrabold text-[#14291E]">
                  Tren 24 Jam
                </h2>
              </div>

              {/* Easy Big Toggle: Suhu vs Lembap */}
              <div
                role="tablist"
                aria-label="Pilih grafik"
                className="inline-grid grid-cols-2 p-1 rounded-2xl bg-[#EFF5F0] border border-[#DCEAE0]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={chartMetric === "temperature"}
                  onClick={() => setChartMetric("temperature")}
                  className={`min-h-[38px] px-3.5 rounded-xl text-sm font-bold transition cursor-pointer ${
                    chartMetric === "temperature"
                      ? "bg-[#1F8449] text-white shadow-xs"
                      : "text-[#3D5B4A] hover:text-[#14291E]"
                  }`}
                >
                  Suhu
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={chartMetric === "humidity"}
                  onClick={() => setChartMetric("humidity")}
                  className={`min-h-[38px] px-3.5 rounded-xl text-sm font-bold transition cursor-pointer ${
                    chartMetric === "humidity"
                      ? "bg-[#0284C7] text-white shadow-xs"
                      : "text-[#3D5B4A] hover:text-[#14291E]"
                  }`}
                >
                  Lembap
                </button>
              </div>
            </div>

            {chartData.length === 0 ? (
              <div className="rounded-2xl bg-[#F6FAF4] border border-dashed border-[#C7DFCE] py-9 px-4 text-center space-y-1.5">
                <Info
                  className="w-6 h-6 text-[#2E8B57] mx-auto"
                  aria-hidden="true"
                />
                <p className="text-base font-bold text-[#14291E]">
                  Belum ada riwayat hari ini
                </p>
                <p className="text-sm text-[#4F685A]">
                  Grafik tampil otomatis saat sensor mengirim data.
                </p>
              </div>
            ) : (
              <>
                <div className="w-full h-[205px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={chartData}
                      margin={{ top: 10, right: 12, left: 2, bottom: 2 }}
                    >
                      <defs>
                        <linearGradient
                          id="tempFillGradient"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="5%"
                            stopColor="#22A055"
                            stopOpacity={0.28}
                          />
                          <stop
                            offset="95%"
                            stopColor="#22A055"
                            stopOpacity={0.02}
                          />
                        </linearGradient>
                        <linearGradient
                          id="humFillGradient"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="5%"
                            stopColor="#0EA5E9"
                            stopOpacity={0.28}
                          />
                          <stop
                            offset="95%"
                            stopColor="#0EA5E9"
                            stopOpacity={0.02}
                          />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="4 4"
                        stroke="#E5EFE8"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="timeLabel"
                        tick={{ fontSize: 12, fill: "#4B6356", fontWeight: 600 }}
                        tickLine={false}
                        axisLine={{ stroke: "#D5E4DA" }}
                        minTickGap={28}
                      />
                      <YAxis
                        domain={
                          chartMetric === "temperature" ? [22, 38] : [35, 95]
                        }
                        tick={{ fontSize: 12, fill: "#4B6356", fontWeight: 600 }}
                        tickLine={false}
                        axisLine={false}
                        unit={chartMetric === "temperature" ? "°C" : "%"}
                        width={48}
                      />
                      <ReferenceArea
                        y1={chartMetric === "temperature" ? 27 : 60}
                        y2={chartMetric === "temperature" ? 30 : 70}
                        fill={
                          chartMetric === "temperature" ? "#DCFCE7" : "#E0F2FE"
                        }
                        fillOpacity={0.55}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#FFFFFF",
                          borderColor: "#C5E2CE",
                          borderRadius: "16px",
                          fontSize: "14px",
                          fontWeight: 600,
                          color: "#14291E",
                          boxShadow: "0 4px 12px rgba(20,41,30,0.08)",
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
                      <Area
                        type="monotone"
                        dataKey={
                          chartMetric === "temperature"
                            ? "temperature_c"
                            : "humidity_pct"
                        }
                        stroke={
                          chartMetric === "temperature" ? "#1E874B" : "#0284C7"
                        }
                        strokeWidth={3}
                        fill={
                          chartMetric === "temperature"
                            ? "url(#tempFillGradient)"
                            : "url(#humFillGradient)"
                        }
                        dot={
                          chartData.length <= 20
                            ? {
                                r: 4,
                                fill:
                                  chartMetric === "temperature"
                                    ? "#1E874B"
                                    : "#0284C7",
                                stroke: "#FFFFFF",
                                strokeWidth: 2,
                              }
                            : false
                        }
                        activeDot={{
                          r: 6,
                          fill:
                            chartMetric === "temperature"
                              ? "#1E874B"
                              : "#0284C7",
                          stroke: "#FFFFFF",
                          strokeWidth: 2,
                        }}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                {/* Single clean safe-range indicator */}
                <div className="flex items-center justify-center">
                  <span
                    className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-[13px] font-bold ${
                      chartMetric === "temperature"
                        ? "bg-[#E9F7EE] text-[#1A6B3C]"
                        : "bg-[#E5F4FE] text-[#0369A1]"
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        chartMetric === "temperature"
                          ? "bg-[#22A055]"
                          : "bg-[#0EA5E9]"
                      }`}
                    />
                    <span>
                      Zona nyaman:{" "}
                      {chartMetric === "temperature" ? "27–30°C" : "60–70%"}
                    </span>
                  </span>
                </div>
              </>
            )}
          </section>

          {/* 4. SIKLUS MAGOBOX (Visual Colorful Tile Grid — Dynamic Box Count) */}
          <section
            aria-label="Siklus boks magobox"
            className="rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-4 sm:p-5 shadow-[0_2px_10px_rgba(20,41,30,0.03)] space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#E2F5E8] text-[#1E7E45] flex items-center justify-center shrink-0">
                  <Box className="w-5 h-5" aria-hidden="true" />
                </span>
                <h2 className="text-lg font-extrabold text-[#14291E]">
                  Siklus Magobox
                </h2>
              </div>

              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-bold bg-[#E6F5EA] text-[#1A6E3C]">
                <CalendarDays className="w-4 h-4" aria-hidden="true" />
                <span>{activeBoxes.length} Boks</span>
              </span>
            </div>

            {activeBoxes.length === 0 ? (
              <div className="rounded-2xl bg-[#F6FAF4] border border-[#DCEAE0] p-5 text-center space-y-2">
                <p className="text-base font-bold text-[#3C5647]">
                  Belum ada boks aktif
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateToBoxes("boxes")}
                  className="min-h-[44px] px-4 rounded-2xl bg-[#1F8449] text-white text-sm font-bold cursor-pointer"
                >
                  Tambah Boks
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {visibleBoxes.map((box) => {
                    const style = getBoxTileStyle(box);
                    return (
                      <button
                        key={box.id}
                        type="button"
                        onClick={() => onNavigateToBoxes("boxes")}
                        className={`rounded-2xl border p-2.5 flex flex-col items-center justify-between gap-1.5 min-h-[96px] hover:brightness-97 active:scale-[0.98] transition cursor-pointer ${style.tileClass}`}
                      >
                        <span className="text-[13px] font-bold text-[#2D4538] truncate max-w-full">
                          {getShortBoxLabel(box)}
                        </span>

                        <span className={`tabular-nums leading-none ${style.dayClass}`}>
                          {style.dayText}
                        </span>

                        {style.showCheck ? (
                          <CheckCircle2
                            className="w-5 h-5 text-[#1F8449]"
                            aria-hidden="true"
                          />
                        ) : style.showAlert ? (
                          <AlertTriangle
                            className="w-5 h-5 text-[#DC2626]"
                            aria-hidden="true"
                          />
                        ) : (
                          <div className="w-full h-2 rounded-full bg-white/80 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${style.barColor}`}
                              style={{ width: `${style.progressPct}%` }}
                            />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Expand/Collapse button when there are more than 6 active boxes */}
                {activeBoxes.length > INITIAL_VISIBLE_BOXES && (
                  <button
                    type="button"
                    onClick={() => setShowAllBoxes((prev) => !prev)}
                    className="w-full min-h-[42px] rounded-2xl bg-[#F1F8F3] text-[#1A6E3C] text-sm font-bold hover:bg-[#E5F4EA] transition cursor-pointer"
                  >
                    {showAllBoxes
                      ? "Tampilkan lebih ringkas"
                      : `Lihat semua (${activeBoxes.length} boks)`}
                  </button>
                )}

                {/* Compact Color Legend (Large & Simple) */}
                <div className="flex items-center justify-center flex-wrap gap-x-4 gap-y-1 text-[13px] font-semibold text-[#4B6356]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#0EA5E9]" />
                    <span>Tetas</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#229A52]" />
                    <span>Tumbuh</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
                    <span>Panen</span>
                  </span>
                </div>
              </>
            )}

            {/* Highlighted Single Priority Reminder Strip */}
            <button
              type="button"
              onClick={() => onNavigateToBoxes("boxes")}
              className={`w-full min-h-[50px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-2.5 text-left transition active:scale-[0.99] cursor-pointer ${
                topReminder?.severity === "danger"
                  ? "bg-[#FEE7E5] border-[#F7B2AC] text-[#8F1D1D]"
                  : topReminder
                    ? "bg-[#FEF6DC] border-[#F6D57A] text-[#6E3C06]"
                    : "bg-[#F4FAF5] border-[#DCECE1] text-[#1C5E37]"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Bell
                  className={`w-5 h-5 shrink-0 ${
                    topReminder?.severity === "danger"
                      ? "text-[#DC2626]"
                      : topReminder
                        ? "text-[#D97706]"
                        : "text-[#1F8449]"
                  }`}
                  aria-hidden="true"
                />
                <span className="text-sm font-bold truncate">
                  {topReminder
                    ? getShortReminderLabel(topReminder)
                    : nextHarvestBox && nextHarvestBox.active_batch
                      ? `Panen ${getShortBoxLabel(nextHarvestBox)}: dalam ${Math.max(1, 18 - nextHarvestBox.active_batch.age_days)} hari lagi`
                      : "Semua boks aman hari ini"}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {reminders.length > 1 && (
                  <span className="px-2 py-0.5 rounded-full bg-white/80 text-[13px] font-extrabold">
                    +{reminders.length - 1}
                  </span>
                )}
                <ChevronRight className="w-5 h-5" aria-hidden="true" />
              </div>
            </button>
          </section>

          {/* 5. TUGAS & PIKET HARI INI (Gabungan K3 + Piket — Ringkas & Jelas) */}
          <section
            aria-label="Tugas dan piket hari ini"
            className="rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-4 sm:p-5 shadow-[0_2px_10px_rgba(20,41,30,0.03)] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#E2F5E8] text-[#1E7E45] flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-5 h-5" aria-hidden="true" />
                </span>
                <h2 className="text-lg font-extrabold text-[#14291E]">
                  Tugas Hari Ini
                </h2>
              </div>

              <button
                type="button"
                onClick={() => onNavigateToBoxes("pickets")}
                className="inline-flex items-center gap-1 text-sm font-bold text-[#1E7E45] hover:underline cursor-pointer"
              >
                <span>Atur</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2.5">
              {/* Row 1: K3 Harian */}
              <button
                type="button"
                onClick={() => onNavigateToFinance("k3")}
                className={`w-full min-h-[64px] rounded-2xl border px-3.5 py-3 flex items-center justify-between gap-3 text-left transition active:scale-[0.99] cursor-pointer ${k3Status.rowBg}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${k3Status.iconBg}`}
                  >
                    <K3RowIcon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-extrabold text-[#14291E] truncate">
                      {k3Status.title}
                    </p>
                    <p className="text-sm font-medium text-[#465E50] truncate">
                      {k3Status.subtitle}
                    </p>
                  </div>
                </div>

                <span
                  className={`shrink-0 px-3 py-1.5 rounded-xl text-[13px] font-extrabold ${k3Status.pillClass}`}
                >
                  {k3Status.pill}
                </span>
              </button>

              {/* Row 2: Piket Hari Ini */}
              <button
                type="button"
                onClick={() => onNavigateToBoxes("pickets")}
                className="w-full min-h-[64px] rounded-2xl border border-[#E4DDF8] bg-[#F6F3FE] px-3.5 py-3 flex items-center justify-between gap-3 text-left transition active:scale-[0.99] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-full bg-[#7C3AED] text-white flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-extrabold text-[#14291E] truncate">
                      Piket{" "}
                      {todayPickets?.day_of_week
                        ? `Hari ${todayPickets.day_of_week}`
                        : "Hari Ini"}
                    </p>
                    <p className="text-sm font-semibold text-[#5B4582] truncate">
                      {picketNames.length > 0
                        ? picketNames.join(", ")
                        : "Belum ada petugas terjadwal"}
                    </p>
                  </div>
                </div>

                <ChevronRight
                  className="w-5 h-5 text-[#6D28D9] shrink-0"
                  aria-hidden="true"
                />
              </button>
            </div>
          </section>

          {/* 6. AKSI CEPAT WARNA-WARNI (3 Large Easy-Tap Pastel Buttons) */}
          <section
            aria-label="Aksi cepat"
            className="grid grid-cols-3 gap-2.5 pt-0.5"
          >
            <button
              type="button"
              onClick={() => onNavigateToBoxes("boxes")}
              className="min-h-[58px] px-2.5 py-3 rounded-2xl bg-[#E2F5E8] border border-[#BBE4C8] text-[#145C32] text-sm font-extrabold flex flex-col sm:flex-row items-center justify-center gap-1.5 hover:bg-[#D5EEDF] active:scale-[0.98] transition cursor-pointer"
            >
              <Box className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="leading-tight text-center">Kelola Boks</span>
            </button>

            <button
              type="button"
              onClick={onNavigateToLogbook}
              className="min-h-[58px] px-2.5 py-3 rounded-2xl bg-[#DFF1FE] border border-[#B3DDFC] text-[#075985] text-sm font-extrabold flex flex-col sm:flex-row items-center justify-center gap-1.5 hover:bg-[#CFE9FD] active:scale-[0.98] transition cursor-pointer"
            >
              <Sprout className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="leading-tight text-center">Catat Panen</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateToFinance("cash")}
              className="min-h-[58px] px-2.5 py-3 rounded-2xl bg-[#FEF2C7] border border-[#F6D377] text-[#854D0E] text-sm font-extrabold flex flex-col sm:flex-row items-center justify-center gap-1.5 hover:bg-[#FDE8A6] active:scale-[0.98] transition cursor-pointer"
            >
              <Wallet className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="leading-tight text-center">Kas &amp; K3</span>
            </button>
          </section>
        </>
      )}
    </div>
  );
}
