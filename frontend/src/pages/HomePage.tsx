import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  PackageCheck,
  Pencil,
  Play,
  Plus,
  Trash2,
  Utensils,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";

import lembapCardBg from "../assets/cards/lembap-card.svg";
import suhuCardBg from "../assets/cards/suhu-card.svg";
import maggotHeroImg from "../assets/maggot-hero.png";
import { DatePickerField } from "../components/DatePickerField";
import { MaggotCircleIcon } from "../components/MaggotMascot";
import {
  ApiError,
  addBatchFeeding,
  createBox,
  deleteBatchFeeding,
  getBatchFeedings,
  getBoxes,
  getLatestSensor,
  startBatch,
  updateBatch,
  updateBox,
} from "../lib/api";
import {
  formatFullDateId,
  formatGram,
  formatNextFeedShort,
  getTodayWibIso,
} from "../lib/format";
import type {
  BoxResponse,
  FeedingLogResponse,
  SensorLatestResponse,
  SensorStatus,
} from "../types/api";

const POLL_INTERVAL_MS = 30_000;
const QUICK_LARVAE_GRAMS = [25, 50, 100, 200];
const BASE_FEED_GRAMS = [250, 500, 1000, 1500];

type BoxFilter = "all" | "feed" | "empty" | "harvest";

interface HomePageProps {
  refreshSignal: number;
  onStatusChange: (online: boolean | null) => void;
  onRefreshingChange: (refreshing: boolean) => void;
  onGoToHarvest: (batchId: number) => void;
}

function getShortBoxName(box: BoxResponse): string {
  const match = box.name.match(/\d+/);
  if (match && box.name.toLowerCase().includes("boks")) {
    return `Boks ${match[0]}`;
  }
  return box.name;
}

