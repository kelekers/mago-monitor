import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  ArrowRight,
  CheckCircle2,
  Droplets,
  PackageCheck,
  Pencil,
  Play,
  Plus,
  Thermometer,
  Trash2,
  Utensils,
  X,
} from "lucide-react";

import { DatePickerField } from "../components/DatePickerField";
import { MaggotCircleIcon, MaggotMascot } from "../components/MaggotMascot";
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
  estimateDayOneFeedGram,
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
      heroBg: "from-[#FEE7E5] via-[#FFF0EE] to-[#FDE2DF] border-[#F6B8B2]",
      titleColor: "text-[#B91C1C]",
      mood: "sleepy" as const,
    };
  }
  if (status === "danger") {
    return {
      title: "Panas!",
      heroBg: "from-[#FEE7E5] via-[#FFF0EE] to-[#FDE2DF] border-[#F6B8B2]",
      titleColor: "text-[#B91C1C]",
      mood: "warm" as const,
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
      heroBg: "from-[#FEF3C7] via-[#FEF7DC] to-[#FDEBB2] border-[#F4CA64]",
      titleColor: "text-[#92400E]",
      mood: "warm" as const,
    };
  }
  return {
    title: "Aman",
    heroBg: "from-[#E4F5E8] via-[#ECF8EE] to-[#DDF1E3] border-[#C3E5CE]",
    titleColor: "text-[#166534]",
    mood: "happy" as const,
  };
}

