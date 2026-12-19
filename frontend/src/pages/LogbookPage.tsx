import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Fish,
  Flame,
  Leaf,
  Plus,
  Recycle,
  Scale,
  Sprout,
  Trash2,
  Users,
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

const WASTE_SOURCE_OPTIONS: {
  value: WasteSource;
  label: string;
  desc: string;
  badgeClass: string;
  chipActiveClass: string;
}[] = [
  {
    value: "RUNA",
    label: "RUNA",
    desc: "Rumah Tangga",
    badgeClass: "bg-[#EAF3EE] text-[#1F6E43] border-[#BFE0CD]",
    chipActiveClass: "bg-[#1F6E43] text-white border-[#1F6E43]",
  },
  {
    value: "MBG",
    label: "MBG",
    desc: "Sekolah / MBG",
    badgeClass: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
    chipActiveClass: "bg-[#1D4ED8] text-white border-[#1D4ED8]",
  },
  {
    value: "LAINNYA",
    label: "Lainnya",
    desc: "Pasar / Mitra",
    badgeClass: "bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]",
    chipActiveClass: "bg-[#D97706] text-white border-[#D97706]",
  },
];

function getWasteBadge(source: WasteSource) {
  const found = WASTE_SOURCE_OPTIONS.find((item) => item.value === source);
  return (
    found ?? {
      value: source,
      label: source,
      desc: "",
      badgeClass: "bg-[#F3F4F6] text-[#374151] border-[#D1D5DB]",
      chipActiveClass: "bg-[#1F6E43] text-white border-[#1F6E43]",
    }
  );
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
  const [harvestData, setHarvestData] = useState<HarvestListResponse | null>(null);
  const [activeBatches, setActiveBatches] = useState<BatchResponse[]>([]);
  const [harvestedBatches, setHarvestedBatches] = useState<BatchResponse[]>([]);
  const [pondData, setPondData] = useState<PondTrialListResponse | null>(null);

  // Waste form states
  const [wasteDate, setWasteDate] = useState(getTodayWibIso);
  const [wasteSource, setWasteSource] = useState<WasteSource>("RUNA");
  const [wasteWeight, setWasteWeight] = useState("");
  const [wastePic, setWastePic] = useState("");
  const [wasteNotes, setWasteNotes] = useState("");
  const [wasteSubmitting, setWasteSubmitting] = useState(false);

  // Harvest form states
  const [harvestBatchId, setHarvestBatchId] = useState<string>("");
  const [markBatchHarvested, setMarkBatchHarvested] = useState(true);
  const [harvestDate, setHarvestDate] = useState(getTodayWibIso);
  const [freshKg, setFreshKg] = useState("");
  const [roastedInputKg, setRoastedInputKg] = useState("");
  const [dryKg, setDryKg] = useState("");
  const [kasgotKg, setKasgotKg] = useState("");
  const [harvestNotes, setHarvestNotes] = useState("");
  const [harvestSubmitting, setHarvestSubmitting] = useState(false);

  // Pond trial form states
  const [trialDate, setTrialDate] = useState(getTodayWibIso);
  const [partnerName, setPartnerName] = useState("");
  const [pondType, setPondType] = useState<PondType>("uji");
  const [sampleFishCount, setSampleFishCount] = useState("");
  const [avgWeightGram, setAvgWeightGram] = useState("");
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
            : "Gagal memuat data logbook produksi.";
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

  // Select first available batch automatically if none selected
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

  // Real-time preview for Harvest & Roaster form
  const harvestPreview = useMemo(() => {
    const parsedRoasted = parseFloat(roastedInputKg) || 0;
    const parsedDry = parseFloat(dryKg) || 0;
    const parsedKasgot = parseFloat(kasgotKg) || 0;

    let shrinkagePct: number | null = null;
    if (parsedRoasted > 0 && parsedDry >= 0 && parsedDry <= parsedRoasted) {
      shrinkagePct =
        Math.round(((parsedRoasted - parsedDry) / parsedRoasted) * 1000) / 10;
    }

    const kasgotReadyDate =
      parsedKasgot > 0 && harvestDate ? addDaysIso(harvestDate, 10) : null;

    return { shrinkagePct, kasgotReadyDate };
  }, [roastedInputKg, dryKg, kasgotKg, harvestDate]);

  // Handlers: Waste
  async function handleWasteSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const weight = parseFloat(wasteWeight);
    if (!Number.isFinite(weight) || weight <= 0) {
      showToast("error", "Berat sampah harus lebih dari 0 kg.");
      return;
    }
    if (!wastePic.trim()) {
      showToast("error", "Nama PIC wajib diisi.");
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
      setWasteWeight("");
      setWasteNotes("");
      showToast(
        "success",
        `Log sampah ${wasteSource} (${formatDecimal(weight)} kg) berhasil dicatat.`,
      );
      await loadAllData(wasteFilter);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiError ? err.message : "Gagal menyimpan log sampah.",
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
      showToast("success", "Log sampah berhasil dihapus.");
      await loadAllData(wasteFilter);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiError ? err.message : "Gagal menghapus log sampah.",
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
      showToast(
        "error",
        "Pilih batch terlebih dahulu. Mulai batch baru di tab Boks jika belum ada.",
      );
      return;
    }

    const fresh = freshKg.trim() === "" ? 0 : parseFloat(freshKg);
    const roasted = roastedInputKg.trim() === "" ? 0 : parseFloat(roastedInputKg);
    const dry = dryKg.trim() === "" ? 0 : parseFloat(dryKg);
    const kasgot = kasgotKg.trim() === "" ? 0 : parseFloat(kasgotKg);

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
      showToast("error", "Semua nilai berat harus berupa angka 0 atau lebih.");
      return;
    }

    if (fresh > 0 && roasted > fresh) {
      showToast(
        "error",
        "Berat masuk mesin roaster tidak boleh melebihi berat maggot segar.",
      );
      return;
    }

    if (dry > roasted) {
      showToast(
        "error",
        "Hasil maggot kering tidak boleh melebihi berat masuk mesin roaster.",
      );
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
      showToast("success", "Catatan panen & sangrai roaster berhasil disimpan.");
      await loadAllData(wasteFilter);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiError ? err.message : "Gagal menyimpan log panen.",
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
      showToast("success", "Catatan panen berhasil dihapus.");
      await loadAllData(wasteFilter);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiError ? err.message : "Gagal menghapus catatan panen.",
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
    const savedRp = pelletSavedRp.trim() === "" ? 0 : parseInt(pelletSavedRp, 10);
    const mortality = mortalityCount.trim() === "" ? 0 : parseInt(mortalityCount, 10);

    if (!partnerName.trim()) {
      showToast("error", "Nama pembudidaya mitra wajib diisi.");
      return;
    }
    if (!Number.isFinite(fishCount) || fishCount <= 0) {
      showToast("error", "Jumlah ikan sampel harus lebih dari 0 ekor.");
      return;
    }
    if (!Number.isFinite(weightGram) || weightGram <= 0) {
      showToast("error", "Bobot rata-rata ikan harus lebih dari 0 gram.");
      return;
    }
    if (!Number.isFinite(savedRp) || savedRp < 0) {
      showToast("error", "Estimasi hemat pelet tidak boleh negatif.");
      return;
    }
    if (!Number.isFinite(mortality) || mortality < 0) {
      showToast("error", "Mortalitas tidak boleh negatif.");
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
      setSampleFishCount("");
      setAvgWeightGram("");
      setPelletSavedRp("");
      setMortalityCount("0");
      setTrialNotes("");
      showToast("success", "Catatan sampling uji kolam berhasil disimpan.");
      await loadAllData(wasteFilter);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiError ? err.message : "Gagal menyimpan uji kolam.",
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
      showToast("success", "Catatan uji kolam berhasil dihapus.");
      await loadAllData(wasteFilter);
    } catch (err) {
      showToast(
        "error",
        err instanceof ApiError ? err.message : "Gagal menghapus uji kolam.",
      );
    } finally {
      setDeletingKey(null);
    }
  }

  return (
    <div className="space-y-4 pb-6">
      {/* Sub-Tab Switcher */}
      <div className="rounded-2xl bg-[#EAF3EE] p-1.5 grid grid-cols-3 gap-1 border border-[#D6E4DC]">
        <button
          type="button"
          onClick={() => {
            setSubTab("waste");
            setFeedback(null);
          }}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold transition-colors ${
            subTab === "waste"
              ? "bg-[#1F6E43] text-white shadow-xs"
              : "text-[#1A241E] hover:bg-white/70"
          }`}
        >
          <Recycle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Sampah</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setSubTab("harvest");
            setFeedback(null);
          }}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold transition-colors ${
            subTab === "harvest"
              ? "bg-[#1F6E43] text-white shadow-xs"
              : "text-[#1A241E] hover:bg-white/70"
          }`}
        >
          <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Panen & Roaster</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setSubTab("pond");
            setFeedback(null);
          }}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold transition-colors ${
            subTab === "pond"
              ? "bg-[#1F6E43] text-white shadow-xs"
              : "text-[#1A241E] hover:bg-white/70"
          }`}
        >
          <Fish className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Uji Kolam</span>
        </button>
      </div>

      {/* Global Error / Feedback */}
      {errorMessage && (
        <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 flex items-start gap-3 text-sm text-[#991B1B]">
          <AlertTriangle className="w-5 h-5 shrink-0 text-[#DC2626] mt-0.5" />
          <div className="flex-1">
            <p className="font-bold">Gagal memuat data</p>
            <p className="mt-0.5">{errorMessage}</p>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-2xl p-3.5 flex items-center gap-2.5 text-sm font-semibold border ${
            feedback.type === "success"
              ? "bg-[#EAF3EE] border-[#BFE0CD] text-[#1F6E43]"
              : "bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* ==================== SUB-TAB 1: SAMPAH MASUK ==================== */}
      {subTab === "waste" && (
        <div className="space-y-4">
          {/* Summary Card */}
          <section className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#1A241E] flex items-center gap-2">
                <Recycle className="w-4 h-4 text-[#1F6E43]" />
                Ringkasan Sampah Organik Masuk
              </h2>
              <span className="text-xs font-semibold text-[#52655A]">
                {wasteData?.summary.total_count ?? 0} catatan
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#EAF3EE] border border-[#C6DFD1] p-3">
                <p className="text-xs font-semibold text-[#52655A]">
                  Total Terolah
                </p>
                <p className="text-2xl font-extrabold text-[#1F6E43] mt-0.5">
                  {formatDecimal(wasteData?.summary.total_kg ?? 0)}{" "}
                  <span className="text-sm font-bold">kg</span>
                </p>
              </div>
              <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-3">
                <p className="text-xs font-semibold text-[#52655A]">
                  Bulan Ini (WIB)
                </p>
                <p className="text-2xl font-extrabold text-[#1A241E] mt-0.5">
                  {formatDecimal(wasteData?.summary.monthly_kg ?? 0)}{" "}
                  <span className="text-sm font-bold text-[#52655A]">kg</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {WASTE_SOURCE_OPTIONS.map((opt) => (
                <div
                  key={opt.value}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${opt.badgeClass}`}
                >
                  <span>{opt.label}:</span>
                  <span>
                    {formatDecimal(wasteData?.summary.by_source[opt.value] ?? 0)} kg
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Quick Input Form */}
          <section className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-4">
            <h3 className="text-sm font-bold text-[#1A241E] mb-3 flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#1F6E43]" />
              Catat Sampah Masuk Harian
            </h3>

            <form onSubmit={handleWasteSubmit} className="space-y-3">
              {/* Source selector buttons */}
              <div>
                <label className="block text-xs font-bold text-[#52655A] mb-1.5">
                  Sumber Sampah
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {WASTE_SOURCE_OPTIONS.map((opt) => {
                    const active = wasteSource === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setWasteSource(opt.value)}
                        className={`py-2.5 px-2 rounded-xl border text-center transition-colors ${
                          active
                            ? opt.chipActiveClass
                            : "bg-[#F8FAF9] text-[#1A241E] border-[#D6E4DC] hover:bg-[#EAF3EE]"
                        }`}
                      >
                        <div className="text-xs font-extrabold">{opt.label}</div>
                        <div
                          className={`text-[10px] mt-0.5 ${
                            active ? "text-white/90" : "text-[#52655A]"
                          }`}
                        >
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="waste-date"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Tanggal
                  </label>
                  <input
                    id="waste-date"
                    type="date"
                    value={wasteDate}
                    onChange={(e) => setWasteDate(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="waste-weight"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Berat (kg) *
                  </label>
                  <input
                    id="waste-weight"
                    type="number"
                    step="0.1"
                    min="0.1"
                    placeholder="cth. 12.5"
                    value={wasteWeight}
                    onChange={(e) => setWasteWeight(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="waste-pic"
                  className="block text-xs font-bold text-[#52655A] mb-1"
                >
                  Nama PIC / Petugas *
                </label>
                <input
                  id="waste-pic"
                  type="text"
                  placeholder="cth. Bu Siti / Kang Dedi"
                  value={wastePic}
                  onChange={(e) => setWastePic(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                />
              </div>

              <div>
                <label
                  htmlFor="waste-notes"
                  className="block text-xs font-bold text-[#52655A] mb-1"
                >
                  Catatan (opsional)
                </label>
                <input
                  id="waste-notes"
                  type="text"
                  placeholder="cth. Sisa sayur & nasi, sudah ditiriskan"
                  value={wasteNotes}
                  onChange={(e) => setWasteNotes(e.target.value)}
                  className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                />
              </div>

              <button
                type="submit"
                disabled={wasteSubmitting}
                className="w-full rounded-xl bg-[#1F6E43] hover:bg-[#195936] disabled:opacity-60 text-white font-bold py-3 text-sm transition-colors"
              >
                {wasteSubmitting ? "Menyimpan..." : "Simpan Log Sampah"}
              </button>
            </form>
          </section>

          {/* Filter + History List */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-[#1A241E]">
                Riwayat Sampah Masuk
              </h3>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setWasteFilter("")}
                  className={`px-3 py-1 rounded-full text-xs font-bold border ${
                    wasteFilter === ""
                      ? "bg-[#1F6E43] text-white border-[#1F6E43]"
                      : "bg-white text-[#52655A] border-[#D6E4DC]"
                  }`}
                >
                  Semua
                </button>
                {WASTE_SOURCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setWasteFilter(opt.value)}
                    className={`px-3 py-1 rounded-full text-xs font-bold border ${
                      wasteFilter === opt.value
                        ? "bg-[#1F6E43] text-white border-[#1F6E43]"
                        : "bg-white text-[#52655A] border-[#D6E4DC]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {loading && !wasteData ? (
              <div className="rounded-2xl bg-white border border-[#D6E4DC] p-6 text-center text-sm text-[#52655A]">
                Memuat riwayat sampah...
              </div>
            ) : !wasteData || wasteData.items.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#D6E4DC] p-6 text-center text-sm text-[#52655A]">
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
                      className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${badge.badgeClass}`}
                          >
                            {badge.label}
                          </span>
                          <span className="text-base font-extrabold text-[#1A241E]">
                            {formatDecimal(item.weight_kg)} kg
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-[#52655A]">
                          {formatDateId(item.log_date)} &middot; PIC:{" "}
                          <span className="text-[#1A241E]">{item.pic_name}</span>
                        </p>
                        {item.notes && (
                          <p className="text-xs text-[#52655A] break-words">
                            {item.notes}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 flex items-center gap-1">
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={deletingKey === delKey}
                              onClick={() => void handleDeleteWaste(item.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#DC2626] text-white text-xs font-bold"
                            >
                              {deletingKey === delKey ? "..." : "Hapus"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-2 py-1.5 rounded-lg bg-[#F3F4F6] text-[#374151] text-xs font-bold"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(delKey)}
                            aria-label="Hapus log sampah"
                            className="p-2 rounded-xl text-[#52655A] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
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

      {/* ==================== SUB-TAB 2: PANEN & ROASTER ==================== */}
      {subTab === "harvest" && (
        <div className="space-y-4">
          {/* 2x2 Summary Cards */}
          <section className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#52655A]">
                <Scale className="w-3.5 h-3.5 text-[#1F6E43]" />
                <span>Maggot Segar</span>
              </div>
              <p className="text-xl font-extrabold text-[#1A241E] mt-1">
                {formatDecimal(harvestData?.summary.total_fresh_kg ?? 0)}{" "}
                <span className="text-xs font-bold text-[#52655A]">kg</span>
              </p>
            </div>

            <div className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#52655A]">
                <Flame className="w-3.5 h-3.5 text-[#D97706]" />
                <span>Maggot Kering</span>
              </div>
              <p className="text-xl font-extrabold text-[#1F6E43] mt-1">
                {formatDecimal(harvestData?.summary.total_dry_kg ?? 0)}{" "}
                <span className="text-xs font-bold text-[#52655A]">kg</span>
              </p>
            </div>

            <div className="rounded-2xl bg-[#EAF3EE] border border-[#C6DFD1] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#52655A]">
                <Leaf className="w-3.5 h-3.5 text-[#1F6E43]" />
                <span>Rata-rata Susut</span>
              </div>
              <p className="text-xl font-extrabold text-[#1F6E43] mt-1">
                {harvestData?.summary.avg_shrinkage_pct !== null &&
                harvestData?.summary.avg_shrinkage_pct !== undefined
                  ? `${formatDecimal(harvestData.summary.avg_shrinkage_pct)}%`
                  : "—"}
              </p>
            </div>

            <div className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#52655A]">
                <Sprout className="w-3.5 h-3.5 text-[#2E8B57]" />
                <span>Total Kasgot</span>
              </div>
              <p className="text-xl font-extrabold text-[#1A241E] mt-1">
                {formatDecimal(harvestData?.summary.total_kasgot_kg ?? 0)}{" "}
                <span className="text-xs font-bold text-[#52655A]">kg</span>
              </p>
            </div>
          </section>

          {/* Harvest & Roaster Form */}
          <section className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-4">
            <h3 className="text-sm font-bold text-[#1A241E] mb-3 flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#1F6E43]" />
              Catat Panen & Sangrai Roaster
            </h3>

            <form onSubmit={handleHarvestSubmit} className="space-y-3">
              {/* Batch selector */}
              <div>
                <label
                  htmlFor="harvest-batch"
                  className="block text-xs font-bold text-[#52655A] mb-1"
                >
                  Hubungkan ke Batch Boks *
                </label>
                {activeBatches.length === 0 && harvestedBatches.length === 0 ? (
                  <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-3 text-xs text-[#78350F]">
                    Belum ada batch budidaya. Silakan mulai batch terlebih dahulu
                    di tab <strong>Boks</strong> agar panen & pengingat Kasgot
                    tercatat pada boks terkait.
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
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  >
                    {activeBatches.length > 0 && (
                      <optgroup label="Batch Aktif">
                        {activeBatches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.box.code} ({b.box.name}) — Hari ke-{b.age_days}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {harvestedBatches.length > 0 && (
                      <optgroup label="Batch Sudah Panen (Sangrai Susulan)">
                        {harvestedBatches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.box.code} ({b.box.name}) — Panen{" "}
                            {b.harvest_date ? formatDateId(b.harvest_date) : ""}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                )}

                {selectedBatch?.status === "active" && (
                  <label className="mt-2 flex items-center gap-2 text-xs font-semibold text-[#1A241E] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={markBatchHarvested}
                      onChange={(e) => setMarkBatchHarvested(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#1F6E43]"
                    />
                    <span>Otomatis tandai batch selesai panen</span>
                  </label>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="harvest-date"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Tanggal Panen
                  </label>
                  <input
                    id="harvest-date"
                    type="date"
                    value={harvestDate}
                    onChange={(e) => setHarvestDate(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="harvest-fresh"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Maggot Segar (kg) *
                  </label>
                  <input
                    id="harvest-fresh"
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="cth. 10.0"
                    value={freshKg}
                    onChange={(e) => setFreshKg(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="harvest-roasted"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Masuk Roaster (kg)
                  </label>
                  <input
                    id="harvest-roasted"
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="cth. 6.0"
                    value={roastedInputKg}
                    onChange={(e) => setRoastedInputKg(e.target.value)}
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="harvest-dry"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Hasil Kering (kg)
                  </label>
                  <input
                    id="harvest-dry"
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="cth. 2.0"
                    value={dryKg}
                    onChange={(e) => setDryKg(e.target.value)}
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="harvest-kasgot"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Berat Kasgot (kg)
                  </label>
                  <input
                    id="harvest-kasgot"
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="cth. 12.0"
                    value={kasgotKg}
                    onChange={(e) => setKasgotKg(e.target.value)}
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="harvest-notes"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Catatan
                  </label>
                  <input
                    id="harvest-notes"
                    type="text"
                    placeholder="cth. Sangrai 40 menit"
                    value={harvestNotes}
                    onChange={(e) => setHarvestNotes(e.target.value)}
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
              </div>

              {/* Real-time Preview Box */}
              {(harvestPreview.shrinkagePct !== null ||
                harvestPreview.kasgotReadyDate !== null) && (
                <div className="rounded-xl bg-[#EAF3EE] border border-[#BFE0CD] p-3 space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#1F6E43]">
                    Preview Kalkulasi Otomatis
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-[#1A241E]">
                    {harvestPreview.shrinkagePct !== null && (
                      <span>
                        Rasio Susut Pengeringan:{" "}
                        <strong className="text-[#1F6E43]">
                          {formatDecimal(harvestPreview.shrinkagePct)}%
                        </strong>
                      </span>
                    )}
                    {harvestPreview.kasgotReadyDate && (
                      <span>
                        Estimasi Kasgot Siap (+10 hari):{" "}
                        <strong className="text-[#1F6E43]">
                          {formatDateId(harvestPreview.kasgotReadyDate)}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={
                  harvestSubmitting ||
                  (activeBatches.length === 0 && harvestedBatches.length === 0)
                }
                className="w-full rounded-xl bg-[#1F6E43] hover:bg-[#195936] disabled:opacity-60 text-white font-bold py-3 text-sm transition-colors"
              >
                {harvestSubmitting ? "Menyimpan..." : "Simpan Panen & Roaster"}
              </button>
            </form>
          </section>

          {/* Harvest History */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-bold text-[#1A241E]">
              Riwayat Panen & Sangrai
            </h3>

            {!harvestData || harvestData.items.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#D6E4DC] p-6 text-center text-sm text-[#52655A]">
                Belum ada catatan panen & sangrai roaster.
              </div>
            ) : (
              harvestData.items.map((item) => {
                const delKey = `harvest-${item.id}`;
                const isConfirming = confirmDeleteKey === delKey;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {item.box_code && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#EAF3EE] text-[#1F6E43] border border-[#BFE0CD]">
                            {item.box_code}
                            {item.box_name ? ` · ${item.box_name}` : ""}
                          </span>
                        )}
                        <span className="text-xs font-semibold text-[#52655A]">
                          {formatDateId(item.harvest_date)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap text-sm font-extrabold text-[#1A241E]">
                        <span>{formatDecimal(item.fresh_maggot_kg)} kg segar</span>
                        {item.roasted_input_kg > 0 && (
                          <>
                            <ArrowRight className="w-3.5 h-3.5 text-[#52655A]" />
                            <span className="text-[#1F6E43]">
                              {formatDecimal(item.dry_maggot_kg)} kg kering
                            </span>
                          </>
                        )}
                        {item.shrinkage_pct !== null && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A]">
                            Susut {formatDecimal(item.shrinkage_pct)}%
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-[#52655A]">
                        {item.roasted_input_kg > 0 && (
                          <span>
                            Input Roaster: {formatDecimal(item.roasted_input_kg)} kg
                          </span>
                        )}
                        {item.kasgot_kg > 0 && (
                          <span>
                            Kasgot:{" "}
                            <strong className="text-[#1A241E]">
                              {formatDecimal(item.kasgot_kg)} kg
                            </strong>
                            {item.kasgot_ready_date
                              ? ` (siap ${formatDateId(item.kasgot_ready_date)})`
                              : ""}
                          </span>
                        )}
                      </div>

                      {item.notes && (
                        <p className="text-xs text-[#52655A] break-words">
                          {item.notes}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 flex items-center gap-1">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            disabled={deletingKey === delKey}
                            onClick={() => void handleDeleteHarvest(item.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#DC2626] text-white text-xs font-bold"
                          >
                            {deletingKey === delKey ? "..." : "Hapus"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2 py-1.5 rounded-lg bg-[#F3F4F6] text-[#374151] text-xs font-bold"
                          >
                            Batal
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(delKey)}
                          aria-label="Hapus catatan panen"
                          className="p-2 rounded-xl text-[#52655A] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* ==================== SUB-TAB 3: UJI KOLAM MITRA ==================== */}
      {subTab === "pond" && (
        <div className="space-y-4">
          {/* Comparison Summary */}
          <section className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-4 space-y-3">
            <h2 className="text-sm font-bold text-[#1A241E] flex items-center gap-2">
              <Fish className="w-4 h-4 text-[#1F6E43]" />
              Perbandingan Uji Kolam Mitra
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#EAF3EE] border border-[#BFE0CD] p-3">
                <p className="text-xs font-bold text-[#1F6E43]">
                  Rata-rata Kolam Uji
                </p>
                <p className="text-xl font-extrabold text-[#1F6E43] mt-0.5">
                  {pondData?.summary.avg_weight_uji_gram !== null &&
                  pondData?.summary.avg_weight_uji_gram !== undefined
                    ? `${formatDecimal(pondData.summary.avg_weight_uji_gram)} g`
                    : "—"}
                </p>
                <p className="text-[11px] text-[#52655A] mt-0.5">
                  Mortalitas: {pondData?.summary.mortality_uji ?? 0} ekor
                </p>
              </div>

              <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-3">
                <p className="text-xs font-bold text-[#52655A]">
                  Rata-rata Kolam Kontrol
                </p>
                <p className="text-xl font-extrabold text-[#1A241E] mt-0.5">
                  {pondData?.summary.avg_weight_kontrol_gram !== null &&
                  pondData?.summary.avg_weight_kontrol_gram !== undefined
                    ? `${formatDecimal(pondData.summary.avg_weight_kontrol_gram)} g`
                    : "—"}
                </p>
                <p className="text-[11px] text-[#52655A] mt-0.5">
                  Mortalitas: {pondData?.summary.mortality_kontrol ?? 0} ekor
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-3">
                <p className="text-xs font-semibold text-[#52655A]">
                  Total Hemat Pelet
                </p>
                <p className="text-base font-extrabold text-[#1F6E43] mt-0.5">
                  {formatRupiah(pondData?.summary.total_pellet_saved_rp ?? 0)}
                </p>
              </div>
              <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-3">
                <p className="text-xs font-semibold text-[#52655A] flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-[#1F6E43]" />
                  <span>Jumlah Mitra</span>
                </p>
                <p className="text-base font-extrabold text-[#1A241E] mt-0.5">
                  {pondData?.summary.partner_count ?? 0} pembudidaya
                </p>
              </div>
            </div>
          </section>

          {/* Pond Trial Form */}
          <section className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-4">
            <h3 className="text-sm font-bold text-[#1A241E] mb-3 flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#1F6E43]" />
              Catat Sampling Uji Kolam
            </h3>

            <form onSubmit={handlePondSubmit} className="space-y-3">
              {/* Pond Type Toggle */}
              <div>
                <label className="block text-xs font-bold text-[#52655A] mb-1.5">
                  Tipe Kolam
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPondType("uji")}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold transition-colors ${
                      pondType === "uji"
                        ? "bg-[#1F6E43] text-white border-[#1F6E43]"
                        : "bg-[#F8FAF9] text-[#1A241E] border-[#D6E4DC]"
                    }`}
                  >
                    Kolam Uji (Pakan Maggot)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPondType("kontrol")}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold transition-colors ${
                      pondType === "kontrol"
                        ? "bg-[#374151] text-white border-[#374151]"
                        : "bg-[#F8FAF9] text-[#1A241E] border-[#D6E4DC]"
                    }`}
                  >
                    Kolam Kontrol (Pelet)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="pond-date"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Tanggal
                  </label>
                  <input
                    id="pond-date"
                    type="date"
                    value={trialDate}
                    onChange={(e) => setTrialDate(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pond-partner"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Nama Mitra *
                  </label>
                  <input
                    id="pond-partner"
                    type="text"
                    placeholder="cth. Pak Ujang"
                    value={partnerName}
                    onChange={(e) => setPartnerName(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="pond-sample"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Jumlah Sampel (ekor) *
                  </label>
                  <input
                    id="pond-sample"
                    type="number"
                    min="1"
                    placeholder="cth. 20"
                    value={sampleFishCount}
                    onChange={(e) => setSampleFishCount(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pond-weight"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Bobot Rata-rata (gram) *
                  </label>
                  <input
                    id="pond-weight"
                    type="number"
                    step="0.1"
                    min="0.1"
                    placeholder="cth. 145.5"
                    value={avgWeightGram}
                    onChange={(e) => setAvgWeightGram(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="pond-saved"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Hemat Pelet (Rp)
                  </label>
                  <input
                    id="pond-saved"
                    type="number"
                    min="0"
                    step="1000"
                    placeholder="cth. 45000"
                    value={pelletSavedRp}
                    onChange={(e) => setPelletSavedRp(e.target.value)}
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pond-mortality"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Mortalitas (ekor)
                  </label>
                  <input
                    id="pond-mortality"
                    type="number"
                    min="0"
                    value={mortalityCount}
                    onChange={(e) => setMortalityCount(e.target.value)}
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="pond-notes"
                  className="block text-xs font-bold text-[#52655A] mb-1"
                >
                  Catatan (opsional)
                </label>
                <input
                  id="pond-notes"
                  type="text"
                  placeholder="cth. Ikan lele umur 45 hari, nafsu makan tinggi"
                  value={trialNotes}
                  onChange={(e) => setTrialNotes(e.target.value)}
                  className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                />
              </div>

              <button
                type="submit"
                disabled={trialSubmitting}
                className="w-full rounded-xl bg-[#1F6E43] hover:bg-[#195936] disabled:opacity-60 text-white font-bold py-3 text-sm transition-colors"
              >
                {trialSubmitting ? "Menyimpan..." : "Simpan Sampling Kolam"}
              </button>
            </form>
          </section>

          {/* Pond Trial History */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-bold text-[#1A241E]">
              Riwayat Uji Kolam Mitra
            </h3>

            {!pondData || pondData.items.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#D6E4DC] p-6 text-center text-sm text-[#52655A]">
                Belum ada catatan uji kolam mitra.
              </div>
            ) : (
              pondData.items.map((item) => {
                const delKey = `pond-${item.id}`;
                const isConfirming = confirmDeleteKey === delKey;
                const isUji = item.pond_type === "uji";
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                            isUji
                              ? "bg-[#EAF3EE] text-[#1F6E43] border-[#BFE0CD]"
                              : "bg-[#F3F4F6] text-[#4B5563] border-[#D1D5DB]"
                          }`}
                        >
                          {isUji ? "Uji" : "Kontrol"}
                        </span>
                        <span className="text-sm font-extrabold text-[#1A241E]">
                          {item.partner_name}
                        </span>
                        <span className="text-xs text-[#52655A]">
                          &middot; {formatDateId(item.trial_date)}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-[#52655A]">
                        <span>
                          Bobot:{" "}
                          <strong className="text-[#1A241E]">
                            {formatDecimal(item.avg_weight_gram)} g
                          </strong>
                        </span>
                        <span>Sampel: {item.sample_fish_count} ekor</span>
                        <span>Mortalitas: {item.mortality_count} ekor</span>
                        {item.pellet_saved_rp > 0 && (
                          <span className="font-bold text-[#1F6E43]">
                            Hemat {formatRupiah(item.pellet_saved_rp)}
                          </span>
                        )}
                      </div>

                      {item.notes && (
                        <p className="text-xs text-[#52655A] break-words">
                          {item.notes}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 flex items-center gap-1">
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            disabled={deletingKey === delKey}
                            onClick={() => void handleDeletePond(item.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#DC2626] text-white text-xs font-bold"
                          >
                            {deletingKey === delKey ? "..." : "Hapus"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2 py-1.5 rounded-lg bg-[#F3F4F6] text-[#374151] text-xs font-bold"
                          >
                            Batal
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(delKey)}
                          aria-label="Hapus catatan uji kolam"
                          className="p-2 rounded-xl text-[#52655A] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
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
