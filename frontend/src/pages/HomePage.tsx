import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Droplets,
  PackageCheck,
  Pencil,
  Play,
  Plus,
  Thermometer,
  Trash2,
  Utensils,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";

import leafCardBg from "../assets/cards/leaf-card-bg.jpg";
import maggotBoxLeaf from "../assets/cards/maggot-box-leaf.png";
import maggotHeroImg from "../assets/maggot-hero.png";
import { DatePickerField } from "../components/DatePickerField";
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
  formatFullDateTimeWib,
  formatGram,
  formatNextFeedShort,
  formatTimeWib,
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
      tintOverlay:
        "linear-gradient(120deg, rgba(254, 240, 238, 0.94) 0%, rgba(255, 248, 247, 0.88) 55%, rgba(254, 232, 229, 0.82) 100%)",
      borderColor: "border-[#F3C2BC]/90",
      iconBg:
        "bg-gradient-to-b from-[#E53E30] to-[#C6281C] text-white shadow-[0_6px_14px_-3px_rgba(198,40,28,0.42)]",
      titleColor: "text-[#991B1B]",
      subColor: "text-[#B42318]/85",
      kind: "offline" as const,
    };
  }
  if (status === "danger") {
    return {
      title: "Panas!",
      defaultSub: "Buka ventilasi & aduk media",
      tintOverlay:
        "linear-gradient(120deg, rgba(254, 240, 238, 0.94) 0%, rgba(255, 248, 247, 0.88) 55%, rgba(254, 232, 229, 0.82) 100%)",
      borderColor: "border-[#F3C2BC]/90",
      iconBg:
        "bg-gradient-to-b from-[#E53E30] to-[#C6281C] text-white shadow-[0_6px_14px_-3px_rgba(198,40,28,0.42)]",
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
      tintOverlay:
        "linear-gradient(120deg, rgba(255, 249, 232, 0.94) 0%, rgba(255, 252, 242, 0.88) 55%, rgba(254, 242, 206, 0.82) 100%)",
      borderColor: "border-[#F2D285]/90",
      iconBg:
        "bg-gradient-to-b from-[#E78B12] to-[#C96A04] text-white shadow-[0_6px_14px_-3px_rgba(201,106,4,0.38)]",
      titleColor: "text-[#8A3B0D]",
      subColor: "text-[#92400E]/85",
      kind: "warning" as const,
    };
  }
  return {
    title: "Sensor Aktif",
    defaultSub: "Suhu & lembap aman",
    tintOverlay:
      "linear-gradient(115deg, rgba(236, 248, 239, 0.86) 0%, rgba(248, 253, 249, 0.78) 56%, rgba(231, 245, 234, 0.65) 100%)",
    borderColor: "border-white/95",
    iconBg:
      "bg-gradient-to-b from-[#288A4E] to-[#176134] text-white shadow-[0_6px_14px_-3px_rgba(23,97,52,0.4)]",
    titleColor: "text-[#0F2418]",
    subColor: "text-[#435D4E]",
    kind: "optimal" as const,
  };
}

function getTempTone(temp: number | null) {
  if (temp === null) {
    return {
      pill: null,
      pillClass: "",
      iconBox: "bg-[#EDF3EF] text-[#5B7466]",
      glow: "rgba(214, 234, 221, 0.45)",
      ringStroke: "#D2E5D8",
    };
  }
  if (temp > 32) {
    return {
      pill: "Panas",
      pillClass: "bg-[#FEE4E2] text-[#B42318]",
      iconBox: "bg-[#FEE4E2] text-[#D92D20]",
      glow: "rgba(254, 205, 200, 0.58)",
      ringStroke: "#F9C6C0",
    };
  }
  if (temp > 30) {
    return {
      pill: "Hangat",
      pillClass: "bg-[#FEF0C7] text-[#B45309]",
      iconBox: "bg-[#FEF0C7] text-[#D97706]",
      glow: "rgba(253, 230, 168, 0.58)",
      ringStroke: "#F6DA93",
    };
  }
  if (temp < 27) {
    return {
      pill: "Dingin",
      pillClass: "bg-[#E0F2FE] text-[#0369A1]",
      iconBox: "bg-[#E0F2FE] text-[#0284C7]",
      glow: "rgba(186, 230, 253, 0.58)",
      ringStroke: "#B5E1FA",
    };
  }
  return {
    pill: "Aman",
    pillClass: "bg-[#E3F3E8] text-[#176536]",
    iconBox: "bg-[#E3F3E8] text-[#1E753E]",
    glow: "rgba(196, 235, 208, 0.58)",
    ringStroke: "#C4E6CF",
  };
}

function getHumidityTone(hum: number | null) {
  if (hum === null) {
    return {
      pill: null,
      pillClass: "",
      iconBox: "bg-[#ECF3F4] text-[#587478]",
      glow: "rgba(210, 234, 238, 0.45)",
      ringStroke: "#CEE4E8",
    };
  }
  if (hum < 60) {
    return {
      pill: "Kering",
      pillClass: "bg-[#FEF0C7] text-[#B45309]",
      iconBox: "bg-[#FEF0C7] text-[#D97706]",
      glow: "rgba(253, 230, 168, 0.56)",
      ringStroke: "#F6DA93",
    };
  }
  if (hum > 75) {
    return {
      pill: "Basah",
      pillClass: "bg-[#E0F2FE] text-[#0369A1]",
      iconBox: "bg-[#E0F2FE] text-[#0284C7]",
      glow: "rgba(186, 230, 253, 0.6)",
      ringStroke: "#B5E1FA",
    };
  }
  return {
    pill: "Aman",
    pillClass: "bg-[#E2F4F6] text-[#0F6E7D]",
    iconBox: "bg-[#E2F4F6] text-[#0E7490]",
    glow: "rgba(186, 232, 238, 0.58)",
    ringStroke: "#BBE2E8",
  };
}