function getBoxCardStyle(box: BoxResponse) {
  const batch = box.active_batch;
  if (!batch) {
    return {
      cardClass:
        "bg-[#F8FAF9] border-dashed border-[#B7C4BC] hover:border-[#6E8678]",
      barBg: "bg-[#E6ECE8]",
      barFill: "bg-[#C2CEC6]",
      iconVariant: "empty" as const,
      statusColor: "text-[#166534]",
      badgeDot: "bg-[#94A39B]",
    };
  }

  const fs = batch.prediction.feed_status;
  // Colorblind-safe Okabe-Ito-inspired palette:
  // - Siap Panen -> Deep Purple (#5B21B6 / #7C3AED)
  // - Perlu Makan -> High-contrast Vermilion/Coral (#B83214 / #E0532C)
  // - Fase Tetas -> Clear Ocean Blue (#0369A1 / #0284C7)
  // - Fase Tumbuh (Aman) -> Crisp White + Deep Forest Green (#166534)
  if (fs === "harvest_ready") {
    return {
      cardClass: "bg-[#F5F0FF] border-[#8B5CF6] border-2",
      barBg: "bg-[#DDD6FE]",
      barFill: "bg-[#6D28D9]",
      iconVariant: "harvest_ready" as const,
      statusColor: "text-[#5B21B6]",
      badgeDot: "bg-[#6D28D9]",
    };
  }
  if (fs === "needs_feed" || fs === "soon") {
    return {
      cardClass: "bg-[#FFF2EE] border-[#E0532C] border-2",
      barBg: "bg-[#FAD1C6]",
      barFill: "bg-[#D94826]",
      iconVariant:
        batch.phase === "hatchery" ? ("hatchery" as const) : ("feeding" as const),
      statusColor: "text-[#B83214]",
      badgeDot: "bg-[#D94826]",
    };
  }
  if (batch.phase === "hatchery") {
    return {
      cardClass: "bg-[#EFF8FF] border-[#38BDF8]",
      barBg: "bg-[#CBE8FA]",
      barFill: "bg-[#0284C7]",
      iconVariant: "hatchery" as const,
      statusColor: "text-[#0369A1]",
      badgeDot: "bg-[#0284C7]",
    };
  }
  return {
    cardClass: "bg-white border-[#86C99E]",
    barBg: "bg-[#DCF2E4]",
    barFill: "bg-[#1B8A47]",
    iconVariant: "feeding" as const,
    statusColor: "text-[#166534]",
    badgeDot: "bg-[#1B8A47]",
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

  const parsedStartLarvae = Number(larvaeGram.replace(",", "."));
  const dayOneEstimate = estimateDayOneFeedGram(parsedStartLarvae);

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
    <div className="space-y-4">
      {/* Toast */}
      {toastMessage && (
        <div
          role="status"
          className="rounded-2xl bg-[#1F8449] text-white px-4 py-3 text-base font-bold flex items-center justify-between gap-2 shadow-sm"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{toastMessage}</span>
          </span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Tutup"
            className="p-1 hover:bg-white/15 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Error */}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FEE7E5] border border-[#F7B2AC] px-4 py-3 flex items-center justify-between gap-3"
        >
          <p className="text-sm font-bold text-[#991B1B]">{errorMessage}</p>
          <button
            type="button"
            onClick={() => void reloadAll()}
            className="shrink-0 min-h-[40px] px-3.5 rounded-xl bg-[#DC2626] text-white text-sm font-bold cursor-pointer"
          >
            Ulangi
          </button>
        </div>
      )}

      {isInitialLoading ? (
        <div className="space-y-4" aria-busy="true">
          <div className="h-48 rounded-3xl bg-[#E4F4E8] animate-pulse" />
          <div className="grid grid-cols-2 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-32 rounded-3xl bg-white border border-[#DCEAE0] animate-pulse"
              />
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* 1. HERO SUHU & LEMBAP + MASKOT MAGOBOX (NO CHART, MINIMAL TEXT) */}
          <section
            aria-label="Suhu dan kelembapan"
            className={`relative overflow-hidden rounded-3xl bg-gradient-to-br border p-4 sm:p-5 shadow-[0_3px_14px_rgba(25,94,52,0.06)] space-y-3.5 ${hero.heroBg}`}
          >
            <div className="pointer-events-none absolute -top-1 right-2 select-none">
              <MaggotMascot
                mood={hero.mood}
                className="w-28 h-20 sm:w-32 sm:h-24 drop-shadow-xs"
              />
            </div>

            <div className="relative z-10 pr-28 pt-1">
              <h2
                className={`text-2xl font-extrabold leading-tight ${hero.titleColor}`}
              >
                {hero.title}
              </h2>
            </div>

            <div className="relative z-10 grid grid-cols-2 gap-3">
              {/* Suhu */}
              <div className="rounded-2xl bg-white p-3.5 sm:p-4 shadow-xs flex flex-col gap-2">
                <div className="w-10 h-10 rounded-xl bg-[#E2F5E8] text-[#1E7E45] flex items-center justify-center">
                  <Thermometer className="w-5.5 h-5.5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[30px] sm:text-4xl font-extrabold tracking-tight tabular-nums leading-none text-[#123321]">
                    {currentTemp !== null
                      ? `${currentTemp.toFixed(1)}°C`
                      : "--°C"}
                  </p>
                  <p className="mt-1.5 text-sm font-bold text-[#496354]">
                    Suhu
                  </p>
                </div>
              </div>

              {/* Kelembapan */}
              <div className="rounded-2xl bg-white p-3.5 sm:p-4 shadow-xs flex flex-col gap-2">
                <div className="w-10 h-10 rounded-xl bg-[#DFF1FE] text-[#0284C7] flex items-center justify-center">
                  <Droplets className="w-5.5 h-5.5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-[30px] sm:text-4xl font-extrabold tracking-tight tabular-nums leading-none text-[#123321]">
                    {currentHumidity !== null
                      ? `${currentHumidity.toFixed(0)}%`
                      : "--%"}
                  </p>
                  <p className="mt-1.5 text-sm font-bold text-[#496354]">
                    Lembap
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 2. DAFTAR & KELOLA BOKS */}
          <section aria-label="Daftar boks" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-extrabold text-[#123321]">Boks</h2>
              <button
                type="button"
                onClick={openAddBoxModal}
                className="min-h-[42px] px-4 rounded-2xl bg-[#1F8449] text-white text-sm font-extrabold inline-flex items-center gap-1.5 shadow-xs hover:bg-[#196E3C] active:scale-95 transition cursor-pointer"
              >
                <Plus className="w-4.5 h-4.5" aria-hidden="true" />
                <span>Boks</span>
              </button>
            </div>

            {/* Clean 4-Tab Filter Row (Big Text, No Tiny Counters) */}
            <div
              role="tablist"
              aria-label="Filter boks"
              className="grid grid-cols-4 p-1 rounded-2xl bg-[#E7F4EB] border border-[#CBE7D4]"
            >
              {(
                [
                  { id: "all", label: "Semua", dot: false },
                  { id: "feed", label: "Makan", dot: hasNeedFeed },
                  { id: "empty", label: "Kosong", dot: false },
                  { id: "harvest", label: "Panen", dot: false },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className={`min-h-[42px] rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      active
                        ? "bg-white text-[#145C32] shadow-xs"
                        : "text-[#3B624B] hover:text-[#14291E]"
                    }`}
                  >
                    {tab.dot && (
                      <span className="w-2 h-2 rounded-full bg-[#D94826] shrink-0" />
                    )}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* 2-Column Visual Box Grid */}
            {filteredBoxes.length === 0 ? (
              <div className="rounded-3xl bg-white border border-dashed border-[#C3DFCE] py-10 text-center">
                <p className="text-base font-bold text-[#5A7265]">Kosong</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {filteredBoxes.map((box) => {
                  const batch = box.active_batch;
                  const shortName = getShortBoxName(box);
                  const style = getBoxCardStyle(box);

                  if (!batch) {
                    return (
                      <button
                        key={box.id}
                        type="button"
                        onClick={() => openBoxSheet(box)}
                        className={`rounded-3xl border p-3.5 text-left flex flex-col justify-between gap-2.5 shadow-[0_2px_8px_rgba(20,41,30,0.03)] active:scale-[0.98] transition cursor-pointer ${style.cardClass}`}
                      >
                        <span className="text-base font-extrabold text-[#14291E] truncate">
                          {shortName}
                        </span>

                        <div className="flex items-center gap-2.5">
                          <MaggotCircleIcon
                            variant="empty"
                            className="w-13 h-13 shrink-0"
                          />
                          <span className="text-base font-extrabold text-[#1F8449] inline-flex items-center gap-1">
                            <Play className="w-4 h-4" aria-hidden="true" />
                            <span>Mulai</span>
                          </span>
                        </div>

                        <div className="w-full h-2 rounded-full bg-[#EDF3EF]" />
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
                      key={box.id}
                      type="button"
                      onClick={() => openBoxSheet(box)}
                      className={`rounded-3xl border p-3.5 text-left flex flex-col justify-between gap-2.5 shadow-[0_2px_8px_rgba(20,41,30,0.04)] active:scale-[0.98] transition cursor-pointer ${style.cardClass}`}
                    >
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-base font-extrabold text-[#14291E] truncate">
                          {shortName}
                        </span>
                        <span className="text-sm font-extrabold text-[#4B6656] tabular-nums shrink-0">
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
                            className={`text-lg font-extrabold leading-tight truncate inline-flex items-center gap-1.5 ${style.statusColor}`}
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
                            <p className="text-sm font-bold text-[#4A3B36] tabular-nums mt-0.5 truncate">
                              {secondaryLine}
                            </p>
                          )}
                        </div>
                      </div>

                      <div
                        className={`w-full h-2 rounded-full overflow-hidden ${style.barBg}`}
                      >
                        <div
                          className={`h-full rounded-full ${style.barFill}`}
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
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="box-sheet-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedBoxId(null);
          }}
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#DCEAE0] p-5 space-y-4 max-h-[90vh] overflow-y-auto shadow-xl">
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
                      className="text-xl font-extrabold text-[#123321] truncate"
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
                      className="w-8 h-8 rounded-xl text-[#5A7265] hover:bg-[#F1F6F3] inline-flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </div>
                  {activeBatch && (
                    <p className="text-sm font-bold text-[#1E7E45] tabular-nums">
                      H+{activeBatch.age_days}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedBoxId(null)}
                aria-label="Tutup"
                className="w-10 h-10 rounded-2xl bg-[#F1F6F3] text-[#4B6656] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Inline Edit Box */}
            {isEditingBox && (
              <form
                onSubmit={(e) => void handleSaveBoxSettings(e)}
                className="rounded-2xl bg-[#F6FAF4] border border-[#DCEAE0] p-4 space-y-3"
              >
                <div className="space-y-1">
                  <label
                    htmlFor="edit-box-name"
                    className="block text-sm font-bold text-[#14291E]"
                  >
                    Nama Boks
                  </label>
                  <input
                    id="edit-box-name"
                    type="text"
                    required
                    value={editBoxName}
                    onChange={(e) => setEditBoxName(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-white border border-[#C6DFD1] text-base font-bold text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                  />
                </div>

                {activeBatch && (
                  <div className="space-y-1">
                    <label
                      htmlFor="edit-larvae-weight"
                      className="block text-sm font-bold text-[#14291E]"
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
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-white border border-[#C6DFD1] text-base font-bold text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  {!confirmHideBox ? (
                    <button
                      type="button"
                      onClick={() => setConfirmHideBox(true)}
                      className="text-sm font-bold text-[#DC2626] hover:underline cursor-pointer"
                    >
                      Hapus Boks
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmHideBox(false)}
                        className="px-3 py-2 rounded-xl bg-white text-sm font-bold text-[#4B6656] cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={isSavingBox}
                        onClick={() => void handleHideBox()}
                        className="px-3 py-2 rounded-xl bg-[#DC2626] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
                      >
                        Hapus
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSavingBox}
                    className="min-h-[42px] px-4 rounded-xl bg-[#1F8449] text-white text-sm font-extrabold disabled:opacity-50 cursor-pointer"
                  >
                    Simpan
                  </button>
                </div>
              </form>
            )}

            {sheetError && (
              <p className="rounded-2xl bg-[#FEE7E5] border border-[#F7B2AC] px-4 py-3 text-sm font-bold text-[#B91C1C]">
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
                    className="block text-base font-extrabold text-[#14291E]"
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
                      className="w-full min-h-[56px] rounded-2xl border border-[#C6DFD1] bg-[#F6FAF4] pl-4 pr-18 text-2xl font-extrabold text-[#123321] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-base font-extrabold text-[#4B6656]">
                      gram
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {QUICK_LARVAE_GRAMS.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setLarvaeGram(String(g))}
                        className={`min-h-[44px] rounded-xl text-sm font-extrabold border transition cursor-pointer ${
                          larvaeGram === String(g)
                            ? "bg-[#1F8449] text-white border-[#1F8449]"
                            : "bg-[#F6FAF4] text-[#24402F] border-[#D5E6DA] hover:bg-[#E7F5EC]"
                        }`}
                      >
                        {g} g
                      </button>
                    ))}
                  </div>

                  {dayOneEstimate > 0 && (
                    <p className="text-sm font-bold text-[#1E7E45]">
                      &nbsp;
                    </p>
                  )}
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
                  className="w-full min-h-[54px] rounded-2xl bg-[#1F8449] text-white text-base font-extrabold inline-flex items-center justify-center gap-2 hover:bg-[#196E3C] active:scale-[0.99] transition disabled:opacity-50 cursor-pointer"
                >
                  <Play className="w-5 h-5" aria-hidden="true" />
                  <span>{isStartingCycle ? "Memulai..." : "Mulai Siklus"}</span>
                </button>
              </form>
            ) : (
              /* CASE B: ACTIVE -> PREDIKSI & BERI MAKAN (GRAM) */
              <div className="space-y-4">
                {/* 2 Colorful Stat Cards */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div
                    className={`rounded-2xl border p-3.5 ${
                      activeBatch.prediction.feed_status === "needs_feed" ||
                      activeBatch.prediction.feed_status === "soon"
                        ? "bg-[#FFF2EE] border-[#E0532C]"
                        : activeBatch.prediction.feed_status === "harvest_ready"
                          ? "bg-[#F5F0FF] border-[#8B5CF6]"
                          : "bg-[#EAF8EE] border-[#86C99E]"
                    }`}
                  >
                    <p className="text-sm font-bold text-[#4B5850]">
                      Makan Lagi
                    </p>
                    <p
                      className={`text-xl font-extrabold mt-0.5 leading-tight ${
                        activeBatch.prediction.feed_status === "needs_feed" ||
                        activeBatch.prediction.feed_status === "soon"
                          ? "text-[#B83214]"
                          : activeBatch.prediction.feed_status ===
                              "harvest_ready"
                            ? "text-[#5B21B6]"
                            : "text-[#145C32]"
                      }`}
                    >
                      {formatNextFeedShort(activeBatch.prediction)}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#F6FAF4] border border-[#DCEAE0] p-3.5">
                    <p className="text-sm font-bold text-[#4B6656]">
                      {activeBatch.prediction.feed_status === "harvest_ready"
                        ? "Total Pakan"
                        : "Takaran"}
                    </p>
                    <p className="text-xl font-extrabold text-[#123321] tabular-nums mt-0.5 leading-tight">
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
                    className="rounded-2xl bg-[#FEF5D6] border border-[#F4CA64] p-3.5 space-y-2.5"
                  >
                    <label
                      htmlFor="quick-larvae-weight"
                      className="block text-sm font-extrabold text-[#7A4B11]"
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
                        className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-white border border-[#E8C567] text-base font-bold text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                      />
                      <button
                        type="submit"
                        disabled={isSavingWeight}
                        className="min-h-[46px] px-4 rounded-xl bg-[#1F8449] text-white text-sm font-extrabold disabled:opacity-50 cursor-pointer"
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
                    className="block text-base font-extrabold text-[#14291E]"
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
                      className="w-full min-h-[56px] rounded-2xl border border-[#C6DFD1] bg-[#F6FAF4] pl-4 pr-18 text-2xl font-extrabold text-[#123321] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-base font-extrabold text-[#4B6656]">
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
                          className={`min-h-[44px] px-1 rounded-xl text-sm font-extrabold border transition cursor-pointer ${
                            isSelected
                              ? "bg-[#1F8449] text-white border-[#1F8449]"
                              : isRecommended
                                ? "bg-[#E7F5EC] text-[#145C32] border-[#62B87F]"
                                : "bg-[#F6FAF4] text-[#24402F] border-[#D5E6DA] hover:bg-[#E7F5EC]"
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
                    className="w-full min-h-[54px] rounded-2xl bg-[#1F8449] text-white text-base font-extrabold inline-flex items-center justify-center gap-2 hover:bg-[#196E3C] active:scale-[0.99] transition disabled:opacity-50 cursor-pointer"
                  >
                    <Utensils className="w-5 h-5" aria-hidden="true" />
                    <span>{isSavingFeed ? "Menyimpan..." : "Simpan Pakan"}</span>
                  </button>
                </form>

                {/* Recent Feedings (only shown when entries exist) */}
                {!isLoadingFeedings && feedings.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-sm font-extrabold text-[#4B6656]">
                      Riwayat
                    </p>
                    <ul className="space-y-1.5 max-h-36 overflow-y-auto">
                      {feedings.slice(0, 6).map((item) => {
                        const isConfirming = confirmDeleteFeedId === item.id;
                        return (
                          <li
                            key={item.id}
                            className="rounded-2xl bg-[#F6FAF4] border border-[#E2EDE5] px-3.5 py-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-3">
                              <span className="text-sm font-bold text-[#4B6656] [word-spacing:0.25em]">
                                {formatFullDateId(item.feed_date)}
                              </span>
                              <span className="text-base font-extrabold text-[#123321] tabular-nums">
                                {formatGram(item.amount_gram)}
                              </span>
                            </div>

                            {isConfirming ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteFeedId(null)}
                                  className="px-3 py-1.5 rounded-xl bg-white text-sm font-bold text-[#4B6656] cursor-pointer"
                                >
                                  Batal
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingFeedId === item.id}
                                  onClick={() =>
                                    void handleDeleteFeeding(item.id)
                                  }
                                  className="px-3 py-1.5 rounded-xl bg-[#DC2626] text-white text-sm font-extrabold cursor-pointer disabled:opacity-50"
                                >
                                  Hapus
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteFeedId(item.id)}
                                aria-label="Hapus pakan"
                                className="w-9 h-9 rounded-xl text-[#7A9184] hover:text-[#DC2626] hover:bg-[#FEE7E5] inline-flex items-center justify-center cursor-pointer"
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
                    className={`w-full min-h-[50px] rounded-2xl text-base font-extrabold inline-flex items-center justify-center gap-2 border transition cursor-pointer ${
                      activeBatch.prediction.feed_status === "harvest_ready"
                        ? "bg-[#F5F0FF] border-[#8B5CF6] text-[#5B21B6] hover:bg-[#EDE4FF]"
                        : "bg-[#F3F8F5] border-[#D4E6DA] text-[#1C5A35] hover:bg-[#E7F4EB]"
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
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-box-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddBoxModal(false);
          }}
        >
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-white border border-[#DCEAE0] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3
                id="add-box-title"
                className="text-lg font-extrabold text-[#14291E]"
              >
                Tambah Boks
              </h3>
              <button
                type="button"
                onClick={() => setShowAddBoxModal(false)}
                aria-label="Tutup"
                className="w-10 h-10 rounded-2xl bg-[#F1F6F3] text-[#4B6656] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {boxModalError && (
              <p className="rounded-2xl bg-[#FEE7E5] border border-[#F7B2AC] px-4 py-3 text-sm font-bold text-[#B91C1C]">
                {boxModalError}
              </p>
            )}

            <form onSubmit={(e) => void handleAddBox(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="new-box-name"
                  className="block text-base font-extrabold text-[#14291E]"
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
                  className="w-full min-h-[52px] px-4 rounded-2xl bg-[#F6FAF4] border border-[#C6DFD1] text-base font-bold text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddBoxModal(false)}
                  className="min-h-[48px] rounded-2xl bg-[#F2F6F3] text-base font-bold text-[#4B6656] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingBox}
                  className="min-h-[48px] rounded-2xl bg-[#1F8449] text-white text-base font-extrabold hover:bg-[#196E3C] disabled:opacity-50 cursor-pointer"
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
