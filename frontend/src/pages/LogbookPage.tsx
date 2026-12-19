import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Fish,
  Flame,
  Plus,
  Recycle,
  Sprout,
  Trash2,
  X,
} from "lucide-react";

import {
  ApiError,
  createHarvest,
  createPondTrial,
  createWasteLog,
  deleteHarvest,
  deletePondTrial,
  deleteWasteLog,
  getBatches,
  getHarvests,
  getPondTrials,
  getWasteLogs,
} from "../lib/api";
import {
  addDaysIso,
  formatDateId,
  formatDecimal,
  formatRupiah,
  getTodayWibIso,
} from "../lib/format";
import type {
  BatchResponse,
  HarvestListResponse,
  PondTrialListResponse,
  PondType,
  WasteListResponse,
  WasteSource,
} from "../types/api";

export type LogbookSubTab = "waste" | "harvest" | "pond";

interface LogbookPageProps {
  refreshSignal: number;
  onRefreshingChange: (refreshing: boolean) => void;
}

const STORAGE_LAST_PIC = "mago_last_waste_pic";
const STORAGE_LAST_PARTNER = "mago_last_pond_partner";
const QUICK_WEIGHTS_KG = [2, 5, 10, 15];

const WASTE_SOURCE_OPTIONS: {
  value: WasteSource;
  label: string;
  shortDesc: string;
  badgeClass: string;
  activeBtnClass: string;
}[] = [
  {
    value: "RUNA",
    label: "RUNA",
    shortDesc: "Rumah",
    badgeClass: "bg-[#E2F5E8] text-[#186A3B]",
    activeBtnClass: "bg-[#1F8449] text-white border-[#1F8449] shadow-xs",
  },
  {
    value: "MBG",
    label: "MBG",
    shortDesc: "Sekolah",
    badgeClass: "bg-[#DFF1FE] text-[#075985]",
    activeBtnClass: "bg-[#0284C7] text-white border-[#0284C7] shadow-xs",
  },
  {
    value: "LAINNYA",
    label: "Lainnya",
    shortDesc: "Pasar",
    badgeClass: "bg-[#FEF3C7] text-[#92400E]",
    activeBtnClass: "bg-[#D97706] text-white border-[#D97706] shadow-xs",
  },
];

function getWasteBadge(source: WasteSource) {
  const found = WASTE_SOURCE_OPTIONS.find((item) => item.value === source);
  return (
    found ?? {
      value: source,
      label: source,
      shortDesc: "",
      badgeClass: "bg-[#EEF2F0] text-[#475569]",
      activeBtnClass: "bg-[#1F8449] text-white border-[#1F8449]",
    }
  );
}