function getBoxCardStyle(box: BoxResponse) {
  const batch = box.active_batch;
  if (!batch) {
    return {
      cardVariantClass: "ios-leaf-card-empty",
      leafBgClass:
        "opacity-[0.14] grayscale-[50%] group-hover:opacity-[0.28] group-hover:grayscale-0",
      overlayStyle:
        "linear-gradient(180deg, rgba(244, 247, 244, 0.32) 0%, rgba(244, 247, 244, 0.14) 100%)",
      agePillClass: "bg-[#EBF2ED] text-[#526B5C]",
      barBg: "bg-[#DCE6DF]/70",
      barFill: "bg-[#C2D1C8]",
      kind: "empty" as const,
      statusColor: "text-[#142D1E]",
      secondaryColor: "text-[#5A7264]",
    };
  }

  const fs = batch.prediction.feed_status;
  if (fs === "harvest_ready") {
    return {
      cardVariantClass: "ios-leaf-card-harvest",
      leafBgClass: "opacity-65",
      overlayStyle:
        "radial-gradient(ellipse 96% 90% at 52% 0%, rgba(224, 206, 255, 0.82) 0%, rgba(246, 240, 255, 0.86) 54%, rgba(252, 249, 255, 0.64) 100%)",
      agePillClass: "bg-[#EDE6FE] text-[#5B21B6]",
      barBg: "bg-[#E5DCFC]",
      barFill: "bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6]",
      kind: "harvest_ready" as const,
      statusColor: "text-[#5B21B6]",
      secondaryColor: "text-[#5E4B8A]",
    };
  }
  if (fs === "needs_feed") {
    return {
      cardVariantClass: "ios-leaf-card-feed",
      leafBgClass: "opacity-75",
      overlayStyle:
        "radial-gradient(ellipse 96% 90% at 48% 0%, rgba(254, 198, 184, 0.86) 0%, rgba(255, 238, 233, 0.88) 54%, rgba(255, 247, 245, 0.64) 100%)",
      agePillClass: "bg-[#FBE0D9] text-[#BA341E]",
      barBg: "bg-[#F4D6CE]",
      barFill: "bg-gradient-to-r from-[#D54326] to-[#EA633E]",
      kind: "needs_feed" as const,
      statusColor: "text-[#C0341E]",
      secondaryColor: "text-[#7A443A]",
    };
  }
  if (fs === "soon") {
    return {
      cardVariantClass: "ios-leaf-card-soon",
      leafBgClass: "opacity-55",
      overlayStyle:
        "radial-gradient(ellipse 96% 90% at 48% 0%, rgba(254, 226, 152, 0.84) 0%, rgba(255, 247, 224, 0.86) 54%, rgba(255, 252, 242, 0.64) 100%)",
      agePillClass: "bg-[#FEF0C7] text-[#B45309]",
      barBg: "bg-[#F7E5B5]",
      barFill: "bg-gradient-to-r from-[#D97706] to-[#F59E0B]",
      kind: "soon" as const,
      statusColor: "text-[#B45309]",
      secondaryColor: "text-[#855218]",
    };
  }
  if (fs === "no_weight") {
    return {
      cardVariantClass: "ios-leaf-card-info",
      leafBgClass: "opacity-35",
      overlayStyle:
        "radial-gradient(ellipse 96% 90% at 48% 0%, rgba(206, 233, 254, 0.80) 0%, rgba(240, 248, 255, 0.86) 54%, rgba(248, 252, 255, 0.68) 100%)",
      agePillClass: "bg-[#E0F2FE] text-[#0369A1]",
      barBg: "bg-[#D2E9FA]",
      barFill: "bg-gradient-to-r from-[#0284C7] to-[#38BDF8]",
      kind: "no_weight" as const,
      statusColor: "text-[#0369A1]",
      secondaryColor: "text-[#3B6B86]",
    };
  }
  return {
    cardVariantClass: "ios-leaf-card-ok",
    leafBgClass: "opacity-48",
    overlayStyle:
      "radial-gradient(ellipse 96% 90% at 52% 0%, rgba(210, 242, 221, 0.74) 0%, rgba(242, 252, 246, 0.85) 54%, rgba(250, 254, 251, 0.70) 100%)",
    agePillClass: "bg-[#E2F2E6] text-[#1D6A39]",
    barBg: "bg-[#DCE8DF]",
    barFill: "bg-gradient-to-r from-[#1D793D] to-[#369D54]",
    kind: "feeding" as const,
    statusColor: "text-[#14532D]",
    secondaryColor: "text-[#435D4E]",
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
  const recordedTimeLabel = formatTimeWib(latest?.reading?.recorded_at);
  const recordedTimeTitle = formatFullDateTimeWib(latest?.reading?.recorded_at);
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

  const tempTone = getTempTone(currentTemp);
  const humTone = getHumidityTone(currentHumidity);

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
    <div className="space-y-6">
      {/* Dynamic-Island Style Bouncy Toast (portaled to body above header/dock) */}
      {toastMessage &&
        createPortal(
          <div
            role="status"
            className="fixed top-[72px] left-1/2 z-[60] w-max max-w-[calc(100vw-2rem)] rounded-full bg-[#113D23]/95 backdrop-blur-xl text-white pl-4 pr-2.5 py-2.5 text-sm font-bold flex items-center gap-2.5 border border-white/15 shadow-[0_14px_34px_-6px_rgba(12,34,21,0.38)] animate-toast-enter"
          >
            <CheckCircle2
              className="w-4.5 h-4.5 shrink-0 text-[#86EFAC]"
              aria-hidden="true"
            />
            <span className="truncate">{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              aria-label="Tutup"
              className="w-7 h-7 rounded-full hover:bg-white/15 inline-flex items-center justify-center shrink-0 transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>,
          document.body,
        )}

      {/* Error */}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-[22px] bg-[#FEF2F0] border border-[#F5BDB6] px-4 py-3 flex items-center justify-between gap-3 shadow-[0_6px_18px_-6px_rgba(180,35,24,0.14)]"
        >
          <p className="text-sm font-bold text-[#B42318]">{errorMessage}</p>
          <button
            type="button"
            onClick={() => void reloadAll()}
            className="ios-press shrink-0 min-h-[38px] px-4 rounded-full bg-[#D92D20] hover:bg-[#B42318] text-white text-xs sm:text-sm font-bold cursor-pointer"
          >
            Ulangi
          </button>
        </div>
      )}

      {isInitialLoading ? (
        <div className="space-y-4" aria-busy="true">
          <div className="h-[104px] rounded-[26px] bg-white/80 border border-white animate-pulse" />
          <div className="grid grid-cols-2 gap-3.5">
            <div className="h-[126px] rounded-[26px] bg-white/85 border border-white animate-pulse" />
            <div className="h-[126px] rounded-[26px] bg-white/85 border border-white animate-pulse" />
          </div>
          <div className="h-12 rounded-full bg-white/70 border border-white animate-pulse" />
          <div className="grid grid-cols-2 gap-3.5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-[124px] rounded-[24px] bg-white/85 border border-white animate-pulse"
              />
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* 1. HERO STATUS BANNER + CRISP iOS METRIC WIDGET CARDS */}
          <section aria-label="Suhu dan kelembapan" className="space-y-3.5">
            {/* Slim Botanical Glass Status Banner with 3D Pop-Out Maggot */}
            <div className="relative pt-5 sm:pt-6">
              <div
                className={`relative rounded-[26px] border px-4 py-3.5 sm:px-5 sm:py-4 min-h-[86px] sm:min-h-[94px] flex items-center shadow-[0_12px_28px_-12px_rgba(16,46,28,0.12),0_2px_7px_-2px_rgba(16,46,28,0.05),inset_0_1.5px_0_rgba(255,255,255,0.96)] ${hero.borderColor}`}
              >
                {/* Crisp clipped leaf backdrop + semantic veil */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute inset-0 rounded-[25px] overflow-hidden"
                >
                  <img
                    src={leafCardBg}
                    alt=""
                    className="w-full h-full object-cover object-bottom opacity-80"
                  />
                  <div
                    className="absolute inset-0"
                    style={{ background: hero.tintOverlay }}
                  />
                </div>

                {/* 3D Pop-out Maggot on Leaf with subtle organic float */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute inset-x-0 bottom-0 -top-10 sm:-top-12 overflow-hidden rounded-b-[25px] rounded-tr-[46px]"
                >
                  <img
                    src={maggotHeroImg}
                    alt=""
                    className="animate-float-gentle absolute -right-2 sm:right-0 -bottom-2.5 sm:-bottom-3.5 h-[106px] sm:h-[140px] w-auto max-w-none object-contain drop-shadow-[0_6px_12px_rgba(16,46,28,0.12)]"
                  />
                </div>

                <div className="relative z-10 flex items-center gap-3 sm:gap-3.5 pr-[144px] sm:pr-52 min-w-0">
                  <div
                    className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center shrink-0 ring-2 ring-white/75 ${hero.iconBg}`}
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
                      className={`text-lg sm:text-[21px] font-extrabold tracking-[-0.025em] leading-tight truncate ${hero.titleColor}`}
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

            {/* Crisp, Non-Blurry Modern iOS Metric Widget Cards (Suhu & Lembap) */}
            <div className="grid grid-cols-2 gap-3.5">
              {/* Suhu */}
              <div className="ios-metric-card rounded-[26px] p-4 sm:p-5 min-h-[126px] sm:min-h-[138px] flex flex-col justify-between">
                {/* Clean soft corner ambient light + crisp geometric rings (zero blur haze!) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-8 -bottom-10 w-36 h-36 rounded-full"
                  style={{
                    background: `radial-gradient(circle, ${tempTone.glow} 0%, rgba(255,255,255,0) 70%)`,
                  }}
                />
                <svg
                  aria-hidden="true"
                  viewBox="0 0 120 120"
                  fill="none"
                  className="pointer-events-none absolute -right-4 -bottom-4 w-24 h-24 opacity-55"
                >
                  <circle
                    cx="82"
                    cy="82"
                    r="34"
                    stroke={tempTone.ringStroke}
                    strokeWidth="1.5"
                  />
                  <circle
                    cx="82"
                    cy="82"
                    r="52"
                    stroke={tempTone.ringStroke}
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                  />
                </svg>

                <div className="relative z-10 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm sm:text-[15px] font-bold text-[#3D5748] leading-tight">
                      Suhu
                    </p>
                    {recordedTimeLabel && (
                      <p
                        title={
                          recordedTimeTitle
                            ? `Diambil pada ${recordedTimeTitle}`
                            : undefined
                        }
                        className={`mt-1 inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] font-semibold tabular-nums leading-none ${
                          isSensorOffline
                            ? "text-[#9A6B5C]"
                            : "text-[#6C8275]"
                        }`}
                      >
                        <Clock
                          className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0 opacity-80"
                          aria-hidden="true"
                        />
                        <span>{recordedTimeLabel}</span>
                      </p>
                    )}
                  </div>
                  <span
                    className={`w-9 h-9 sm:w-10 sm:h-10 rounded-[13px] inline-flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] ${tempTone.iconBox}`}
                  >
                    <Thermometer
                      className="w-[19px] h-[19px] sm:w-5 sm:h-5"
                      strokeWidth={2.3}
                      aria-hidden="true"
                    />
                  </span>
                </div>

                <div className="relative z-10 flex items-end justify-between gap-2 mt-2">
                  <p className="text-[27px] sm:text-[38px] font-extrabold tracking-[-0.035em] tabular-nums leading-none text-[#0F2418]">
                    {currentTemp !== null ? (
                      <>
                        {currentTemp.toFixed(1)}
                        <span className="text-base sm:text-[22px] font-bold text-[#526D5D] ml-0.5">
                          °C
                        </span>
                      </>
                    ) : (
                      <span className="text-[#8CA195]">--°C</span>
                    )}
                  </p>

                  {tempTone.pill && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold tracking-tight shrink-0 ${tempTone.pillClass}`}
                    >
                      {tempTone.pill}
                    </span>
                  )}
                </div>
              </div>

              {/* Kelembapan */}
              <div className="ios-metric-card rounded-[26px] p-4 sm:p-5 min-h-[126px] sm:min-h-[138px] flex flex-col justify-between">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-8 -bottom-10 w-36 h-36 rounded-full"
                  style={{
                    background: `radial-gradient(circle, ${humTone.glow} 0%, rgba(255,255,255,0) 70%)`,
                  }}
                />
                <svg
                  aria-hidden="true"
                  viewBox="0 0 120 120"
                  fill="none"
                  className="pointer-events-none absolute -right-4 -bottom-4 w-24 h-24 opacity-55"
                >
                  <circle
                    cx="82"
                    cy="82"
                    r="34"
                    stroke={humTone.ringStroke}
                    strokeWidth="1.5"
                  />
                  <circle
                    cx="82"
                    cy="82"
                    r="52"
                    stroke={humTone.ringStroke}
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                  />
                </svg>

                <div className="relative z-10 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm sm:text-[15px] font-bold text-[#3D5748] leading-tight">
                      Lembap
                    </p>
                    {recordedTimeLabel && (
                      <p
                        title={
                          recordedTimeTitle
                            ? `Diambil pada ${recordedTimeTitle}`
                            : undefined
                        }
                        className={`mt-1 inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] font-semibold tabular-nums leading-none ${
                          isSensorOffline
                            ? "text-[#9A6B5C]"
                            : "text-[#6C8275]"
                        }`}
                      >
                        <Clock
                          className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0 opacity-80"
                          aria-hidden="true"
                        />
                        <span>{recordedTimeLabel}</span>
                      </p>
                    )}
                  </div>
                  <span
                    className={`w-9 h-9 sm:w-10 sm:h-10 rounded-[13px] inline-flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] ${humTone.iconBox}`}
                  >
                    <Droplets
                      className="w-[19px] h-[19px] sm:w-5 sm:h-5"
                      strokeWidth={2.3}
                      aria-hidden="true"
                    />
                  </span>
                </div>

                <div className="relative z-10 flex items-end justify-between gap-2 mt-2">
                  <p className="text-[27px] sm:text-[38px] font-extrabold tracking-[-0.035em] tabular-nums leading-none text-[#0F2418]">
                    {currentHumidity !== null ? (
                      <>
                        {currentHumidity.toFixed(0)}
                        <span className="text-base sm:text-[22px] font-bold text-[#526D5D] ml-0.5">
                          %
                        </span>
                      </>
                    ) : (
                      <span className="text-[#8CA195]">--%</span>
                    )}
                  </p>

                  {humTone.pill && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold tracking-tight shrink-0 ${humTone.pillClass}`}
                    >
                      {humTone.pill}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* 2. DAFTAR & KELOLA BOKS (MATCHING CLEAN iOS REFERENCE UI) */}
          <section aria-label="Daftar boks" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[26px] sm:text-[28px] font-extrabold tracking-[-0.03em] text-[#0E2417] leading-none">
                Boks
              </h2>
              <button
                type="button"
                onClick={openAddBoxModal}
                aria-label="Tambah boks"
                className="ios-press min-h-[42px] px-4.5 rounded-full bg-gradient-to-b from-[#2B7341] to-[#1B532C] hover:from-[#307E48] hover:to-[#1F5E32] text-white text-sm font-bold inline-flex items-center gap-1.5 shadow-[0_7px_18px_-4px_rgba(24,84,42,0.42),inset_0_1px_0_rgba(255,255,255,0.24)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E6B3A]/40 cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.6]" aria-hidden="true" />
                <span>Boks</span>
              </button>
            </div>

            {/* Frosted Glass 4-Tab Pill Segmented Filter with Bouncy Spring Slider */}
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
                  className="ios-glass-pill relative grid grid-cols-4 p-1.5 rounded-full"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 w-[calc((100%-12px)/4)] rounded-full bg-white shadow-[0_4px_12px_-2px_rgba(16,42,24,0.12),0_1px_2px_rgba(16,42,24,0.06)] transition-transform duration-500 ease-[cubic-bezier(0.34,1.38,0.64,1)] will-change-transform"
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
                        className={`relative z-10 min-h-[38px] sm:min-h-[40px] rounded-full text-[13px] sm:text-sm inline-flex items-center justify-center gap-1.5 transition-all duration-300 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E6B3A]/35 cursor-pointer ${
                          active
                            ? "text-[#0E2417] font-extrabold"
                            : "text-[#425B4C] font-semibold hover:text-[#0E2417]"
                        }`}
                      >
                        {tab.dot && (
                          <span className="w-2 h-2 rounded-full bg-[#DE4A2B] shrink-0 shadow-[0_0_0_2px_rgba(222,74,43,0.18)]" />
                        )}
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })()}

            {/* 2-Column Botanical Glass Boks Grid */}
            {filteredBoxes.length === 0 ? (
              <div
                key={`empty-${filter}`}
                className="ios-card rounded-[26px] py-11 px-4 text-center animate-filter-card"
              >
                <p className="text-base font-semibold text-[#5A7264]">
                  {filter === "harvest"
                    ? "Belum ada siap panen"
                    : filter === "feed"
                      ? "Semua sudah makan"
                      : filter === "empty"
                        ? "Semua boks terisi"
                        : "Belum ada boks"}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-3.5">
                {filteredBoxes.map((box, idx) => {
                  const batch = box.active_batch;
                  const shortName = getShortBoxName(box);
                  const style = getBoxCardStyle(box);
                  const staggerDelay = `${Math.min(idx, 9) * 44}ms`;

                  /* ---- EMPTY BOX CARD (e.g. Boks 2, Boks 4, Boks 5) ---- */
                  if (!batch) {
                    return (
                      <button
                        key={`${filter}-${box.id}`}
                        type="button"
                        onClick={() => openBoxSheet(box)}
                        style={{ animationDelay: staggerDelay }}
                        className={`group ios-leaf-card ${style.cardVariantClass} rounded-[24px] sm:rounded-[26px] min-h-[124px] sm:min-h-[132px] p-3.5 sm:p-4 text-left flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E6B3A]/40 cursor-pointer animate-filter-card`}
                      >
                        {/* Subtle Low-Opacity Leaf Backdrop for Empty Box */}
                        <img
                          src={leafCardBg}
                          alt=""
                          aria-hidden="true"
                          className={`pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-bottom transition-all duration-500 ease-[cubic-bezier(0.34,1.38,0.64,1)] group-hover:scale-[1.04] ${style.leafBgClass}`}
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0"
                          style={{ background: style.overlayStyle }}
                        />

                        {/* Desktop/Wide Horizontal Split | Mobile Compact Split */}
                        <div className="relative z-10 flex flex-col min-[480px]:flex-row min-[480px]:items-center gap-2.5 min-[480px]:gap-3.5 flex-1">
                          {/* Title on narrow mobile sits full-width at top */}
                          <span className="min-[480px]:hidden text-[15px] font-extrabold tracking-[-0.02em] text-[#284434]/85 group-hover:text-[#0F2418] transition-colors truncate">
                            {shortName}
                          </span>

                          {/* Dashed Plus Ring */}
                          <div className="flex items-center gap-2.5 min-[480px]:contents">
                            <span className="w-11 h-11 min-[480px]:w-14 min-[480px]:h-14 rounded-full border-[1.6px] border-dashed border-[#96ABA0] bg-white/40 backdrop-blur-[2px] flex items-center justify-center shrink-0 transition-all duration-400 ease-[cubic-bezier(0.34,1.45,0.64,1)] group-hover:scale-108 group-hover:border-[#1E6B3A] group-hover:bg-white/80">
                              <Plus
                                className="w-5 h-5 min-[480px]:w-6 min-[480px]:h-6 text-[#3A5E49] group-hover:text-[#1E6B3A] stroke-[1.9] transition-colors"
                                aria-hidden="true"
                              />
                            </span>

                            {/* Right Content Stack */}
                            <div className="min-w-0 flex-1 flex flex-col justify-between gap-2 min-[480px]:gap-2.5 self-stretch">
                              <span className="hidden min-[480px]:block text-[16px] sm:text-[17px] font-extrabold tracking-[-0.02em] text-[#284434]/85 group-hover:text-[#0F2418] transition-colors truncate">
                                {shortName}
                              </span>

                              <span className="text-[15px] sm:text-[16px] font-extrabold tracking-[-0.015em] text-[#234431]/85 group-hover:text-[#112A1C] transition-colors inline-flex items-center gap-1.5">
                                <Play
                                  className="w-4 h-4 fill-[#1E6E3B]/80 text-[#1E6E3B]/80 group-hover:fill-[#1E6E3B] group-hover:text-[#1E6E3B] shrink-0 transition-all duration-300 ease-[cubic-bezier(0.34,1.5,0.64,1)] group-hover:translate-x-0.5"
                                  aria-hidden="true"
                                />
                                <span>Mulai</span>
                              </span>

                              <div className="hidden min-[480px]:block w-full h-[6.5px] rounded-full bg-[#DCE6DF]/70" />
                            </div>
                          </div>
                        </div>

                        {/* Bottom inactive bar on narrow mobile */}
                        <div className="min-[480px]:hidden relative z-10 w-full h-[6px] rounded-full bg-[#DCE6DF]/70 mt-2.5" />
                      </button>
                    );
                  }

                  /* ---- ACTIVE BOX CARD (Normal / Makan! / Panen!) ---- */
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
                    (pred.feed_status === "needs_feed" ||
                      pred.feed_status === "soon") &&
                    pred.recommended_feed_gram
                      ? `~${formatGram(pred.recommended_feed_gram)}`
                      : null;

                  const isNeedsFeed = pred.feed_status === "needs_feed";
                  const isFeedSoon = pred.feed_status === "soon";
                  const isHarvestReady = pred.feed_status === "harvest_ready";
                  const isNoWeight = pred.feed_status === "no_weight";

                  return (
                    <button
                      key={`${filter}-${box.id}`}
                      type="button"
                      onClick={() => openBoxSheet(box)}
                      style={{ animationDelay: staggerDelay }}
                      className={`group ios-leaf-card ${style.cardVariantClass} rounded-[24px] sm:rounded-[26px] min-h-[124px] sm:min-h-[132px] p-3.5 sm:p-4 text-left flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E6B3A]/40 cursor-pointer animate-filter-card`}
                    >
                      {/* Supporting Soft Leaf Bokeh Card Backdrop (opacity varies by status) */}
                      <img
                        src={leafCardBg}
                        alt=""
                        aria-hidden="true"
                        className={`pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-bottom ${style.leafBgClass}`}
                      />
                      {/* Atmospheric State Glow Overlay */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{ background: style.overlayStyle }}
                      />

                      {/* Crisp Photorealistic Maggot-on-Leaf Anchored Bottom-Left */}
                      <img
                        src={maggotBoxLeaf}
                        alt=""
                        aria-hidden="true"
                        className="pointer-events-none select-none absolute bottom-0 left-0 w-[76px] min-[480px]:w-[43%] max-w-[126px] h-auto object-contain object-left-bottom transition-transform duration-500 ease-[cubic-bezier(0.34,1.38,0.64,1)] group-hover:scale-[1.06] origin-bottom-left"
                      />

                      {/* Floating Circular Status Badge Above Maggot */}
                      {isNeedsFeed && (
                        <span
                          aria-hidden="true"
                          style={{ animationDelay: `${Math.min(idx, 9) * 44 + 120}ms` }}
                          className="animate-badge-pop pointer-events-none absolute left-[46px] bottom-[44px] min-[480px]:left-[27%] min-[480px]:top-[22%] min-[480px]:bottom-auto z-20 w-6 h-6 min-[480px]:w-7 min-[480px]:h-7 rounded-full bg-gradient-to-b from-[#DC442C] to-[#BC2D19] text-white text-[13px] min-[480px]:text-sm font-black inline-flex items-center justify-center shadow-[0_4px_10px_rgba(188,45,25,0.42)] ring-2 ring-white/85"
                        >
                          !
                        </span>
                      )}
                      {isFeedSoon && (
                        <span
                          aria-hidden="true"
                          style={{ animationDelay: `${Math.min(idx, 9) * 44 + 120}ms` }}
                          className="animate-badge-pop pointer-events-none absolute left-[46px] bottom-[44px] min-[480px]:left-[27%] min-[480px]:top-[22%] min-[480px]:bottom-auto z-20 w-6 h-6 min-[480px]:w-7 min-[480px]:h-7 rounded-full bg-gradient-to-b from-[#F59E0B] to-[#D97706] text-white inline-flex items-center justify-center shadow-[0_4px_10px_rgba(217,119,6,0.38)] ring-2 ring-white/85"
                        >
                          <Clock className="w-3.5 h-3.5 stroke-[2.7]" />
                        </span>
                      )}
                      {isHarvestReady && (
                        <span
                          aria-hidden="true"
                          style={{ animationDelay: `${Math.min(idx, 9) * 44 + 120}ms` }}
                          className="animate-badge-pop pointer-events-none absolute left-[46px] bottom-[44px] min-[480px]:left-[27%] min-[480px]:top-[22%] min-[480px]:bottom-auto z-20 w-6 h-6 min-[480px]:w-7 min-[480px]:h-7 rounded-full bg-gradient-to-b from-[#8B5CF6] to-[#6D28D9] text-white inline-flex items-center justify-center shadow-[0_4px_10px_rgba(109,40,217,0.38)] ring-2 ring-white/85"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                      )}

                      {/* Content Column (Full top row on <480px, clean right split on >=480px matching reference!) */}
                      <div className="relative z-10 flex flex-col justify-between gap-2 min-[480px]:gap-2.5 flex-1 min-[480px]:pl-[42%]">
                        {/* Row 1: Box Name + Age Pill */}
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[15px] sm:text-[17px] font-extrabold tracking-[-0.02em] text-[#0F2418] truncate">
                            {shortName}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] sm:text-xs font-extrabold tabular-nums shrink-0 ${style.agePillClass}`}
                          >
                            H+{batch.age_days}
                          </span>
                        </div>

                        {/* Row 2: Status & Optional Feed Gram */}
                        <div className="pl-[68px] min-[480px]:pl-0 min-w-0">
                          <p
                            className={`text-[15px] sm:text-[18px] font-extrabold tracking-[-0.02em] leading-tight truncate inline-flex items-center gap-1.5 ${style.statusColor}`}
                          >
                            {isNeedsFeed ? (
                              <Utensils
                                className="w-4 h-4 sm:w-[17px] sm:h-[17px] shrink-0 text-[#C63620]"
                                strokeWidth={2.4}
                                aria-hidden="true"
                              />
                            ) : isFeedSoon ? (
                              <Clock
                                className="w-4 h-4 sm:w-[17px] sm:h-[17px] shrink-0 text-[#D97706]"
                                strokeWidth={2.4}
                                aria-hidden="true"
                              />
                            ) : isHarvestReady ? (
                              <PackageCheck
                                className="w-4 h-4 sm:w-[17px] sm:h-[17px] shrink-0 text-[#6D28D9]"
                                strokeWidth={2.4}
                                aria-hidden="true"
                              />
                            ) : isNoWeight ? (
                              <Pencil
                                className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-[#0284C7]"
                                strokeWidth={2.4}
                                aria-hidden="true"
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="w-[18px] h-[18px] sm:w-5 sm:h-5 rounded-full bg-[#1E753B] text-white inline-flex items-center justify-center shrink-0 shadow-[0_2px_6px_rgba(30,117,59,0.28)]"
                              >
                                <Check className="w-3 h-3 stroke-[3.2]" />
                              </span>
                            )}
                            <span className="truncate">{primaryLine}</span>
                          </p>
                          {secondaryLine && (
                            <p
                              className={`text-[11.5px] sm:text-[13px] font-semibold tabular-nums mt-0.5 truncate ${style.secondaryColor}`}
                            >
                              {secondaryLine}
                            </p>
                          )}
                        </div>

                        {/* Row 3: Sleek Animated Progress Bar */}
                        <div className="pl-[68px] min-[480px]:pl-0">
                          <div
                            className={`w-full h-[6px] sm:h-[6.5px] rounded-full overflow-hidden ${style.barBg}`}
                          >
                            <div
                              className={`h-full rounded-full animate-bar-grow ${style.barFill}`}
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* ==================== SHEET: AKSI BOKS (PORTALED) ==================== */}
      {selectedBox &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-[#0B1C12]/38 backdrop-blur-[6px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-backdrop-enter"
            role="dialog"
            aria-modal="true"
            aria-labelledby="box-sheet-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedBoxId(null);
            }}
          >
            <div className="w-full sm:max-w-md rounded-t-[32px] sm:rounded-[30px] bg-white/96 backdrop-blur-2xl border border-white/90 p-5 pt-3 sm:pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-4 max-h-[88dvh] overflow-y-auto shadow-[0_24px_60px_-14px_rgba(12,34,21,0.34),inset_0_1px_0_rgba(255,255,255,1)] animate-sheet-enter">
            {/* Mobile iOS Sheet Handle */}
            <div
              className="w-10 h-1.5 rounded-full bg-[#CBD8D0] mx-auto mb-1 sm:hidden"
              aria-hidden="true"
            />

            {/* Sheet Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                {/* Crisp Visual Box Thumbnail matching Card Style */}
                <div className="relative w-14 h-14 rounded-[18px] overflow-hidden border border-[#DCE7DF] bg-[#F4F8F5] flex items-center justify-center shrink-0 shadow-[0_4px_12px_-4px_rgba(16,44,26,0.12)]">
                  <img
                    src={leafCardBg}
                    alt=""
                    aria-hidden="true"
                    className={`absolute inset-0 w-full h-full object-cover object-bottom ${
                      selectedBox.active_batch
                        ? "opacity-75"
                        : "opacity-20 grayscale-[45%]"
                    }`}
                  />
                  {selectedBox.active_batch ? (
                    <img
                      src={maggotBoxLeaf}
                      alt=""
                      aria-hidden="true"
                      className="relative z-10 w-full h-full object-cover object-left-bottom"
                    />
                  ) : (
                    <span className="relative z-10 w-9 h-9 rounded-full border-[1.5px] border-dashed border-[#829B8C] bg-white/65 flex items-center justify-center">
                      <Plus className="w-4.5 h-4.5 text-[#1E6B3A]" />
                    </span>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3
                      id="box-sheet-title"
                      className="text-xl font-extrabold tracking-[-0.025em] text-[#0F2418] truncate"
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
                      className={`ios-press w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer ${
                        isEditingBox
                          ? "bg-[#E3F3E8] text-[#1E6B3A]"
                          : "text-[#5D7366] hover:bg-[#F1F5F2] hover:text-[#0F2418]"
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
                className="ios-press w-9 h-9 rounded-full bg-[#EFF4F1] hover:bg-[#E2ECE6] text-[#435D4E] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {/* Inline Edit Box */}
            {isEditingBox && (
              <form
                onSubmit={(e) => void handleSaveBoxSettings(e)}
                className="rounded-[22px] bg-[#F5F9F6] border border-[#DCE7DF] p-4 space-y-3 animate-popover-spring"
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
                    className="w-full min-h-[46px] px-3.5 rounded-[14px] bg-white border border-[#C9DDD0] text-base font-bold text-[#0F2418] focus:outline-none focus:ring-2 focus:ring-[#1E6B3A]/30 focus:border-[#1E6B3A] transition"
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
                      className="w-full min-h-[46px] px-3.5 rounded-[14px] bg-white border border-[#C9DDD0] text-base font-bold text-[#0F2418] focus:outline-none focus:ring-2 focus:ring-[#1E6B3A]/30 focus:border-[#1E6B3A] transition"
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
                        className="ios-press px-3 py-1.5 rounded-full bg-white border border-[#DCE7DF] text-xs font-bold text-[#465E50] cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={isSavingBox}
                        onClick={() => void handleHideBox()}
                        className="ios-press px-3 py-1.5 rounded-full bg-[#D92D20] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        Hapus
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSavingBox}
                    className="ios-press min-h-[40px] px-4 rounded-full bg-gradient-to-b from-[#2B7341] to-[#1B532C] text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
                  >
                    Simpan
                  </button>
                </div>
              </form>
            )}

            {sheetError && (
              <p className="rounded-[16px] bg-[#FEF2F0] border border-[#F5BDB6] px-4 py-3 text-sm font-bold text-[#B42318]">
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
                      className="w-full min-h-[56px] rounded-[18px] border border-[#CFE0D5] bg-[#F6FAF7] pl-4 pr-18 text-2xl font-extrabold text-[#0F2418] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1E6B3A]/30 focus:border-[#1E6B3A] focus:bg-white transition"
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
                        className={`ios-press min-h-[42px] rounded-[14px] text-sm font-bold border cursor-pointer ${
                          larvaeGram === String(g)
                            ? "bg-gradient-to-b from-[#2B7341] to-[#1B532C] text-white border-[#1E6B3A] shadow-[0_4px_12px_-2px_rgba(24,84,42,0.34)]"
                            : "bg-[#F6FAF7] text-[#2F473A] border-[#D8E6DD] hover:bg-[#EBF5EE] hover:border-[#A8D5B9]"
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
                  className="ios-press w-full min-h-[54px] rounded-[18px] bg-gradient-to-b from-[#2B7341] to-[#1B532C] hover:from-[#307E48] hover:to-[#1F5E32] text-white text-base font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_8px_20px_-4px_rgba(24,84,42,0.38),inset_0_1px_0_rgba(255,255,255,0.22)] disabled:opacity-50 cursor-pointer"
                >
                  <Play
                    className="w-4.5 h-4.5 fill-current"
                    aria-hidden="true"
                  />
                  <span>{isStartingCycle ? "Memulai..." : "Mulai Siklus"}</span>
                </button>
              </form>
            ) : (
              /* CASE B: ACTIVE -> PREDIKSI & BERI MAKAN (GRAM) */
              <div className="space-y-4">
                {/* 2 Clean iOS Semantic Stat Cards */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div
                    className={`rounded-[20px] border p-3.5 ${
                      activeBatch.prediction.feed_status === "needs_feed"
                        ? "bg-[#FFF5F2] border-[#F2B8A8]"
                        : activeBatch.prediction.feed_status === "soon"
                          ? "bg-[#FFF9EB] border-[#F2CF78]"
                          : activeBatch.prediction.feed_status ===
                              "harvest_ready"
                            ? "bg-[#F8F5FF] border-[#C8B4FA]"
                            : activeBatch.prediction.feed_status === "no_weight"
                              ? "bg-[#F0F9FF] border-[#BAE6FD]"
                              : "bg-[#ECF7F0] border-[#BFE2CB]"
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#567062]">
                      Makan Lagi
                    </p>
                    <p
                      className={`text-xl font-extrabold mt-0.5 leading-tight tracking-[-0.02em] ${
                        activeBatch.prediction.feed_status === "needs_feed"
                          ? "text-[#C0341E]"
                          : activeBatch.prediction.feed_status === "soon"
                            ? "text-[#B45309]"
                            : activeBatch.prediction.feed_status ===
                                "harvest_ready"
                              ? "text-[#5B21B6]"
                              : activeBatch.prediction.feed_status ===
                                  "no_weight"
                                ? "text-[#0369A1]"
                                : "text-[#145C32]"
                      }`}
                    >
                      {formatNextFeedShort(activeBatch.prediction)}
                    </p>
                  </div>

                  <div className="rounded-[20px] bg-[#F6FAF7] border border-[#DCE7DF] p-3.5">
                    <p className="text-xs font-semibold text-[#567062]">
                      {activeBatch.prediction.feed_status === "harvest_ready"
                        ? "Total Pakan"
                        : "Takaran"}
                    </p>
                    <p className="text-xl font-extrabold text-[#0F2418] tabular-nums mt-0.5 leading-tight tracking-[-0.02em]">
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
                    className="rounded-[20px] bg-[#FFF9EB] border border-[#F2CF78] p-3.5 space-y-2.5"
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
                        className="flex-1 min-h-[46px] px-3.5 rounded-[14px] bg-white border border-[#EBC66E] text-base font-bold text-[#0F2418] focus:outline-none focus:ring-2 focus:ring-[#1E6B3A]/30"
                      />
                      <button
                        type="submit"
                        disabled={isSavingWeight}
                        className="ios-press min-h-[46px] px-4 rounded-[14px] bg-gradient-to-b from-[#2B7341] to-[#1B532C] text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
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
                      className="w-full min-h-[56px] rounded-[18px] border border-[#CFE0D5] bg-[#F6FAF7] pl-4 pr-18 text-2xl font-extrabold text-[#0F2418] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1E6B3A]/30 focus:border-[#1E6B3A] focus:bg-white transition"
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
                          className={`ios-press min-h-[42px] px-1 rounded-[14px] text-sm font-bold border cursor-pointer ${
                            isSelected
                              ? "bg-gradient-to-b from-[#2B7341] to-[#1B532C] text-white border-[#1E6B3A] shadow-[0_4px_12px_-2px_rgba(24,84,42,0.34)]"
                              : isRecommended
                                ? "bg-[#E3F3E8] text-[#145C32] border-[#8ACBA1] hover:bg-[#D5ECDD]"
                                : "bg-[#F6FAF7] text-[#2F473A] border-[#D8E6DD] hover:bg-[#EBF5EE]"
                          }`}
                        >
                          {formatGram(g)}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="submit"
                    disabled={isSavingFeed}
                    className="ios-press w-full min-h-[54px] rounded-[18px] bg-gradient-to-b from-[#2B7341] to-[#1B532C] hover:from-[#307E48] hover:to-[#1F5E32] text-white text-base font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_8px_20px_-4px_rgba(24,84,42,0.38),inset_0_1px_0_rgba(255,255,255,0.22)] disabled:opacity-50 cursor-pointer"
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
                            className="rounded-[16px] bg-[#F6FAF7] border border-[#E2ECE6] px-3.5 py-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="text-xs sm:text-sm font-semibold text-[#567062] [word-spacing:0.2em] truncate">
                                {formatFullDateId(item.feed_date)}
                              </span>
                              <span className="text-sm sm:text-base font-extrabold text-[#0F2418] tabular-nums shrink-0">
                                {formatGram(item.amount_gram)}
                              </span>
                            </div>

                            {isConfirming ? (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteFeedId(null)}
                                  className="ios-press px-2.5 py-1 rounded-full bg-white border border-[#DCE7DF] text-xs font-bold text-[#465E50] cursor-pointer"
                                >
                                  Batal
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingFeedId === item.id}
                                  onClick={() =>
                                    void handleDeleteFeeding(item.id)
                                  }
                                  className="ios-press px-2.5 py-1 rounded-full bg-[#D92D20] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                >
                                  Hapus
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteFeedId(item.id)}
                                aria-label="Hapus pakan"
                                className="ios-press w-8 h-8 rounded-full text-[#7C9185] hover:text-[#D92D20] hover:bg-[#FEF2F0] inline-flex items-center justify-center cursor-pointer shrink-0"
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
                    className={`ios-press w-full min-h-[50px] rounded-[18px] text-base font-extrabold inline-flex items-center justify-center gap-2 border cursor-pointer ${
                      activeBatch.prediction.feed_status === "harvest_ready"
                        ? "bg-[#F8F5FF] border-[#C4B0FA] text-[#5B21B6] hover:bg-[#EDE6FE]"
                        : "bg-[#F5F9F6] border-[#D6E5DC] text-[#1E6B3A] hover:bg-[#E7F4EB]"
                    }`}
                  >
                    <span>Catat Panen</span>
                    <ArrowRight className="w-4.5 h-4.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>
          </div>,
          document.body,
        )}

      {/* ==================== MODAL: TAMBAH BOKS (PORTALED) ==================== */}
      {showAddBoxModal &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-[#0B1C12]/38 backdrop-blur-[6px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-backdrop-enter"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-box-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowAddBoxModal(false);
            }}
          >
            <div className="w-full sm:max-w-sm rounded-t-[32px] sm:rounded-[30px] bg-white/96 backdrop-blur-2xl border border-white/90 p-5 pt-3 sm:pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-4 shadow-[0_24px_60px_-14px_rgba(12,34,21,0.34),inset_0_1px_0_rgba(255,255,255,1)] animate-sheet-enter">
            <div
              className="w-10 h-1.5 rounded-full bg-[#CBD8D0] mx-auto mb-1 sm:hidden"
              aria-hidden="true"
            />

            <div className="flex items-center justify-between">
              <h3
                id="add-box-title"
                className="text-lg font-extrabold tracking-[-0.02em] text-[#0F2418]"
              >
                Tambah Boks
              </h3>
              <button
                type="button"
                onClick={() => setShowAddBoxModal(false)}
                aria-label="Tutup"
                className="ios-press w-9 h-9 rounded-full bg-[#EFF4F1] hover:bg-[#E2ECE6] text-[#435D4E] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {boxModalError && (
              <p className="rounded-[16px] bg-[#FEF2F0] border border-[#F5BDB6] px-4 py-3 text-sm font-bold text-[#B42318]">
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
                  className="w-full min-h-[52px] px-4 rounded-[18px] bg-[#F6FAF7] border border-[#CFE0D5] text-base font-bold text-[#0F2418] focus:outline-none focus:ring-2 focus:ring-[#1E6B3A]/30 focus:border-[#1E6B3A] focus:bg-white transition"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddBoxModal(false)}
                  className="ios-press min-h-[48px] rounded-[18px] bg-[#EFF4F1] hover:bg-[#E2ECE6] text-base font-bold text-[#435D4E] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingBox}
                  className="ios-press min-h-[48px] rounded-[18px] bg-gradient-to-b from-[#2B7341] to-[#1B532C] hover:from-[#307E48] hover:to-[#1F5E32] text-white text-base font-extrabold shadow-[0_6px_16px_-3px_rgba(24,84,42,0.38)] disabled:opacity-50 cursor-pointer"
                >
                  {isSavingBox ? "..." : "Simpan"}
                </button>
              </div>
            </form>
          </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