function suggestNextBoxNumber(boxes: BoxResponse[]): number {
  let maxNum = boxes.length;
  for (const box of boxes) {
    const match = box.name.match(/(\d+)$/) ?? box.code.match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return maxNum + 1;
}

function getHeroSummary(
  temp: number | null,
  hum: number | null,
  status: SensorStatus,
  isOffline: boolean,
) {
  if (isOffline) {
    return {
      title: "Offline",
      defaultSub: "Cek Wi-Fi & listrik",
      heroBg:
        "from-[#FEF1F0] via-[#FFF6F5] to-[#FDE8E6] border-[#F5C2BC] shadow-[0_4px_18px_-4px_rgba(180,35,24,0.1)]",
      iconBg: "bg-[#D92D20] text-white",
      titleColor: "text-[#991B1B]",
      subColor: "text-[#B42318]/85",
      kind: "offline" as const,
    };
  }
  if (status === "danger") {
    return {
      title: "Panas!",
      defaultSub: "Buka ventilasi & aduk media",
      heroBg:
        "from-[#FEF1F0] via-[#FFF6F5] to-[#FDE8E6] border-[#F5C2BC] shadow-[0_4px_18px_-4px_rgba(180,35,24,0.1)]",
      iconBg: "bg-[#D92D20] text-white",
      titleColor: "text-[#991B1B]",
      subColor: "text-[#B42318]/85",
      kind: "danger" as const,
    };
  }
  if (status === "warning") {
    let label = "Cek Kandang";
    if (temp !== null && temp > 30) label = "Agak Panas";
    else if (temp !== null && temp < 27) label = "Agak Dingin";
    else if (hum !== null && hum < 60) label = "Kering";
    else if (hum !== null && hum > 75) label = "Basah";
    return {
      title: label,
      defaultSub: "Perlu penyesuaian",
      heroBg:
        "from-[#FFF8E6] via-[#FFFBF0] to-[#FEF0C7] border-[#F2CF78] shadow-[0_4px_18px_-4px_rgba(146,64,14,0.09)]",
      iconBg: "bg-[#D97706] text-white",
      titleColor: "text-[#92400E]",
      subColor: "text-[#92400E]/85",
      kind: "warning" as const,
    };
  }
  return {
    title: "Sensor Aktif",
    defaultSub: "Suhu & lembap aman",
    heroBg:
      "from-[#E6F4E7] via-[#EFF8EE] to-[#E2F2E3] border-[#CBE5CE] shadow-[0_4px_18px_-4px_rgba(24,111,61,0.08)]",
    iconBg: "bg-[#186F3D] text-white",
    titleColor: "text-[#102419]",
    subColor: "text-[#465E50]",
    kind: "optimal" as const,
  };
}

function getBoxCardStyle(box: BoxResponse) {
  const batch = box.active_batch;
  if (!batch) {
    return {
      cardClass:
        "bg-[#F8FAF8] border border-dashed border-[#C2D1C8] hover:border-[#7DA68E] hover:bg-white shadow-[0_1px_4px_rgba(16,36,25,0.03)]",
      agePillClass: "bg-[#EDF2EE] text-[#567062]",
      barBg: "bg-[#E7EFEA]",
      barFill: "bg-[#C2D1C8]",
      iconVariant: "empty" as const,
      statusColor: "text-[#186F3D]",
    };
  }

  const fs = batch.prediction.feed_status;
  // Colorblind-safe palette keyed strictly to action/feed status:
  // - Siap Panen -> Deep Violet (#5B21B6 / #7C3AED)
  // - Perlu Makan -> High-contrast Terracotta (#B93815 / #DC4C26)
  // - Aman / Menunggu Makan -> Crisp White + Deep Forest Emerald (#186F3D)
  if (fs === "harvest_ready") {
    return {
      cardClass:
        "bg-[#F8F5FF] border-[1.5px] border-[#B69BF8] hover:border-[#8B5CF6] shadow-[0_3px_14px_-3px_rgba(124,58,237,0.12)]",
      agePillClass: "bg-[#EDE8FE] text-[#5B21B6]",
      barBg: "bg-[#E7DFFE]",
      barFill: "bg-[#7C3AED]",
      iconVariant: "harvest_ready" as const,
      statusColor: "text-[#5B21B6]",
    };
  }
  if (fs === "needs_feed" || fs === "soon") {
    return {
      cardClass:
        "bg-[#FFF6F3] border-[1.5px] border-[#EE987E] hover:border-[#DC4C26] shadow-[0_3px_14px_-3px_rgba(220,76,38,0.11)]",
      agePillClass: "bg-[#FFE4DB] text-[#B93815]",
      barBg: "bg-[#FCDFD5]",
      barFill: "bg-[#DC4C26]",
      iconVariant: "needs_feed" as const,
      statusColor: "text-[#B93815]",
    };
  }
  return {
    cardClass:
      "bg-white border border-[#D6E5DC] hover:border-[#94C9A9] shadow-[0_2px_10px_-2px_rgba(16,36,25,0.05)]",
    agePillClass: "bg-[#E5F4EA] text-[#186F3D]",
    barBg: "bg-[#E3F2E8]",
    barFill: "bg-[#1E8248]",
    iconVariant: "feeding" as const,
    statusColor: "text-[#156235]",
  };
}

function buildQuickFeedChoices(recommended: number | null): number[] {
  const values: number[] = [];
  if (recommended && recommended > 0) {
    values.push(Math.round(recommended));
  }
  for (const g of BASE_FEED_GRAMS) {
    if (!values.includes(g)) {
      values.push(g);
    }
    if (values.length === 4) break;
  }
  return values;
}

export function HomePage({
  refreshSignal,
  onStatusChange,
  onRefreshingChange,
  onGoToHarvest,
}: HomePageProps) {
  const [latest, setLatest] = useState<SensorLatestResponse | null>(null);
  const [boxes, setBoxes] = useState<BoxResponse[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState<BoxFilter>("all");

  // Sheet state
  const [selectedBoxId, setSelectedBoxId] = useState<number | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);

  // Start cycle state
  const [larvaeGram, setLarvaeGram] = useState("50");
  const [startDate, setStartDate] = useState(getTodayWibIso);
  const [isStartingCycle, setIsStartingCycle] = useState(false);

  // Feed state
  const [feedGram, setFeedGram] = useState("");
  const [isSavingFeed, setIsSavingFeed] = useState(false);
  const [feedings, setFeedings] = useState<FeedingLogResponse[]>([]);
  const [loadedFeedingsBatchId, setLoadedFeedingsBatchId] = useState<
    number | null
  >(null);
  const [confirmDeleteFeedId, setConfirmDeleteFeedId] = useState<number | null>(
    null,
  );
  const [deletingFeedId, setDeletingFeedId] = useState<number | null>(null);

  // Quick set initial weight for legacy boxes
  const [quickWeightInput, setQuickWeightInput] = useState("50");
  const [isSavingWeight, setIsSavingWeight] = useState(false);

  // Inline box settings
  const [isEditingBox, setIsEditingBox] = useState(false);
  const [editBoxName, setEditBoxName] = useState("");
  const [editLarvaeWeight, setEditLarvaeWeight] = useState("");
  const [confirmHideBox, setConfirmHideBox] = useState(false);
  const [isSavingBox, setIsSavingBox] = useState(false);

  // Add Box modal
  const [showAddBoxModal, setShowAddBoxModal] = useState(false);
  const [newBoxName, setNewBoxName] = useState("");
  const [boxModalError, setBoxModalError] = useState<string | null>(null);

  const selectedBox = useMemo(
    () => boxes.find((b) => b.id === selectedBoxId) ?? null,
    [boxes, selectedBoxId],
  );

  // Close sheet/modal on Escape and lock body scroll while open
  const isModalOpen = selectedBox !== null || showAddBoxModal;
  useEffect(() => {
    if (!isModalOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedBoxId(null);
        setShowAddBoxModal(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isModalOpen]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const reloadAll = useCallback(async () => {
    onRefreshingChange(true);
    try {
      const [latestRes, boxesRes] = await Promise.all([
        getLatestSensor(),
        getBoxes(false),
      ]);
      setLatest(latestRes);
      setBoxes(boxesRes);
      setErrorMessage(null);
      onStatusChange(!latestRes.is_offline && latestRes.reading !== null);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.message : "Gagal memuat data",
      );
      onStatusChange(false);
    } finally {
      setIsInitialLoading(false);
      onRefreshingChange(false);
    }
  }, [onRefreshingChange, onStatusChange]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const [latestRes, boxesRes] = await Promise.all([
          getLatestSensor(),
          getBoxes(false),
        ]);
        if (!active) return;
        setLatest(latestRes);
        setBoxes(boxesRes);
        setErrorMessage(null);
        onStatusChange(!latestRes.is_offline && latestRes.reading !== null);
      } catch (err) {
        if (!active) return;
        setErrorMessage(
          err instanceof ApiError ? err.message : "Gagal memuat data",
        );
        onStatusChange(false);
      } finally {
        if (active) {
          setIsInitialLoading(false);
          onRefreshingChange(false);
        }
      }
    };

    void load();
    const pollId = window.setInterval(() => {
      void load();
    }, POLL_INTERVAL_MS);

    return () => {
      active = false;
      window.clearInterval(pollId);
    };
  }, [refreshSignal, onRefreshingChange, onStatusChange]);

  const activeBatchId = selectedBox?.active_batch?.batch_id ?? null;
  const isLoadingFeedings =
    activeBatchId !== null && loadedFeedingsBatchId !== activeBatchId;

  const reloadFeedings = useCallback(async (batchId: number) => {
    try {
      const res = await getBatchFeedings(batchId);
      setFeedings(res.items);
      setLoadedFeedingsBatchId(batchId);
    } catch {
      setFeedings([]);
      setLoadedFeedingsBatchId(batchId);
    }
  }, []);

  useEffect(() => {
    if (activeBatchId === null) return;
    let active = true;

    const loadFeedings = async () => {
      try {
        const res = await getBatchFeedings(activeBatchId);
        if (!active) return;
        setFeedings(res.items);
        setLoadedFeedingsBatchId(activeBatchId);
      } catch {
        if (!active) return;
        setFeedings([]);
        setLoadedFeedingsBatchId(activeBatchId);
      }
    };

    void loadFeedings();
    return () => {
      active = false;
    };
  }, [activeBatchId]);

  const openBoxSheet = (box: BoxResponse) => {
    setSelectedBoxId(box.id);
    setSheetError(null);
    setLarvaeGram("50");
    setStartDate(getTodayWibIso());
    setFeedGram("");
    setQuickWeightInput("50");
    setConfirmDeleteFeedId(null);
    setIsEditingBox(false);
    setEditBoxName(box.name);
    setEditLarvaeWeight(
      box.active_batch?.initial_larvae_gram
        ? String(box.active_batch.initial_larvae_gram)
        : "",
    );
    setConfirmHideBox(false);
  };

  const hasNeedFeed = useMemo(
    () =>
      boxes.some(
        (b) =>
          b.active_batch?.prediction.feed_status === "needs_feed" ||
          b.active_batch?.prediction.feed_status === "soon",
      ),
    [boxes],
  );

  const filteredBoxes = useMemo(() => {
    return boxes.filter((box) => {
      if (filter === "empty") return box.active_batch === null;
      if (filter === "feed") {
        const st = box.active_batch?.prediction.feed_status;
        return st === "needs_feed" || st === "soon";
      }
      if (filter === "harvest") {
        return box.active_batch?.prediction.feed_status === "harvest_ready";
      }
      return true;
    });
  }, [boxes, filter]);

  const isSensorOffline = !latest || latest.is_offline || !latest.reading;
  const currentTemp = latest?.reading?.temperature_c ?? null;
  const currentHumidity = latest?.reading?.humidity_pct ?? null;
  const sensorStatus: SensorStatus = isSensorOffline
    ? "offline"
    : latest.status;
  const hero = getHeroSummary(
    currentTemp,
    currentHumidity,
    sensorStatus,
    isSensorOffline,
  );
  const heroTip =
    sensorStatus !== "optimal" && latest?.recommendations?.[0]
      ? latest.recommendations[0]
      : null;

  // Handlers
  const handleStartCycle = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedBox) return;
    setSheetError(null);

    const parsedWeight = Number(larvaeGram.replace(",", "."));
    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) {
      setSheetError("Isi berat larva");
      return;
    }

    setIsStartingCycle(true);
    try {
      await startBatch({
        box_id: selectedBox.id,
        start_date: startDate || getTodayWibIso(),
        initial_larvae_gram: parsedWeight,
      });
      setToastMessage(`${getShortBoxName(selectedBox)} dimulai`);
      await reloadAll();
    } catch (err) {
      setSheetError(err instanceof ApiError ? err.message : "Gagal mulai");
    } finally {
      setIsStartingCycle(false);
    }
  };

  const handleSaveFeeding = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedBox?.active_batch) return;
    setSheetError(null);

    const parsed = Number(feedGram.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setSheetError("Isi berat pakan");
      return;
    }

    setIsSavingFeed(true);
    try {
      const batchId = selectedBox.active_batch.batch_id;
      await addBatchFeeding(batchId, {
        amount_gram: parsed,
        feed_date: getTodayWibIso(),
      });
      setFeedGram("");
      setToastMessage(`${getShortBoxName(selectedBox)} +${formatGram(parsed)}`);
      await Promise.all([reloadAll(), reloadFeedings(batchId)]);
    } catch (err) {
      setSheetError(err instanceof ApiError ? err.message : "Gagal simpan");
    } finally {
      setIsSavingFeed(false);
    }
  };

  const handleDeleteFeeding = async (feedingId: number) => {
    if (!selectedBox?.active_batch) return;
    setDeletingFeedId(feedingId);
    setSheetError(null);
    try {
      const batchId = selectedBox.active_batch.batch_id;
      await deleteBatchFeeding(batchId, feedingId);
      setConfirmDeleteFeedId(null);
      setToastMessage("Dihapus");
      await Promise.all([reloadAll(), reloadFeedings(batchId)]);
    } catch (err) {
      setSheetError(err instanceof ApiError ? err.message : "Gagal hapus");
    } finally {
      setDeletingFeedId(null);
    }
  };

  const handleQuickSaveInitialWeight = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedBox?.active_batch) return;
    const parsed = Number(quickWeightInput.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setSheetError("Isi berat larva");
      return;
    }
    setIsSavingWeight(true);
    setSheetError(null);
    try {
      await updateBatch(selectedBox.active_batch.batch_id, {
        initial_larvae_gram: parsed,
      });
      setToastMessage("Tersimpan");
      await reloadAll();
    } catch (err) {
      setSheetError(err instanceof ApiError ? err.message : "Gagal simpan");
    } finally {
      setIsSavingWeight(false);
    }
  };

  const handleSaveBoxSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedBox) return;
    const trimmed = editBoxName.trim();
    if (!trimmed) {
      setSheetError("Isi nama boks");
      return;
    }
    setIsSavingBox(true);
    setSheetError(null);
    try {
      await updateBox(selectedBox.id, { name: trimmed });
      if (selectedBox.active_batch && editLarvaeWeight.trim() !== "") {
        const w = Number(editLarvaeWeight.replace(",", "."));
        if (Number.isFinite(w) && w > 0) {
          await updateBatch(selectedBox.active_batch.batch_id, {
            initial_larvae_gram: w,
          });
        }
      }
      setIsEditingBox(false);
      setToastMessage("Tersimpan");
      await reloadAll();
    } catch (err) {
      setSheetError(err instanceof ApiError ? err.message : "Gagal simpan");
    } finally {
      setIsSavingBox(false);
    }
  };

  const handleHideBox = async () => {
    if (!selectedBox) return;
    setIsSavingBox(true);
    setSheetError(null);
    try {
      const label = getShortBoxName(selectedBox);
      await updateBox(selectedBox.id, { is_active: false });
      setSelectedBoxId(null);
      setToastMessage(`${label} dihapus`);
      await reloadAll();
    } catch (err) {
      setSheetError(err instanceof ApiError ? err.message : "Gagal hapus");
    } finally {
      setIsSavingBox(false);
    }
  };

  const openAddBoxModal = () => {
    setNewBoxName(`Boks ${suggestNextBoxNumber(boxes)}`);
    setBoxModalError(null);
    setShowAddBoxModal(true);
  };

  const handleAddBox = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newBoxName.trim();
    if (!trimmed) {
      setBoxModalError("Isi nama boks");
      return;
    }
    setIsSavingBox(true);
    setBoxModalError(null);
    try {
      const created = await createBox({ name: trimmed });
      setShowAddBoxModal(false);
      setToastMessage(`${created.name} ditambah`);
      await reloadAll();
    } catch (err) {
      setBoxModalError(err instanceof ApiError ? err.message : "Gagal tambah");
    } finally {
      setIsSavingBox(false);
    }
  };

  const activeBatch = selectedBox?.active_batch ?? null;
  const quickFeedChoices = useMemo(
    () =>
      buildQuickFeedChoices(
        activeBatch?.prediction.recommended_feed_gram ?? null,
      ),
    [activeBatch],
  );

  return (
    <div className="space-y-5">
      {/* Floating Toast (no layout shift) */}
      {toastMessage && (
        <div
          role="status"
          className="fixed top-[72px] left-1/2 z-50 w-max max-w-[calc(100vw-2rem)] rounded-full bg-[#145C32] text-white pl-4 pr-2.5 py-2.5 text-sm font-bold flex items-center gap-2.5 shadow-[0_10px_28px_-4px_rgba(16,36,25,0.28)] animate-toast-enter"
        >
          <CheckCircle2 className="w-4.5 h-4.5 shrink-0 text-[#9BE5B4]" aria-hidden="true" />
          <span className="truncate">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Tutup"
            className="w-7 h-7 rounded-full hover:bg-white/15 inline-flex items-center justify-center shrink-0 transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Error */}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-[20px] bg-[#FEF1F0] border border-[#F5B7B1] px-4 py-3 flex items-center justify-between gap-3"
        >
          <p className="text-sm font-bold text-[#B42318]">{errorMessage}</p>
          <button
            type="button"
            onClick={() => void reloadAll()}
            className="shrink-0 min-h-[38px] px-3.5 rounded-full bg-[#D92D20] hover:bg-[#B42318] text-white text-xs sm:text-sm font-bold transition cursor-pointer"
          >
            Ulangi
          </button>
        </div>
      )}

      {isInitialLoading ? (
        <div className="space-y-4" aria-busy="true">
          <div className="h-48 rounded-[28px] bg-[#E5F2E9] animate-pulse" />
          <div className="h-12 rounded-[18px] bg-[#E7F0EA] animate-pulse" />
          <div className="grid grid-cols-2 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-34 rounded-[24px] bg-white border border-[#DCE7DF] animate-pulse"
              />
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* 1. HERO STATUS BANNER (3D POP-OUT LEAF) + SUHU & LEMBAP CARDS */}
          <section aria-label="Suhu dan kelembapan" className="space-y-3">
            {/* Slim Status Banner with Top-Only 3D Pop-Out Maggot & Leaf */}
            <div className="relative pt-6 sm:pt-7">
              <div
                className={`relative rounded-[24px] bg-gradient-to-r border px-4 py-3.5 sm:px-5 sm:py-4 min-h-[84px] sm:min-h-[92px] flex items-center ${hero.heroBg}`}
              >
                {/* Clip flush to left, right & bottom rounded edges while letting top leaf + sparks pop above frame */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute inset-x-0 bottom-0 -top-10 sm:-top-12 overflow-hidden rounded-b-[23px] rounded-tr-[46px]"
                >
                  <img
                    src={maggotHeroImg}
                    alt=""
                    className="absolute right-0 -bottom-3 sm:-bottom-3.5 h-[120px] sm:h-[142px] w-auto max-w-none object-contain"
                  />
                </div>

                <div className="relative z-10 flex items-center gap-3 pr-40 sm:pr-56 min-w-0">
                  <div
                    className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center shrink-0 shadow-xs ${hero.iconBg}`}
                  >
                    {hero.kind === "offline" ? (
                      <WifiOff className="w-5 h-5" aria-hidden="true" />
                    ) : hero.kind === "optimal" ? (
                      <Wifi className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2
                      className={`text-lg sm:text-xl font-extrabold tracking-tight leading-tight truncate ${hero.titleColor}`}
                    >
                      {hero.title}
                    </h2>
                    <p
                      className={`text-xs sm:text-sm font-semibold leading-snug mt-0.5 line-clamp-2 ${hero.subColor}`}
                    >
                      {heroTip ?? hero.defaultSub}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Separate Suhu & Lembap Cards */}
            <div className="grid grid-cols-2 gap-3">
              {/* Suhu */}
              <div
                className="metric-card rounded-[24px] bg-white border border-[#E1EAE4] p-4 sm:p-5 min-h-[116px] sm:min-h-[126px] shadow-[0_3px_14px_-3px_rgba(16,36,25,0.06)] flex flex-col justify-between"
                style={
                  { "--metric-bg": `url("${suhuCardBg}")` } as CSSProperties
                }
              >
                <p className="text-sm sm:text-base font-bold text-[#3B5245]">
                  Suhu
                </p>
                <p className="text-[32px] sm:text-4xl font-extrabold tracking-tight tabular-nums leading-none text-[#102419]">
                  {currentTemp !== null
                    ? `${currentTemp.toFixed(1)}°C`
                    : "--°C"}
                </p>
              </div>

              {/* Kelembapan */}
              <div
                className="metric-card rounded-[24px] bg-white border border-[#E1EAE4] p-4 sm:p-5 min-h-[116px] sm:min-h-[126px] shadow-[0_3px_14px_-3px_rgba(16,36,25,0.06)] flex flex-col justify-between"
                style={
                  { "--metric-bg": `url("${lembapCardBg}")` } as CSSProperties
                }
              >
                <p className="text-sm sm:text-base font-bold text-[#3B5245]">
                  Lembap
                </p>
                <p className="text-[32px] sm:text-4xl font-extrabold tracking-tight tabular-nums leading-none text-[#102419]">
                  {currentHumidity !== null
                    ? `${currentHumidity.toFixed(0)}%`
                    : "--%"}
                </p>
              </div>
            </div>
          </section>

          {/* 2. DAFTAR & KELOLA BOKS */}
          <section aria-label="Daftar boks" className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-extrabold tracking-tight text-[#102419]">
                Boks
              </h2>
              <button
                type="button"
                onClick={openAddBoxModal}
                className="min-h-[40px] px-4 rounded-full bg-[#186F3D] text-white text-sm font-bold inline-flex items-center gap-1.5 shadow-[0_2px_8px_rgba(24,111,61,0.24)] hover:bg-[#135A31] active:scale-95 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#186F3D]/40 cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                <span>Boks</span>
              </button>
            </div>

            {/* Clean 4-Tab Segmented Filter Row with Smooth Sliding Pill */}
            {(() => {
              const filterTabs = [
                { id: "all", label: "Semua", dot: false },
                { id: "feed", label: "Makan", dot: hasNeedFeed },
                { id: "empty", label: "Kosong", dot: false },
                { id: "harvest", label: "Panen", dot: false },
              ] as const;
              const activeIndex = Math.max(
                0,
                filterTabs.findIndex((t) => t.id === filter),
              );
              return (
                <div
                  role="tablist"
                  aria-label="Filter boks"
                  className="relative grid grid-cols-4 p-1 rounded-[18px] bg-[#E6EFE9] border border-[#D4E3D9]"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/4)] rounded-[14px] bg-white shadow-[0_2px_8px_rgba(16,36,25,0.09)] transition-transform duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
                    style={{
                      transform: `translateX(${activeIndex * 100}%)`,
                    }}
                  />
                  {filterTabs.map((tab) => {
                    const active = filter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setFilter(tab.id)}
                        className={`relative z-10 min-h-[40px] rounded-[14px] text-sm inline-flex items-center justify-center gap-1.5 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#186F3D]/35 cursor-pointer ${
                          active
                            ? "text-[#102419] font-extrabold"
                            : "text-[#465E50] font-semibold hover:text-[#102419]"
                        }`}
                      >
                        {tab.dot && (
                          <span className="w-2 h-2 rounded-full bg-[#DC4C26] shrink-0" />
                        )}
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })()}

            {/* 2-Column Visual Box Grid */}
            {filteredBoxes.length === 0 ? (
              <div
                key={`empty-${filter}`}
                className="rounded-[24px] bg-white border border-dashed border-[#C5D8CC] py-10 text-center animate-filter-card"
              >
                <p className="text-base font-semibold text-[#5D7366]">Kosong</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {filteredBoxes.map((box, idx) => {
                  const batch = box.active_batch;
                  const shortName = getShortBoxName(box);
                  const style = getBoxCardStyle(box);
                  const staggerDelay = `${Math.min(idx, 7) * 42}ms`;

                  if (!batch) {
                    return (
                      <button
                        key={`${filter}-${box.id}`}
                        type="button"
                        onClick={() => openBoxSheet(box)}
                        style={{ animationDelay: staggerDelay }}
                        className={`rounded-[24px] p-3.5 sm:p-4 text-left flex flex-col justify-between gap-3 hover:-translate-y-[1px] active:scale-[0.98] transition-[transform,border-color,box-shadow,background-color] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#186F3D]/40 cursor-pointer animate-filter-card ${style.cardClass}`}
                      >
                        <span className="text-base font-extrabold text-[#102419] truncate">
                          {shortName}
                        </span>

                        <div className="flex items-center gap-2.5">
                          <MaggotCircleIcon
                            variant="empty"
                            className="w-13 h-13 shrink-0"
                          />
                          <span className="text-base font-extrabold text-[#186F3D] inline-flex items-center gap-1">
                            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                            <span>Mulai</span>
                          </span>
                        </div>

                        <div className="w-full h-1.5 rounded-full bg-[#E7EFEA]" />
                      </button>
                    );
                  }

                  const pred = batch.prediction;
                  const progressPct = Math.min(
                    100,
                    Math.max(10, Math.round((batch.age_days / 21) * 100)),
                  );

                  const primaryLine =
                    pred.feed_status === "needs_feed"
                      ? "Makan!"
                      : pred.feed_status === "harvest_ready"
                        ? "Panen!"
                        : formatNextFeedShort(pred);

                  const secondaryLine =
                    pred.feed_status === "needs_feed" &&
                    pred.recommended_feed_gram
                      ? `~${formatGram(pred.recommended_feed_gram)}`
                      : null;

                  return (
                    <button
                      key={`${filter}-${box.id}`}
                      type="button"
                      onClick={() => openBoxSheet(box)}
                      style={{ animationDelay: staggerDelay }}
                      className={`rounded-[24px] p-3.5 sm:p-4 text-left flex flex-col justify-between gap-3 hover:-translate-y-[1px] active:scale-[0.98] transition-[transform,border-color,box-shadow,background-color] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#186F3D]/40 cursor-pointer animate-filter-card ${style.cardClass}`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-base font-extrabold text-[#102419] truncate">
                          {shortName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-extrabold tabular-nums shrink-0 ${style.agePillClass}`}
                        >
                          H+{batch.age_days}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <MaggotCircleIcon
                          variant={style.iconVariant}
                          className="w-13 h-13 shrink-0"
                        />
                        <div className="min-w-0">
                          <p
                            className={`text-base sm:text-lg font-extrabold leading-tight truncate inline-flex items-center gap-1.5 ${style.statusColor}`}
                          >
                            {(pred.feed_status === "needs_feed" ||
                              pred.feed_status === "soon") && (
                              <Utensils
                                className="w-4 h-4 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            {pred.feed_status === "harvest_ready" && (
                              <PackageCheck
                                className="w-4 h-4 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <span>{primaryLine}</span>
                          </p>
                          {secondaryLine && (
                            <p className="text-xs sm:text-sm font-semibold text-[#664A42] tabular-nums mt-0.5 truncate">
                              {secondaryLine}
                            </p>
                          )}
                        </div>
                      </div>

                      <div
                        className={`w-full h-1.5 rounded-full overflow-hidden ${style.barBg}`}
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${style.barFill}`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* ==================== SHEET: AKSI BOKS ==================== */}
      {selectedBox && (
        <div
          className="fixed inset-0 z-50 bg-[#0C1A12]/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-backdrop-enter"
          role="dialog"
          aria-modal="true"
          aria-labelledby="box-sheet-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedBoxId(null);
          }}
        >
          <div className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white border border-[#DCE7DF] p-5 pt-3 sm:pt-5 space-y-4 max-h-[90vh] overflow-y-auto shadow-[0_20px_50px_-12px_rgba(16,36,25,0.28)] animate-sheet-enter">
            {/* Mobile Sheet Handle */}
            <div
              className="w-10 h-1 rounded-full bg-[#D0DDD5] mx-auto mb-1 sm:hidden"
              aria-hidden="true"
            />

            {/* Sheet Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <MaggotCircleIcon
                  variant={getBoxCardStyle(selectedBox).iconVariant}
                  className="w-13 h-13 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3
                      id="box-sheet-title"
                      className="text-xl font-extrabold tracking-tight text-[#102419] truncate"
                    >
                      {selectedBox.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setEditBoxName(selectedBox.name);
                        setEditLarvaeWeight(
                          selectedBox.active_batch?.initial_larvae_gram
                            ? String(
                                selectedBox.active_batch.initial_larvae_gram,
                              )
                            : "",
                        );
                        setConfirmHideBox(false);
                        setIsEditingBox((prev) => !prev);
                      }}
                      aria-label="Ubah boks"
                      className={`w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 transition cursor-pointer ${
                        isEditingBox
                          ? "bg-[#E5F4EA] text-[#186F3D]"
                          : "text-[#5D7366] hover:bg-[#F1F5F2] hover:text-[#102419]"
                      }`}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </div>
                  {activeBatch && (
                    <span
                      className={`mt-0.5 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums ${getBoxCardStyle(selectedBox).agePillClass}`}
                    >
                      H+{activeBatch.age_days}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedBoxId(null)}
                aria-label="Tutup"
                className="w-9 h-9 rounded-full bg-[#F1F5F2] hover:bg-[#E4ECE7] text-[#465E50] inline-flex items-center justify-center shrink-0 transition cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {/* Inline Edit Box */}
            {isEditingBox && (
              <form
                onSubmit={(e) => void handleSaveBoxSettings(e)}
                className="rounded-[20px] bg-[#F7FAF7] border border-[#DCE7DF] p-4 space-y-3"
              >
                <div className="space-y-1">
                  <label
                    htmlFor="edit-box-name"
                    className="block text-sm font-bold text-[#2F473A]"
                  >
                    Nama Boks
                  </label>
                  <input
                    id="edit-box-name"
                    type="text"
                    required
                    value={editBoxName}
                    onChange={(e) => setEditBoxName(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 rounded-[14px] bg-white border border-[#C9DDD0] text-base font-bold text-[#102419] focus:outline-none focus:ring-2 focus:ring-[#186F3D]/35 focus:border-[#186F3D] transition"
                  />
                </div>

                {activeBatch && (
                  <div className="space-y-1">
                    <label
                      htmlFor="edit-larvae-weight"
                      className="block text-sm font-bold text-[#2F473A]"
                    >
                      Berat Larva Awal (gram)
                    </label>
                    <input
                      id="edit-larvae-weight"
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="1"
                      value={editLarvaeWeight}
                      onChange={(e) => setEditLarvaeWeight(e.target.value)}
                      placeholder="50"
                      className="w-full min-h-[46px] px-3.5 rounded-[14px] bg-white border border-[#C9DDD0] text-base font-bold text-[#102419] focus:outline-none focus:ring-2 focus:ring-[#186F3D]/35 focus:border-[#186F3D] transition"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  {!confirmHideBox ? (
                    <button
                      type="button"
                      onClick={() => setConfirmHideBox(true)}
                      className="text-sm font-bold text-[#D92D20] hover:underline cursor-pointer"
                    >
                      Hapus Boks
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmHideBox(false)}
                        className="px-3 py-1.5 rounded-full bg-white border border-[#DCE7DF] text-xs font-bold text-[#465E50] cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={isSavingBox}
                        onClick={() => void handleHideBox()}
                        className="px-3 py-1.5 rounded-full bg-[#D92D20] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        Hapus
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSavingBox}
                    className="min-h-[40px] px-4 rounded-full bg-[#186F3D] hover:bg-[#135A31] text-white text-sm font-bold disabled:opacity-50 transition cursor-pointer"
                  >
                    Simpan
                  </button>
                </div>
              </form>
            )}

            {sheetError && (
              <p className="rounded-[16px] bg-[#FEF1F0] border border-[#F5B7B1] px-4 py-3 text-sm font-bold text-[#B42318]">
                {sheetError}
              </p>
            )}

            {/* CASE A: EMPTY -> MULAI SIKLUS + BERAT AWAL LARVA */}
            {!activeBatch ? (
              <form
                onSubmit={(e) => void handleStartCycle(e)}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <label
                    htmlFor="start-larvae-gram"
                    className="block text-sm font-bold text-[#2F473A]"
                  >
                    Berat Awal Larva
                  </label>

                  <div className="relative">
                    <input
                      id="start-larvae-gram"
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="1"
                      placeholder="50"
                      value={larvaeGram}
                      onChange={(e) => setLarvaeGram(e.target.value)}
                      required
                      className="w-full min-h-[56px] rounded-[16px] border border-[#C9DDD0] bg-[#F7FAF7] pl-4 pr-18 text-2xl font-extrabold text-[#102419] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#186F3D]/35 focus:border-[#186F3D] focus:bg-white transition"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-[#567062]">
                      gram
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {QUICK_LARVAE_GRAMS.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setLarvaeGram(String(g))}
                        className={`min-h-[42px] rounded-[12px] text-sm font-bold border transition cursor-pointer ${
                          larvaeGram === String(g)
                            ? "bg-[#186F3D] text-white border-[#186F3D] shadow-[0_2px_6px_rgba(24,111,61,0.22)]"
                            : "bg-[#F7FAF7] text-[#2F473A] border-[#D6E5DC] hover:bg-[#EBF5EE] hover:border-[#A8D5B9]"
                        }`}
                      >
                        {g} g
                      </button>
                    ))}
                  </div>
                </div>

                <DatePickerField
                  id="start-cycle-date"
                  label="Tanggal"
                  value={startDate}
                  onChange={setStartDate}
                />

                <button
                  type="submit"
                  disabled={isStartingCycle}
                  className="w-full min-h-[54px] rounded-[16px] bg-[#186F3D] text-white text-base font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_3px_12px_rgba(24,111,61,0.24)] hover:bg-[#135A31] active:scale-[0.99] transition disabled:opacity-50 cursor-pointer"
                >
                  <Play className="w-4.5 h-4.5 fill-current" aria-hidden="true" />
                  <span>{isStartingCycle ? "Memulai..." : "Mulai Siklus"}</span>
                </button>
              </form>
            ) : (
              /* CASE B: ACTIVE -> PREDIKSI & BERI MAKAN (GRAM) */
              <div className="space-y-4">
                {/* 2 Semantic Stat Cards */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div
                    className={`rounded-[18px] border p-3.5 ${
                      activeBatch.prediction.feed_status === "needs_feed" ||
                      activeBatch.prediction.feed_status === "soon"
                        ? "bg-[#FFF6F3] border-[#EE987E]"
                        : activeBatch.prediction.feed_status === "harvest_ready"
                          ? "bg-[#F8F5FF] border-[#B69BF8]"
                          : "bg-[#EBF7EF] border-[#B8DFC6]"
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#567062]">
                      Makan Lagi
                    </p>
                    <p
                      className={`text-xl font-extrabold mt-0.5 leading-tight ${
                        activeBatch.prediction.feed_status === "needs_feed" ||
                        activeBatch.prediction.feed_status === "soon"
                          ? "text-[#B93815]"
                          : activeBatch.prediction.feed_status ===
                              "harvest_ready"
                            ? "text-[#5B21B6]"
                            : "text-[#145C32]"
                      }`}
                    >
                      {formatNextFeedShort(activeBatch.prediction)}
                    </p>
                  </div>

                  <div className="rounded-[18px] bg-[#F7FAF7] border border-[#DCE7DF] p-3.5">
                    <p className="text-xs font-semibold text-[#567062]">
                      {activeBatch.prediction.feed_status === "harvest_ready"
                        ? "Total Pakan"
                        : "Takaran"}
                    </p>
                    <p className="text-xl font-extrabold text-[#102419] tabular-nums mt-0.5 leading-tight">
                      {activeBatch.prediction.feed_status === "harvest_ready"
                        ? formatGram(activeBatch.total_feed_gram)
                        : activeBatch.prediction.recommended_feed_gram
                          ? `~${formatGram(activeBatch.prediction.recommended_feed_gram)}`
                          : "-"}
                    </p>
                  </div>
                </div>

                {/* Legacy box without initial weight */}
                {activeBatch.prediction.feed_status === "no_weight" && (
                  <form
                    onSubmit={(e) => void handleQuickSaveInitialWeight(e)}
                    className="rounded-[18px] bg-[#FFF8E6] border border-[#F2CF78] p-3.5 space-y-2.5"
                  >
                    <label
                      htmlFor="quick-larvae-weight"
                      className="block text-sm font-bold text-[#92400E]"
                    >
                      Berat Awal Larva (gram)
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="quick-larvae-weight"
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="1"
                        value={quickWeightInput}
                        onChange={(e) => setQuickWeightInput(e.target.value)}
                        required
                        className="flex-1 min-h-[46px] px-3.5 rounded-[14px] bg-white border border-[#EBC66E] text-base font-bold text-[#102419] focus:outline-none focus:ring-2 focus:ring-[#186F3D]/35"
                      />
                      <button
                        type="submit"
                        disabled={isSavingWeight}
                        className="min-h-[46px] px-4 rounded-[14px] bg-[#186F3D] hover:bg-[#135A31] text-white text-sm font-bold disabled:opacity-50 transition cursor-pointer"
                      >
                        Simpan
                      </button>
                    </div>
                  </form>
                )}

                {/* Form Beri Makan */}
                <form
                  onSubmit={(e) => void handleSaveFeeding(e)}
                  className="space-y-3"
                >
                  <label
                    htmlFor="feed-gram-input"
                    className="block text-sm font-bold text-[#2F473A]"
                  >
                    Beri Makan
                  </label>

                  <div className="relative">
                    <input
                      id="feed-gram-input"
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="1"
                      placeholder="0"
                      value={feedGram}
                      onChange={(e) => setFeedGram(e.target.value)}
                      required
                      className="w-full min-h-[56px] rounded-[16px] border border-[#C9DDD0] bg-[#F7FAF7] pl-4 pr-18 text-2xl font-extrabold text-[#102419] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#186F3D]/35 focus:border-[#186F3D] focus:bg-white transition"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-[#567062]">
                      gram
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {quickFeedChoices.map((g, idx) => {
                      const isRecommended =
                        idx === 0 &&
                        activeBatch.prediction.recommended_feed_gram !== null &&
                        Math.round(
                          activeBatch.prediction.recommended_feed_gram,
                        ) === g;
                      const isSelected = feedGram === String(g);
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setFeedGram(String(g))}
                          className={`min-h-[42px] px-1 rounded-[12px] text-sm font-bold border transition cursor-pointer ${
                            isSelected
                              ? "bg-[#186F3D] text-white border-[#186F3D] shadow-[0_2px_6px_rgba(24,111,61,0.22)]"
                              : isRecommended
                                ? "bg-[#E5F4EA] text-[#145C32] border-[#82C99C] hover:bg-[#D8EFE0]"
                                : "bg-[#F7FAF7] text-[#2F473A] border-[#D6E5DC] hover:bg-[#EBF5EE]"
                          }`}
                        >
                          {g} g
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="submit"
                    disabled={isSavingFeed}
                    className="w-full min-h-[54px] rounded-[16px] bg-[#186F3D] text-white text-base font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_3px_12px_rgba(24,111,61,0.24)] hover:bg-[#135A31] active:scale-[0.99] transition disabled:opacity-50 cursor-pointer"
                  >
                    <Utensils className="w-4.5 h-4.5" aria-hidden="true" />
                    <span>{isSavingFeed ? "Menyimpan..." : "Simpan Pakan"}</span>
                  </button>
                </form>

                {/* Recent Feedings */}
                {!isLoadingFeedings && feedings.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#5D7366]">
                      Riwayat
                    </p>
                    <ul className="space-y-1.5 max-h-36 overflow-y-auto">
                      {feedings.slice(0, 6).map((item) => {
                        const isConfirming = confirmDeleteFeedId === item.id;
                        return (
                          <li
                            key={item.id}
                            className="rounded-[14px] bg-[#F7FAF7] border border-[#E2ECE6] px-3.5 py-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="text-xs sm:text-sm font-semibold text-[#567062] [word-spacing:0.2em] truncate">
                                {formatFullDateId(item.feed_date)}
                              </span>
                              <span className="text-sm sm:text-base font-extrabold text-[#102419] tabular-nums shrink-0">
                                {formatGram(item.amount_gram)}
                              </span>
                            </div>

                            {isConfirming ? (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteFeedId(null)}
                                  className="px-2.5 py-1 rounded-full bg-white border border-[#DCE7DF] text-xs font-bold text-[#465E50] cursor-pointer"
                                >
                                  Batal
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingFeedId === item.id}
                                  onClick={() =>
                                    void handleDeleteFeeding(item.id)
                                  }
                                  className="px-2.5 py-1 rounded-full bg-[#D92D20] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                >
                                  Hapus
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteFeedId(item.id)}
                                aria-label="Hapus pakan"
                                className="w-8 h-8 rounded-full text-[#7C9185] hover:text-[#D92D20] hover:bg-[#FEF1F0] inline-flex items-center justify-center transition cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {/* Shortcut to Panen */}
                <div className="pt-2 border-t border-[#E6EFEA]">
                  <button
                    type="button"
                    onClick={() => {
                      const batchId = activeBatch.batch_id;
                      setSelectedBoxId(null);
                      onGoToHarvest(batchId);
                    }}
                    className={`w-full min-h-[50px] rounded-[16px] text-base font-extrabold inline-flex items-center justify-center gap-2 border transition cursor-pointer ${
                      activeBatch.prediction.feed_status === "harvest_ready"
                        ? "bg-[#F8F5FF] border-[#B69BF8] text-[#5B21B6] hover:bg-[#EDE8FE]"
                        : "bg-[#F5F9F6] border-[#D6E5DC] text-[#186F3D] hover:bg-[#E7F4EB]"
                    }`}
                  >
                    <span>Catat Panen</span>
                    <ArrowRight className="w-4.5 h-4.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODAL: TAMBAH BOKS ==================== */}
      {showAddBoxModal && (
        <div
          className="fixed inset-0 z-50 bg-[#0C1A12]/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-backdrop-enter"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-box-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddBoxModal(false);
          }}
        >
          <div className="w-full sm:max-w-sm rounded-t-[28px] sm:rounded-[28px] bg-white border border-[#DCE7DF] p-5 pt-3 sm:pt-5 space-y-4 shadow-[0_20px_50px_-12px_rgba(16,36,25,0.28)] animate-sheet-enter">
            <div
              className="w-10 h-1 rounded-full bg-[#D0DDD5] mx-auto mb-1 sm:hidden"
              aria-hidden="true"
            />

            <div className="flex items-center justify-between">
              <h3
                id="add-box-title"
                className="text-lg font-extrabold tracking-tight text-[#102419]"
              >
                Tambah Boks
              </h3>
              <button
                type="button"
                onClick={() => setShowAddBoxModal(false)}
                aria-label="Tutup"
                className="w-9 h-9 rounded-full bg-[#F1F5F2] hover:bg-[#E4ECE7] text-[#465E50] inline-flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {boxModalError && (
              <p className="rounded-[16px] bg-[#FEF1F0] border border-[#F5B7B1] px-4 py-3 text-sm font-bold text-[#B42318]">
                {boxModalError}
              </p>
            )}

            <form onSubmit={(e) => void handleAddBox(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="new-box-name"
                  className="block text-sm font-bold text-[#2F473A]"
                >
                  Nama Boks
                </label>
                <input
                  id="new-box-name"
                  type="text"
                  required
                  value={newBoxName}
                  onChange={(e) => setNewBoxName(e.target.value)}
                  placeholder="Boks 13"
                  className="w-full min-h-[52px] px-4 rounded-[16px] bg-[#F7FAF7] border border-[#C9DDD0] text-base font-bold text-[#102419] focus:outline-none focus:ring-2 focus:ring-[#186F3D]/35 focus:border-[#186F3D] focus:bg-white transition"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddBoxModal(false)}
                  className="min-h-[48px] rounded-[16px] bg-[#F1F5F2] hover:bg-[#E5ECE7] text-base font-bold text-[#465E50] transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingBox}
                  className="min-h-[48px] rounded-[16px] bg-[#186F3D] hover:bg-[#135A31] text-white text-base font-extrabold shadow-[0_2px_8px_rgba(24,111,61,0.22)] disabled:opacity-50 transition cursor-pointer"
                >
                  {isSavingBox ? "..." : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