function readStoredText(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function writeStoredText(key: string, value: string): void {
  try {
    if (value.trim()) {
      window.localStorage.setItem(key, value.trim());
    }
  } catch {
    // Ignore storage errors on restricted browsers
  }
}

export function LogbookPage({
  refreshSignal,
  onRefreshingChange,
}: LogbookPageProps) {
  const [subTab, setSubTab] = useState<LogbookSubTab>("waste");

  // Shared feedback states
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Data states
  const [wasteFilter, setWasteFilter] = useState<WasteSource | "">("");
  const [wasteData, setWasteData] = useState<WasteListResponse | null>(null);
  const [harvestData, setHarvestData] = useState<HarvestListResponse | null>(
    null,
  );
  const [activeBatches, setActiveBatches] = useState<BatchResponse[]>([]);
  const [harvestedBatches, setHarvestedBatches] = useState<BatchResponse[]>([]);
  const [pondData, setPondData] = useState<PondTrialListResponse | null>(null);

  // Waste form states (minimal by default)
  const [wasteSource, setWasteSource] = useState<WasteSource>("RUNA");
  const [wasteWeight, setWasteWeight] = useState("");
  const [wastePic, setWastePic] = useState(() =>
    readStoredText(STORAGE_LAST_PIC),
  );
  const [wasteDate, setWasteDate] = useState(getTodayWibIso);
  const [wasteNotes, setWasteNotes] = useState("");
  const [showWasteExtras, setShowWasteExtras] = useState(false);
  const [wasteSubmitting, setWasteSubmitting] = useState(false);

  // Harvest form states (progressive disclosure for roaster & kasgot)
  const [harvestBatchId, setHarvestBatchId] = useState<string>("");
  const [markBatchHarvested, setMarkBatchHarvested] = useState(true);
  const [harvestDate, setHarvestDate] = useState(getTodayWibIso);
  const [freshKg, setFreshKg] = useState("");
  const [showRoasterFields, setShowRoasterFields] = useState(false);
  const [roastedInputKg, setRoastedInputKg] = useState("");
  const [dryKg, setDryKg] = useState("");
  const [showHarvestExtras, setShowHarvestExtras] = useState(false);
  const [kasgotKg, setKasgotKg] = useState("");
  const [harvestNotes, setHarvestNotes] = useState("");
  const [harvestSubmitting, setHarvestSubmitting] = useState(false);

  // Pond trial form states (minimal by default)
  const [pondType, setPondType] = useState<PondType>("uji");
  const [partnerName, setPartnerName] = useState(() =>
    readStoredText(STORAGE_LAST_PARTNER),
  );
  const [sampleFishCount, setSampleFishCount] = useState("");
  const [avgWeightGram, setAvgWeightGram] = useState("");
  const [showPondExtras, setShowPondExtras] = useState(false);
  const [trialDate, setTrialDate] = useState(getTodayWibIso);
  const [pelletSavedRp, setPelletSavedRp] = useState("");
  const [mortalityCount, setMortalityCount] = useState("0");
  const [trialNotes, setTrialNotes] = useState("");
  const [trialSubmitting, setTrialSubmitting] = useState(false);

  // Delete confirmation state
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  const showToast = useCallback((type: "success" | "error", text: string) => {
    setFeedback({ type, text });
  }, []);

  useEffect(() => {
    if (!feedback || feedback.type !== "success") return;
    const timer = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const loadAllData = useCallback(
    async (sourceFilter: WasteSource | "" = wasteFilter) => {
      onRefreshingChange(true);
      setErrorMessage(null);
      try {
        const [wasteRes, harvestRes, activeRes, harvestedRes, pondRes] =
          await Promise.all([
            getWasteLogs({ source: sourceFilter, limit: 50 }),
            getHarvests(),
            getBatches("active"),
            getBatches("harvested"),
            getPondTrials(),
          ]);
        setWasteData(wasteRes);
        setHarvestData(harvestRes);
        setActiveBatches(activeRes);
        setHarvestedBatches(harvestedRes.slice(0, 15));
        setPondData(pondRes);
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.message
            : "Gagal memuat catatan produksi.";
        setErrorMessage(msg);
      } finally {
        setLoading(false);
        onRefreshingChange(false);
      }
    },
    [onRefreshingChange, wasteFilter],
  );

  useEffect(() => {
    void loadAllData(wasteFilter);
  }, [loadAllData, refreshSignal, wasteFilter]);

  useEffect(() => {
    if (harvestBatchId) {
      const stillExists =
        activeBatches.some((b) => String(b.id) === harvestBatchId) ||
        harvestedBatches.some((b) => String(b.id) === harvestBatchId);
      if (stillExists) return;
    }
    if (activeBatches.length > 0) {
      setHarvestBatchId(String(activeBatches[0].id));
      setMarkBatchHarvested(true);
    } else if (harvestedBatches.length > 0) {
      setHarvestBatchId(String(harvestedBatches[0].id));
      setMarkBatchHarvested(false);
    } else {
      setHarvestBatchId("");
    }
  }, [activeBatches, harvestedBatches, harvestBatchId]);

  const selectedBatch = useMemo(() => {
    if (!harvestBatchId) return null;
    return (
      activeBatches.find((b) => String(b.id) === harvestBatchId) ??
      harvestedBatches.find((b) => String(b.id) === harvestBatchId) ??
      null
    );
  }, [activeBatches, harvestedBatches, harvestBatchId]);

  const harvestPreview = useMemo(() => {
    const parsedRoasted = showRoasterFields
      ? parseFloat(roastedInputKg) || 0
      : 0;
    const parsedDry = showRoasterFields ? parseFloat(dryKg) || 0 : 0;
    const parsedKasgot = showHarvestExtras ? parseFloat(kasgotKg) || 0 : 0;

    let shrinkagePct: number | null = null;
    if (parsedRoasted > 0 && parsedDry >= 0 && parsedDry <= parsedRoasted) {
      shrinkagePct =
        Math.round(((parsedRoasted - parsedDry) / parsedRoasted) * 1000) / 10;
    }

    const kasgotReadyDate =
      parsedKasgot > 0 && harvestDate ? addDaysIso(harvestDate, 10) : null;

    return { shrinkagePct, kasgotReadyDate };
  }, [
    showRoasterFields,
    roastedInputKg,
    dryKg,
    showHarvestExtras,
    kasgotKg,
    harvestDate,
  ]);

  // Handlers: Waste
  async function handleWasteSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const weight = parseFloat(wasteWeight);
    if (!Number.isFinite(weight) || weight <= 0) {
      showToast("error", "Isi berat sampah lebih dari 0 kg.");
      return;
    }
    if (!wastePic.trim()) {
      showToast("error", "Isi nama petugas dulu ya.");
      return;
    }

    setWasteSubmitting(true);
    try {
      await createWasteLog({
        log_date: wasteDate || getTodayWibIso(),
        source: wasteSource,
        weight_kg: weight,
        pic_name: wastePic.trim(),
        notes: wasteNotes.trim() || null,
      });
      writeStoredText(STORAGE_LAST_PIC, wastePic);
      setWasteWeight("");
      setWasteNotes("");
      setShowWasteExtras(false);
      showToast(
        "success",
        `Tercatat! Sampah ${wasteSource} ${formatDecimal(weight)} kg tersimpan.`,
      );
      await loadAllData(wasteFilter);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiError ? err.message : "Gagal menyimpan catatan.",
      );
    } finally {
      setWasteSubmitting(false);
    }
  }

  async function handleDeleteWaste(id: number) {
    const key = `waste-${id}`;
    setDeletingKey(key);
    setFeedback(null);
    try {
      await deleteWasteLog(id);
      setConfirmDeleteKey(null);
      showToast("success", "Catatan sampah dihapus.");
      await loadAllData(wasteFilter);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiError ? err.message : "Gagal menghapus catatan.",
      );
    } finally {
      setDeletingKey(null);
    }
  }

  // Handlers: Harvest
  async function handleHarvestSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const batchIdNum = Number(harvestBatchId);
    if (!batchIdNum) {
      showToast("error", "Mulai siklus boks dulu di menu Boks.");
      return;
    }

    const fresh = freshKg.trim() === "" ? 0 : parseFloat(freshKg);
    const roasted =
      showRoasterFields && roastedInputKg.trim() !== ""
        ? parseFloat(roastedInputKg)
        : 0;
    const dry =
      showRoasterFields && dryKg.trim() !== "" ? parseFloat(dryKg) : 0;
    const kasgot =
      showHarvestExtras && kasgotKg.trim() !== "" ? parseFloat(kasgotKg) : 0;

    if (
      !Number.isFinite(fresh) ||
      fresh < 0 ||
      !Number.isFinite(roasted) ||
      roasted < 0 ||
      !Number.isFinite(dry) ||
      dry < 0 ||
      !Number.isFinite(kasgot) ||
      kasgot < 0
    ) {
      showToast("error", "Angka berat harus 0 atau lebih.");
      return;
    }

    if (fresh > 0 && roasted > fresh) {
      showToast("error", "Berat sangrai tidak boleh melebihi maggot segar.");
      return;
    }

    if (dry > roasted) {
      showToast("error", "Hasil kering tidak boleh melebihi berat sangrai.");
      return;
    }

    setHarvestSubmitting(true);
    try {
      await createHarvest({
        batch_id: batchIdNum,
        harvest_date: harvestDate || getTodayWibIso(),
        fresh_maggot_kg: fresh,
        roasted_input_kg: roasted,
        dry_maggot_kg: dry,
        kasgot_kg: kasgot,
        notes: harvestNotes.trim() || null,
        mark_batch_harvested:
          selectedBatch?.status === "active" ? markBatchHarvested : false,
      });
      setFreshKg("");
      setRoastedInputKg("");
      setDryKg("");
      setKasgotKg("");
      setHarvestNotes("");
      setShowRoasterFields(false);
      setShowHarvestExtras(false);
      showToast("success", "Catatan panen berhasil disimpan!");
      await loadAllData(wasteFilter);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiError ? err.message : "Gagal menyimpan panen.",
      );
    } finally {
      setHarvestSubmitting(false);
    }
  }

  async function handleDeleteHarvest(id: number) {
    const key = `harvest-${id}`;
    setDeletingKey(key);
    setFeedback(null);
    try {
      await deleteHarvest(id);
      setConfirmDeleteKey(null);
      showToast("success", "Catatan panen dihapus.");
      await loadAllData(wasteFilter);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiError ? err.message : "Gagal menghapus panen.",
      );
    } finally {
      setDeletingKey(null);
    }
  }

  // Handlers: Pond Trials
  async function handlePondSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const fishCount = parseInt(sampleFishCount, 10);
    const weightGram = parseFloat(avgWeightGram);
    const savedRp =
      showPondExtras && pelletSavedRp.trim() !== ""
        ? parseInt(pelletSavedRp, 10)
        : 0;
    const mortality =
      showPondExtras && mortalityCount.trim() !== ""
        ? parseInt(mortalityCount, 10)
        : 0;

    if (!partnerName.trim()) {
      showToast("error", "Isi nama pemilik kolam dulu ya.");
      return;
    }
    if (!Number.isFinite(fishCount) || fishCount <= 0) {
      showToast("error", "Jumlah ikan dicek harus lebih dari 0.");
      return;
    }
    if (!Number.isFinite(weightGram) || weightGram <= 0) {
      showToast("error", "Berat ikan per ekor harus lebih dari 0 gram.");
      return;
    }
    if (!Number.isFinite(savedRp) || savedRp < 0) {
      showToast("error", "Hemat pelet tidak boleh minus.");
      return;
    }
    if (!Number.isFinite(mortality) || mortality < 0) {
      showToast("error", "Jumlah ikan mati tidak boleh minus.");
      return;
    }

    setTrialSubmitting(true);
    try {
      await createPondTrial({
        trial_date: trialDate || getTodayWibIso(),
        partner_name: partnerName.trim(),
        pond_type: pondType,
        sample_fish_count: fishCount,
        avg_weight_gram: weightGram,
        pellet_saved_rp: savedRp,
        mortality_count: mortality,
        notes: trialNotes.trim() || null,
      });
      writeStoredText(STORAGE_LAST_PARTNER, partnerName);
      setSampleFishCount("");
      setAvgWeightGram("");
      setPelletSavedRp("");
      setMortalityCount("0");
      setTrialNotes("");
      setShowPondExtras(false);
      showToast("success", "Catatan cek ikan tersimpan!");
      await loadAllData(wasteFilter);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiError ? err.message : "Gagal menyimpan cek kolam.",
      );
    } finally {
      setTrialSubmitting(false);
    }
  }

  async function handleDeletePond(id: number) {
    const key = `pond-${id}`;
    setDeletingKey(key);
    setFeedback(null);
    try {
      await deletePondTrial(id);
      setConfirmDeleteKey(null);
      showToast("success", "Catatan cek kolam dihapus.");
      await loadAllData(wasteFilter);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiError ? err.message : "Gagal menghapus catatan.",
      );
    } finally {
      setDeletingKey(null);
    }
  }

  return (
    <div className="space-y-4 pb-4">
      {/* Colorful 3-Tab Switcher (Short 1-Word Labels — Zero Wrap) */}
      <div
        role="tablist"
        aria-label="Pilih jenis catatan"
        className="rounded-2xl bg-[#E7F4EB] p-1.5 grid grid-cols-3 gap-1.5 border border-[#C6E4D0]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "waste"}
          onClick={() => {
            setSubTab("waste");
            setFeedback(null);
          }}
          className={`min-h-[46px] px-2 rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
            subTab === "waste"
              ? "bg-[#1F8449] text-white shadow-xs"
              : "text-[#1E6B3D] hover:bg-white/70"
          }`}
        >
          <Recycle className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
          <span>Sampah</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === "harvest"}
          onClick={() => {
            setSubTab("harvest");
            setFeedback(null);
          }}
          className={`min-h-[46px] px-2 rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
            subTab === "harvest"
              ? "bg-[#D97706] text-white shadow-xs"
              : "text-[#1E6B3D] hover:bg-white/70"
          }`}
        >
          <Flame className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
          <span>Panen</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === "pond"}
          onClick={() => {
            setSubTab("pond");
            setFeedback(null);
          }}
          className={`min-h-[46px] px-2 rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
            subTab === "pond"
              ? "bg-[#0284C7] text-white shadow-xs"
              : "text-[#1E6B3D] hover:bg-white/70"
          }`}
        >
          <Fish className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
          <span>Kolam</span>
        </button>
      </div>

      {/* Error / Feedback Toast */}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-3xl bg-[#FEE7E5] border border-[#F7B2AC] p-4 flex items-center gap-3 text-sm font-bold text-[#8F1D1D]"
        >
          <AlertTriangle className="w-5 h-5 shrink-0 text-[#DC2626]" />
          <span>{errorMessage}</span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3.5 flex items-center justify-between gap-2 text-sm font-bold border shadow-xs ${
            feedback.type === "success"
              ? "bg-[#1F8449] border-[#196E3C] text-white"
              : "bg-[#FEE7E5] border-[#F7B2AC] text-[#B91C1C]"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup"
            className="p-1 rounded-lg hover:bg-black/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ==================== TAB 1: SAMPAH MASUK ==================== */}
      {subTab === "waste" && (
        <div className="space-y-4">
          {/* Hero Summary Card */}
          <section className="rounded-3xl bg-gradient-to-br from-[#E5F5E9] via-[#ECF8EE] to-[#DCF0E2] border border-[#C2E4CD] p-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#FFFFFF] p-3.5 shadow-2xs">
                <p className="text-[13px] font-bold text-[#4B6656]">
                  Total Sampah
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-[#15693A] tabular-nums mt-0.5">
                  {formatDecimal(wasteData?.summary.total_kg ?? 0)}{" "}
                  <span className="text-base font-bold">kg</span>
                </p>
              </div>
              <div className="rounded-2xl bg-[#FFFFFF] p-3.5 shadow-2xs">
                <p className="text-[13px] font-bold text-[#4B6656]">
                  Bulan Ini
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-[#123321] tabular-nums mt-0.5">
                  {formatDecimal(wasteData?.summary.monthly_kg ?? 0)}{" "}
                  <span className="text-base font-bold text-[#4B6656]">kg</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {WASTE_SOURCE_OPTIONS.map((opt) => (
                <span
                  key={opt.value}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[13px] font-bold ${opt.badgeClass}`}
                >
                  <span>{opt.label}</span>
                  <span>
                    {formatDecimal(
                      wasteData?.summary.by_source[opt.value] ?? 0,
                    )}{" "}
                    kg
                  </span>
                </span>
              ))}
            </div>
          </section>

          {/* Simple 3-Step Waste Form */}
          <section className="rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-4 sm:p-5 shadow-[0_2px_10px_rgba(20,41,30,0.03)]">
            <h2 className="text-lg font-extrabold text-[#14291E] mb-3.5 flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#E2F5E8] text-[#1F8449] flex items-center justify-center">
                <Plus className="w-5 h-5" />
              </span>
              <span>Catat Sampah Hari Ini</span>
            </h2>

            <form onSubmit={handleWasteSubmit} className="space-y-4">
              {/* Step 1: Source */}
              <div className="space-y-1.5">
                <span className="block text-sm font-extrabold text-[#24402F]">
                  1. Dari mana sampahnya?
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {WASTE_SOURCE_OPTIONS.map((opt) => {
                    const active = wasteSource === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setWasteSource(opt.value)}
                        className={`min-h-[58px] px-2 py-2 rounded-2xl border text-center transition cursor-pointer ${
                          active
                            ? opt.activeBtnClass
                            : "bg-[#F6FAF4] text-[#1E3B2B] border-[#DCEAE0] hover:bg-[#EAF6EE]"
                        }`}
                      >
                        <div className="text-sm font-extrabold leading-tight">
                          {opt.label}
                        </div>
                        <div
                          className={`text-[13px] font-semibold mt-0.5 ${
                            active ? "text-white/90" : "text-[#587263]"
                          }`}
                        >
                          {opt.shortDesc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Weight + Quick Chips */}
              <div className="space-y-2">
                <label
                  htmlFor="waste-weight"
                  className="block text-sm font-extrabold text-[#24402F]"
                >
                  2. Berat berapa kg?
                </label>
                <div className="relative">
                  <input
                    id="waste-weight"
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="0.1"
                    placeholder="0"
                    value={wasteWeight}
                    onChange={(e) => setWasteWeight(e.target.value)}
                    required
                    className="w-full min-h-[54px] rounded-2xl border border-[#C6DFD1] bg-[#F6FAF4] pl-4 pr-14 text-2xl font-extrabold text-[#123321] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-base font-extrabold text-[#4B6656]">
                    kg
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {QUICK_WEIGHTS_KG.map((kg) => (
                    <button
                      key={kg}
                      type="button"
                      onClick={() => setWasteWeight(String(kg))}
                      className={`min-h-[38px] rounded-xl text-sm font-extrabold border transition cursor-pointer ${
                        wasteWeight === String(kg)
                          ? "bg-[#E2F5E8] text-[#15693A] border-[#76C693]"
                          : "bg-[#F8FBF8] text-[#3B5948] border-[#DCEAE0] hover:bg-[#EDF7F0]"
                      }`}
                    >
                      {kg} kg
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 3: Petugas */}
              <div className="space-y-1.5">
                <label
                  htmlFor="waste-pic"
                  className="block text-sm font-extrabold text-[#24402F]"
                >
                  3. Nama petugas
                </label>
                <input
                  id="waste-pic"
                  type="text"
                  placeholder="Contoh: Bu Siti"
                  value={wastePic}
                  onChange={(e) => setWastePic(e.target.value)}
                  required
                  className="w-full min-h-[50px] rounded-2xl border border-[#C6DFD1] bg-[#F6FAF4] px-4 text-base font-bold text-[#123321] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                />
              </div>

              {/* Optional Toggle: Date & Notes */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowWasteExtras((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1E7E45] hover:underline cursor-pointer"
                >
                  {showWasteExtras ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                  <span>
                    {showWasteExtras
                      ? "Sembunyikan tanggal & catatan"
                      : "Ubah tanggal atau tambah catatan (opsional)"}
                  </span>
                </button>

                {showWasteExtras && (
                  <div className="mt-3 space-y-3 rounded-2xl bg-[#F6FAF4] border border-[#DCEAE0] p-3.5">
                    <div className="space-y-1">
                      <label
                        htmlFor="waste-date"
                        className="block text-sm font-bold text-[#24402F]"
                      >
                        Tanggal
                      </label>
                      <input
                        id="waste-date"
                        type="date"
                        value={wasteDate}
                        onChange={(e) => setWasteDate(e.target.value)}
                        required
                        className="w-full min-h-[46px] rounded-xl border border-[#C6DFD1] bg-[#FFFFFF] px-3.5 text-base font-semibold text-[#123321]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="waste-notes"
                        className="block text-sm font-bold text-[#24402F]"
                      >
                        Catatan
                      </label>
                      <input
                        id="waste-notes"
                        type="text"
                        placeholder="Contoh: Sisa sayur sudah ditiriskan"
                        value={wasteNotes}
                        onChange={(e) => setWasteNotes(e.target.value)}
                        className="w-full min-h-[46px] rounded-xl border border-[#C6DFD1] bg-[#FFFFFF] px-3.5 text-base text-[#123321]"
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={wasteSubmitting}
                className="w-full min-h-[54px] rounded-2xl bg-[#1F8449] hover:bg-[#196E3C] active:scale-[0.99] disabled:opacity-60 text-white font-extrabold text-base shadow-xs transition cursor-pointer"
              >
                {wasteSubmitting ? "Menyimpan..." : "Simpan Catatan Sampah"}
              </button>
            </form>
          </section>

          {/* Filter + Waste History */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-base font-extrabold text-[#14291E]">
                Riwayat Sampah
              </h3>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setWasteFilter("")}
                  className={`min-h-[36px] px-3 rounded-full text-[13px] font-bold border cursor-pointer ${
                    wasteFilter === ""
                      ? "bg-[#1F8449] text-white border-[#1F8449]"
                      : "bg-white text-[#4B6656] border-[#DCEAE0]"
                  }`}
                >
                  Semua
                </button>
                {WASTE_SOURCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setWasteFilter(opt.value)}
                    className={`min-h-[36px] px-3 rounded-full text-[13px] font-bold border cursor-pointer ${
                      wasteFilter === opt.value
                        ? "bg-[#1F8449] text-white border-[#1F8449]"
                        : "bg-white text-[#4B6656] border-[#DCEAE0]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {loading && !wasteData ? (
              <div className="rounded-3xl bg-white border border-[#DCEAE0] p-6 text-center text-sm font-semibold text-[#4B6656]">
                Memuat riwayat...
              </div>
            ) : !wasteData || wasteData.items.length === 0 ? (
              <div className="rounded-3xl bg-white border border-dashed border-[#C6DFD1] p-6 text-center text-sm font-semibold text-[#4B6656]">
                Belum ada catatan sampah masuk.
              </div>
            ) : (
              <div className="space-y-2.5">
                {wasteData.items.map((item) => {
                  const badge = getWasteBadge(item.source);
                  const delKey = `waste-${item.id}`;
                  const isConfirming = confirmDeleteKey === delKey;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-[#FFFFFF] border border-[#DCEAE0] p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[13px] font-bold ${badge.badgeClass}`}
                          >
                            {badge.label}
                          </span>
                          <span className="text-lg font-extrabold text-[#123321]">
                            {formatDecimal(item.weight_kg)} kg
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-[#4B6656]">
                          {formatDateId(item.log_date)} • {item.pic_name}
                        </p>
                        {item.notes && (
                          <p className="text-sm text-[#587263] break-words">
                            {item.notes}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 flex items-center gap-1.5">
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={deletingKey === delKey}
                              onClick={() => void handleDeleteWaste(item.id)}
                              className="min-h-[38px] px-3 rounded-xl bg-[#DC2626] text-white text-[13px] font-bold cursor-pointer"
                            >
                              {deletingKey === delKey ? "..." : "Hapus"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="min-h-[38px] px-3 rounded-xl bg-[#F1F5F3] text-[#4B6656] text-[13px] font-bold cursor-pointer"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(delKey)}
                            aria-label="Hapus catatan sampah"
                            className="w-10 h-10 rounded-xl text-[#6A8274] hover:text-[#DC2626] hover:bg-[#FEE7E5] inline-flex items-center justify-center transition cursor-pointer"
                          >
                            <Trash2 className="w-4.5 h-4.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 2: PANEN & ROASTER ==================== */}
      {subTab === "harvest" && (
        <div className="space-y-4">
          {/* Hero Summary Card (Warm Amber) */}
          <section className="rounded-3xl bg-gradient-to-br from-[#FEF4D6] via-[#FEF7E2] to-[#FDEBB8] border border-[#F5CF6E] p-4 space-y-2.5">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl bg-[#FFFFFF] p-3 text-center shadow-2xs">
                <p className="text-[13px] font-bold text-[#4B6656]">Segar</p>
                <p className="text-xl font-extrabold text-[#18723E] tabular-nums mt-0.5">
                  {formatDecimal(harvestData?.summary.total_fresh_kg ?? 0)}
                  <span className="text-[13px] font-bold"> kg</span>
                </p>
              </div>
              <div className="rounded-2xl bg-[#FFFFFF] p-3 text-center shadow-2xs">
                <p className="text-[13px] font-bold text-[#4B6656]">Kering</p>
                <p className="text-xl font-extrabold text-[#C26208] tabular-nums mt-0.5">
                  {formatDecimal(harvestData?.summary.total_dry_kg ?? 0)}
                  <span className="text-[13px] font-bold"> kg</span>
                </p>
              </div>
              <div className="rounded-2xl bg-[#FFFFFF] p-3 text-center shadow-2xs">
                <p className="text-[13px] font-bold text-[#4B6656]">Kasgot</p>
                <p className="text-xl font-extrabold text-[#0F766E] tabular-nums mt-0.5">
                  {formatDecimal(harvestData?.summary.total_kasgot_kg ?? 0)}
                  <span className="text-[13px] font-bold"> kg</span>
                </p>
              </div>
            </div>

            {harvestData?.summary.avg_shrinkage_pct !== null &&
              harvestData?.summary.avg_shrinkage_pct !== undefined && (
                <div className="text-center">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 text-[13px] font-bold text-[#8A4B08]">
                    <Flame className="w-4 h-4 text-[#D97706]" />
                    <span>
                      Rata-rata susut sangrai:{" "}
                      {formatDecimal(harvestData.summary.avg_shrinkage_pct)}%
                    </span>
                  </span>
                </div>
              )}
          </section>

          {/* Simple Harvest Form (2 Core Fields + 2 Optional Toggles) */}
          <section className="rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-4 sm:p-5 shadow-[0_2px_10px_rgba(20,41,30,0.03)]">
            <h2 className="text-lg font-extrabold text-[#14291E] mb-3.5 flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center">
                <Flame className="w-5 h-5" />
              </span>
              <span>Catat Hasil Panen</span>
            </h2>

            <form onSubmit={handleHarvestSubmit} className="space-y-4">
              {/* Step 1: Select Box */}
              <div className="space-y-1.5">
                <label
                  htmlFor="harvest-batch"
                  className="block text-sm font-extrabold text-[#24402F]"
                >
                  1. Panen dari boks mana?
                </label>
                {activeBatches.length === 0 && harvestedBatches.length === 0 ? (
                  <div className="rounded-2xl bg-[#FEF4D6] border border-[#F5CF6E] p-3.5 text-sm font-bold text-[#7A4307]">
                    Belum ada siklus boks. Mulai siklus dulu di menu{" "}
                    <strong>Boks</strong> ya.
                  </div>
                ) : (
                  <select
                    id="harvest-batch"
                    value={harvestBatchId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setHarvestBatchId(val);
                      const isActive = activeBatches.some(
                        (b) => String(b.id) === val,
                      );
                      setMarkBatchHarvested(isActive);
                    }}
                    required
                    className="w-full min-h-[52px] rounded-2xl border border-[#C6DFD1] bg-[#F6FAF4] px-4 text-base font-bold text-[#123321] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                  >
                    {activeBatches.length > 0 && (
                      <optgroup label="Boks Sedang Berjalan">
                        {activeBatches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.box.name} — Hari ke-{b.age_days}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {harvestedBatches.length > 0 && (
                      <optgroup label="Boks Sudah Panen">
                        {harvestedBatches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.box.name} — Panen{" "}
                            {b.harvest_date ? formatDateId(b.harvest_date) : ""}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                )}

                {selectedBatch?.status === "active" && (
                  <label className="mt-2 flex items-center gap-2.5 text-sm font-bold text-[#24402F] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={markBatchHarvested}
                      onChange={(e) => setMarkBatchHarvested(e.target.checked)}
                      className="w-5 h-5 rounded accent-[#1F8449]"
                    />
                    <span>Langsung kosongkan boks setelah panen</span>
                  </label>
                )}
              </div>

              {/* Step 2: Fresh Maggot */}
              <div className="space-y-1.5">
                <label
                  htmlFor="harvest-fresh"
                  className="block text-sm font-extrabold text-[#24402F]"
                >
                  2. Berat maggot segar (kg)
                </label>
                <div className="relative">
                  <input
                    id="harvest-fresh"
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="0"
                    placeholder="0"
                    value={freshKg}
                    onChange={(e) => setFreshKg(e.target.value)}
                    required
                    className="w-full min-h-[54px] rounded-2xl border border-[#C6DFD1] bg-[#F6FAF4] pl-4 pr-14 text-2xl font-extrabold text-[#123321] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-base font-extrabold text-[#4B6656]">
                    kg
                  </span>
                </div>
              </div>

              {/* Optional Toggle 1: Roaster */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowRoasterFields((prev) => !prev)}
                  className={`w-full min-h-[48px] px-4 rounded-2xl border text-sm font-extrabold flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                    showRoasterFields
                      ? "bg-[#FEF4D6] border-[#F5CF6E] text-[#854D0E]"
                      : "bg-[#F8FBF8] border-[#DCEAE0] text-[#2F4D3C]"
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Flame className="w-4.5 h-4.5 text-[#D97706] shrink-0" />
                    <span>Ada sangrai roaster? (opsional)</span>
                  </span>
                  {showRoasterFields ? (
                    <ChevronUp className="w-5 h-5 shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 shrink-0" />
                  )}
                </button>

                {showRoasterFields && (
                  <div className="rounded-2xl bg-[#FFFDF5] border border-[#F6D67B] p-3.5 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="harvest-roasted"
                          className="block text-sm font-bold text-[#6E3C06]"
                        >
                          Masuk roaster (kg)
                        </label>
                        <input
                          id="harvest-roasted"
                          type="number"
                          inputMode="decimal"
                          step="0.1"
                          min="0"
                          placeholder="0"
                          value={roastedInputKg}
                          onChange={(e) => setRoastedInputKg(e.target.value)}
                          className="w-full min-h-[48px] rounded-xl border border-[#F2C96B] bg-[#FFFFFF] px-3.5 text-lg font-extrabold text-[#123321]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="harvest-dry"
                          className="block text-sm font-bold text-[#6E3C06]"
                        >
                          Hasil kering (kg)
                        </label>
                        <input
                          id="harvest-dry"
                          type="number"
                          inputMode="decimal"
                          step="0.1"
                          min="0"
                          placeholder="0"
                          value={dryKg}
                          onChange={(e) => setDryKg(e.target.value)}
                          className="w-full min-h-[48px] rounded-xl border border-[#F2C96B] bg-[#FFFFFF] px-3.5 text-lg font-extrabold text-[#123321]"
                        />
                      </div>
                    </div>

                    {harvestPreview.shrinkagePct !== null && (
                      <p className="text-sm font-bold text-[#8A4B08]">
                        Susut sangrai:{" "}
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FEF3C7]">
                          {formatDecimal(harvestPreview.shrinkagePct)}%
                        </span>
                      </p>
                    )}
                  </div>
                )}

                {/* Optional Toggle 2: Kasgot, Date, Notes */}
                <button
                  type="button"
                  onClick={() => setShowHarvestExtras((prev) => !prev)}
                  className={`w-full min-h-[48px] px-4 rounded-2xl border text-sm font-extrabold flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                    showHarvestExtras
                      ? "bg-[#E7F6EC] border-[#B6E3C6] text-[#165C33]"
                      : "bg-[#F8FBF8] border-[#DCEAE0] text-[#2F4D3C]"
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Sprout className="w-4.5 h-4.5 text-[#1F8449] shrink-0" />
                    <span>Ada Kasgot / tanggal? (opsional)</span>
                  </span>
                  {showHarvestExtras ? (
                    <ChevronUp className="w-5 h-5 shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 shrink-0" />
                  )}
                </button>

                {showHarvestExtras && (
                  <div className="rounded-2xl bg-[#F6FAF4] border border-[#DCEAE0] p-3.5 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="harvest-kasgot"
                          className="block text-sm font-bold text-[#24402F]"
                        >
                          Kasgot (kg)
                        </label>
                        <input
                          id="harvest-kasgot"
                          type="number"
                          inputMode="decimal"
                          step="0.1"
                          min="0"
                          placeholder="0"
                          value={kasgotKg}
                          onChange={(e) => setKasgotKg(e.target.value)}
                          className="w-full min-h-[46px] rounded-xl border border-[#C6DFD1] bg-[#FFFFFF] px-3.5 text-base font-bold text-[#123321]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="harvest-date"
                          className="block text-sm font-bold text-[#24402F]"
                        >
                          Tanggal
                        </label>
                        <input
                          id="harvest-date"
                          type="date"
                          value={harvestDate}
                          onChange={(e) => setHarvestDate(e.target.value)}
                          required
                          className="w-full min-h-[46px] rounded-xl border border-[#C6DFD1] bg-[#FFFFFF] px-3 text-sm font-bold text-[#123321]"
                        />
                      </div>
                    </div>

                    {harvestPreview.kasgotReadyDate && (
                      <p className="text-sm font-bold text-[#166534]">
                        Kasgot siap dipakai:{" "}
                        {formatDateId(harvestPreview.kasgotReadyDate)}
                      </p>
                    )}

                    <div className="space-y-1">
                      <label
                        htmlFor="harvest-notes"
                        className="block text-sm font-bold text-[#24402F]"
                      >
                        Catatan
                      </label>
                      <input
                        id="harvest-notes"
                        type="text"
                        placeholder="Contoh: Sangrai 40 menit"
                        value={harvestNotes}
                        onChange={(e) => setHarvestNotes(e.target.value)}
                        className="w-full min-h-[46px] rounded-xl border border-[#C6DFD1] bg-[#FFFFFF] px-3.5 text-base text-[#123321]"
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={
                  harvestSubmitting ||
                  (activeBatches.length === 0 && harvestedBatches.length === 0)
                }
                className="w-full min-h-[54px] rounded-2xl bg-[#D97706] hover:bg-[#B45309] active:scale-[0.99] disabled:opacity-60 text-white font-extrabold text-base shadow-xs transition cursor-pointer"
              >
                {harvestSubmitting ? "Menyimpan..." : "Simpan Catatan Panen"}
              </button>
            </form>
          </section>

          {/* Harvest History */}
          <section className="space-y-2.5">
            <h3 className="text-base font-extrabold text-[#14291E]">
              Riwayat Panen
            </h3>

            {!harvestData || harvestData.items.length === 0 ? (
              <div className="rounded-3xl bg-white border border-dashed border-[#C6DFD1] p-6 text-center text-sm font-semibold text-[#4B6656]">
                Belum ada catatan panen.
              </div>
            ) : (
              harvestData.items.map((item) => {
                const delKey = `harvest-${item.id}`;
                const isConfirming = confirmDeleteKey === delKey;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-[#FFFFFF] border border-[#DCEAE0] p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {item.box_name && (
                          <span className="px-2.5 py-0.5 rounded-full text-[13px] font-bold bg-[#E2F5E8] text-[#186A3B]">
                            {item.box_name}
                          </span>
                        )}
                        <span className="text-sm font-semibold text-[#4B6656]">
                          {formatDateId(item.harvest_date)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap text-base font-extrabold text-[#123321]">
                        <span>{formatDecimal(item.fresh_maggot_kg)} kg segar</span>
                        {item.roasted_input_kg > 0 && (
                          <>
                            <ArrowRight className="w-4 h-4 text-[#6A8274]" />
                            <span className="text-[#C26208]">
                              {formatDecimal(item.dry_maggot_kg)} kg kering
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {item.shrinkage_pct !== null && (
                          <span className="px-2.5 py-0.5 rounded-full text-[13px] font-bold bg-[#FEF3C7] text-[#92400E]">
                            Susut {formatDecimal(item.shrinkage_pct)}%
                          </span>
                        )}
                        {item.kasgot_kg > 0 && (
                          <span className="px-2.5 py-0.5 rounded-full text-[13px] font-bold bg-[#E6F7F4] text-[#0F766E]">
                            Kasgot {formatDecimal(item.kasgot_kg)} kg
                          </span>
                        )}
                      </div>

                      {item.notes && (
                        <p className="text-sm text-[#587263] break-words">
                          {item.notes}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 flex items-center gap-1.5">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            disabled={deletingKey === delKey}
                            onClick={() => void handleDeleteHarvest(item.id)}
                            className="min-h-[38px] px-3 rounded-xl bg-[#DC2626] text-white text-[13px] font-bold cursor-pointer"
                          >
                            {deletingKey === delKey ? "..." : "Hapus"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="min-h-[38px] px-3 rounded-xl bg-[#F1F5F3] text-[#4B6656] text-[13px] font-bold cursor-pointer"
                          >
                            Batal
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(delKey)}
                          aria-label="Hapus catatan panen"
                          className="w-10 h-10 rounded-xl text-[#6A8274] hover:text-[#DC2626] hover:bg-[#FEE7E5] inline-flex items-center justify-center transition cursor-pointer"
                        >
                          <Trash2 className="w-4.5 h-4.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 3: UJI KOLAM IKAN ==================== */}
      {subTab === "pond" && (
        <div className="space-y-4">
          {/* Hero Summary Card (Sky Blue) */}
          <section className="rounded-3xl bg-gradient-to-br from-[#E2F3FE] via-[#EDF7FF] to-[#D4ECFD] border border-[#ABD9FA] p-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#FFFFFF] p-3.5 shadow-2xs">
                <p className="text-[13px] font-bold text-[#186A3B]">
                  Pakan Maggot
                </p>
                <p className="text-2xl font-extrabold text-[#123321] tabular-nums mt-0.5">
                  {pondData?.summary.avg_weight_uji_gram !== null &&
                  pondData?.summary.avg_weight_uji_gram !== undefined
                    ? `${formatDecimal(pondData.summary.avg_weight_uji_gram)} g`
                    : "—"}
                </p>
              </div>

              <div className="rounded-2xl bg-[#FFFFFF] p-3.5 shadow-2xs">
                <p className="text-[13px] font-bold text-[#4B6656]">
                  Pakan Pelet
                </p>
                <p className="text-2xl font-extrabold text-[#123321] tabular-nums mt-0.5">
                  {pondData?.summary.avg_weight_kontrol_gram !== null &&
                  pondData?.summary.avg_weight_kontrol_gram !== undefined
                    ? `${formatDecimal(pondData.summary.avg_weight_kontrol_gram)} g`
                    : "—"}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-2xl bg-white/80 px-3.5 py-2.5 text-sm font-bold text-[#075985]">
              <span>
                Hemat Pelet:{" "}
                <strong className="text-[#15693A]">
                  {formatRupiah(pondData?.summary.total_pellet_saved_rp ?? 0)}
                </strong>
              </span>
              <span className="shrink-0">
                {pondData?.summary.partner_count ?? 0} Mitra
              </span>
            </div>
          </section>

          {/* Simple 3-Step Pond Form */}
          <section className="rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-4 sm:p-5 shadow-[0_2px_10px_rgba(20,41,30,0.03)]">
            <h2 className="text-lg font-extrabold text-[#14291E] mb-3.5 flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#DFF1FE] text-[#0284C7] flex items-center justify-center">
                <Fish className="w-5 h-5" />
              </span>
              <span>Catat Cek Ikan Kolam</span>
            </h2>

            <form onSubmit={handlePondSubmit} className="space-y-4">
              {/* Step 1: Pond Type */}
              <div className="space-y-1.5">
                <span className="block text-sm font-extrabold text-[#24402F]">
                  1. Pakan kolam ini apa?
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPondType("uji")}
                    className={`min-h-[52px] px-3 rounded-2xl border text-sm font-extrabold transition cursor-pointer ${
                      pondType === "uji"
                        ? "bg-[#1F8449] text-white border-[#1F8449] shadow-xs"
                        : "bg-[#F6FAF4] text-[#24402F] border-[#DCEAE0]"
                    }`}
                  >
                    Pakan Maggot
                  </button>
                  <button
                    type="button"
                    onClick={() => setPondType("kontrol")}
                    className={`min-h-[52px] px-3 rounded-2xl border text-sm font-extrabold transition cursor-pointer ${
                      pondType === "kontrol"
                        ? "bg-[#0284C7] text-white border-[#0284C7] shadow-xs"
                        : "bg-[#F6FAF4] text-[#24402F] border-[#DCEAE0]"
                    }`}
                  >
                    Pakan Pelet
                  </button>
                </div>
              </div>

              {/* Step 2: Owner Name */}
              <div className="space-y-1.5">
                <label
                  htmlFor="pond-partner"
                  className="block text-sm font-extrabold text-[#24402F]"
                >
                  2. Nama pemilik kolam
                </label>
                <input
                  id="pond-partner"
                  type="text"
                  placeholder="Contoh: Pak Ujang"
                  value={partnerName}
                  onChange={(e) => setPartnerName(e.target.value)}
                  required
                  className="w-full min-h-[50px] rounded-2xl border border-[#C6DFD1] bg-[#F6FAF4] px-4 text-base font-bold text-[#123321] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                />
              </div>

              {/* Step 3: Sample & Weight */}
              <div className="space-y-1.5">
                <span className="block text-sm font-extrabold text-[#24402F]">
                  3. Hasil timbang ikan
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="pond-sample"
                      className="block text-[13px] font-bold text-[#4B6656]"
                    >
                      Jumlah (ekor)
                    </label>
                    <input
                      id="pond-sample"
                      type="number"
                      inputMode="numeric"
                      min="1"
                      placeholder="20"
                      value={sampleFishCount}
                      onChange={(e) => setSampleFishCount(e.target.value)}
                      required
                      className="w-full min-h-[50px] rounded-2xl border border-[#C6DFD1] bg-[#F6FAF4] px-3.5 text-xl font-extrabold text-[#123321] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="pond-weight"
                      className="block text-[13px] font-bold text-[#4B6656]"
                    >
                      Berat/ekor (gram)
                    </label>
                    <input
                      id="pond-weight"
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      min="0.1"
                      placeholder="150"
                      value={avgWeightGram}
                      onChange={(e) => setAvgWeightGram(e.target.value)}
                      required
                      className="w-full min-h-[50px] rounded-2xl border border-[#C6DFD1] bg-[#F6FAF4] px-3.5 text-xl font-extrabold text-[#123321] focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                  </div>
                </div>
              </div>

              {/* Optional Toggle: Saved Pellet, Mortality, Date, Notes */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowPondExtras((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-left text-sm font-bold text-[#0284C7] hover:underline cursor-pointer"
                >
                  {showPondExtras ? (
                    <ChevronUp className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {showPondExtras
                      ? "Sembunyikan detail tambahan"
                      : "Tambah hemat pelet / catatan (opsional)"}
                  </span>
                </button>

                {showPondExtras && (
                  <div className="mt-3 space-y-3 rounded-2xl bg-[#F4FAFF] border border-[#C7E4FA] p-3.5">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="pond-saved"
                          className="block text-sm font-bold text-[#075985]"
                        >
                          Hemat pelet (Rp)
                        </label>
                        <input
                          id="pond-saved"
                          type="number"
                          inputMode="numeric"
                          min="0"
                          step="1000"
                          placeholder="45000"
                          value={pelletSavedRp}
                          onChange={(e) => setPelletSavedRp(e.target.value)}
                          className="w-full min-h-[46px] rounded-xl border border-[#B3DDFC] bg-[#FFFFFF] px-3.5 text-base font-bold text-[#123321]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="pond-mortality"
                          className="block text-sm font-bold text-[#075985]"
                        >
                          Ikan mati (ekor)
                        </label>
                        <input
                          id="pond-mortality"
                          type="number"
                          inputMode="numeric"
                          min="0"
                          value={mortalityCount}
                          onChange={(e) => setMortalityCount(e.target.value)}
                          className="w-full min-h-[46px] rounded-xl border border-[#B3DDFC] bg-[#FFFFFF] px-3.5 text-base font-bold text-[#123321]"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="pond-date"
                        className="block text-sm font-bold text-[#075985]"
                      >
                        Tanggal
                      </label>
                      <input
                        id="pond-date"
                        type="date"
                        value={trialDate}
                        onChange={(e) => setTrialDate(e.target.value)}
                        required
                        className="w-full min-h-[46px] rounded-xl border border-[#B3DDFC] bg-[#FFFFFF] px-3.5 text-base font-semibold text-[#123321]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="pond-notes"
                        className="block text-sm font-bold text-[#075985]"
                      >
                        Catatan
                      </label>
                      <input
                        id="pond-notes"
                        type="text"
                        placeholder="Contoh: Nafsu makan ikan bagus"
                        value={trialNotes}
                        onChange={(e) => setTrialNotes(e.target.value)}
                        className="w-full min-h-[46px] rounded-xl border border-[#B3DDFC] bg-[#FFFFFF] px-3.5 text-base text-[#123321]"
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={trialSubmitting}
                className="w-full min-h-[54px] rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] active:scale-[0.99] disabled:opacity-60 text-white font-extrabold text-base shadow-xs transition cursor-pointer"
              >
                {trialSubmitting ? "Menyimpan..." : "Simpan Cek Ikan"}
              </button>
            </form>
          </section>

          {/* Pond Trial History */}
          <section className="space-y-2.5">
            <h3 className="text-base font-extrabold text-[#14291E]">
              Riwayat Cek Kolam
            </h3>

            {!pondData || pondData.items.length === 0 ? (
              <div className="rounded-3xl bg-white border border-dashed border-[#C6DFD1] p-6 text-center text-sm font-semibold text-[#4B6656]">
                Belum ada catatan cek kolam.
              </div>
            ) : (
              pondData.items.map((item) => {
                const delKey = `pond-${item.id}`;
                const isConfirming = confirmDeleteKey === delKey;
                const isUji = item.pond_type === "uji";
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-[#FFFFFF] border border-[#DCEAE0] p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[13px] font-bold ${
                            isUji
                              ? "bg-[#E2F5E8] text-[#186A3B]"
                              : "bg-[#DFF1FE] text-[#075985]"
                          }`}
                        >
                          {isUji ? "Maggot" : "Pelet"}
                        </span>
                        <span className="text-base font-extrabold text-[#123321]">
                          {item.partner_name}
                        </span>
                        <span className="text-sm font-semibold text-[#587263]">
                          • {formatDateId(item.trial_date)}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm font-semibold text-[#4B6656]">
                        <span>
                          <strong className="text-[#123321]">
                            {formatDecimal(item.avg_weight_gram)} g
                          </strong>
                          /ekor
                        </span>
                        <span>{item.sample_fish_count} ekor</span>
                        {item.mortality_count > 0 && (
                          <span className="text-[#C82323]">
                            Mati: {item.mortality_count}
                          </span>
                        )}
                        {item.pellet_saved_rp > 0 && (
                          <span className="font-bold text-[#186A3B]">
                            Hemat {formatRupiah(item.pellet_saved_rp)}
                          </span>
                        )}
                      </div>

                      {item.notes && (
                        <p className="text-sm text-[#587263] break-words">
                          {item.notes}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 flex items-center gap-1.5">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            disabled={deletingKey === delKey}
                            onClick={() => void handleDeletePond(item.id)}
                            className="min-h-[38px] px-3 rounded-xl bg-[#DC2626] text-white text-[13px] font-bold cursor-pointer"
                          >
                            {deletingKey === delKey ? "..." : "Hapus"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="min-h-[38px] px-3 rounded-xl bg-[#F1F5F3] text-[#4B6656] text-[13px] font-bold cursor-pointer"
                          >
                            Batal
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(delKey)}
                          aria-label="Hapus catatan kolam"
                          className="w-10 h-10 rounded-xl text-[#6A8274] hover:text-[#DC2626] hover:bg-[#FEE7E5] inline-flex items-center justify-center transition cursor-pointer"
                        >
                          <Trash2 className="w-4.5 h-4.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </div>
      )}
    </div>
  );
}
