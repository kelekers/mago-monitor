import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  ChevronDown,
  PackageCheck,
  Trash2,
  X,
} from "lucide-react";

import { DatePickerField } from "../components/DatePickerField";
import { KasgotCardArt, MaggotCardArt } from "../components/MetricCardArt";
import {
  ApiError,
  createHarvest,
  deleteHarvest,
  getBoxes,
  getHarvests,
} from "../lib/api";
import { formatFullDateId, formatKg, getTodayWibIso } from "../lib/format";
import type { BoxResponse, HarvestListResponse } from "../types/api";

interface HarvestPageProps {
  refreshSignal: number;
  initialBatchId: number | null;
  onRefreshingChange: (refreshing: boolean) => void;
}

function splitKgParts(kg: number): { num: string; unit: string } {
  const formatted = formatKg(kg);
  const parts = formatted.split(" ");
  if (parts.length >= 2) {
    return { num: parts[0], unit: parts.slice(1).join(" ") };
  }
  return { num: formatted, unit: "" };
}

export function HarvestPage({
  refreshSignal,
  initialBatchId,
  onRefreshingChange,
}: HarvestPageProps) {
  const [boxes, setBoxes] = useState<BoxResponse[]>([]);
  const [harvestData, setHarvestData] = useState<HarvestListResponse | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Form state
  const [selectedBatchId, setSelectedBatchId] = useState<string>(
    initialBatchId !== null ? String(initialBatchId) : "",
  );
  const [isBoxMenuOpen, setIsBoxMenuOpen] = useState(false);
  const boxMenuRef = useRef<HTMLDivElement>(null);
  const [maggotKg, setMaggotKg] = useState("");
  const [kasgotKg, setKasgotKg] = useState("");
  const [harvestDate, setHarvestDate] = useState(getTodayWibIso);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Delete confirm
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Close box selector dropdown on outside click or Escape
  useEffect(() => {
    if (!isBoxMenuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        boxMenuRef.current &&
        !boxMenuRef.current.contains(event.target as Node)
      ) {
        setIsBoxMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsBoxMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isBoxMenuOpen]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const reloadData = useCallback(async () => {
    onRefreshingChange(true);
    try {
      const [boxesRes, harvestRes] = await Promise.all([
        getBoxes(false),
        getHarvests(),
      ]);
      setBoxes(boxesRes);
      setHarvestData(harvestRes);
      setErrorMessage(null);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.message : "Gagal memuat data",
      );
    } finally {
      setIsLoading(false);
      onRefreshingChange(false);
    }
  }, [onRefreshingChange]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const [boxesRes, harvestRes] = await Promise.all([
          getBoxes(false),
          getHarvests(),
        ]);
        if (!active) return;
        setBoxes(boxesRes);
        setHarvestData(harvestRes);
        setErrorMessage(null);
      } catch (err) {
        if (!active) return;
        setErrorMessage(
          err instanceof ApiError ? err.message : "Gagal memuat data",
        );
      } finally {
        if (active) {
          setIsLoading(false);
          onRefreshingChange(false);
        }
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [refreshSignal, onRefreshingChange]);

  const activeBoxes = useMemo(() => {
    return boxes
      .filter((b) => b.active_batch !== null)
      .sort(
        (a, b) =>
          (b.active_batch?.age_days ?? 0) - (a.active_batch?.age_days ?? 0),
      );
  }, [boxes]);

  const effectiveBatchId = useMemo(() => {
    if (
      selectedBatchId &&
      activeBoxes.some(
        (b) => String(b.active_batch?.batch_id) === selectedBatchId,
      )
    ) {
      return selectedBatchId;
    }
    const first = activeBoxes[0]?.active_batch?.batch_id;
    return first ? String(first) : "";
  }, [activeBoxes, selectedBatchId]);

  const selectedBox = useMemo(
    () =>
      activeBoxes.find(
        (b) => String(b.active_batch?.batch_id) === effectiveBatchId,
      ) ?? null,
    [activeBoxes, effectiveBatchId],
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const batchIdNum = Number(effectiveBatchId);
    if (!batchIdNum) {
      setFormError("Pilih boks");
      return;
    }

    const parsedMaggot = Number(maggotKg.replace(",", "."));
    const parsedKasgot =
      kasgotKg.trim() === "" ? 0 : Number(kasgotKg.replace(",", "."));

    if (!Number.isFinite(parsedMaggot) || parsedMaggot <= 0) {
      setFormError("Isi berat maggot");
      return;
    }
    if (!Number.isFinite(parsedKasgot) || parsedKasgot < 0) {
      setFormError("Berat kasgot tidak valid");
      return;
    }

    setIsSubmitting(true);
    try {
      const boxLabel = selectedBox?.name ?? "Boks";
      await createHarvest({
        batch_id: batchIdNum,
        harvest_date: harvestDate || getTodayWibIso(),
        maggot_kg: parsedMaggot,
        kasgot_kg: parsedKasgot,
      });
      setMaggotKg("");
      setKasgotKg("");
      setSelectedBatchId("");
      setIsBoxMenuOpen(false);
      setToastMessage(`${boxLabel} ${formatKg(parsedMaggot)}`);
      await reloadData();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Gagal simpan");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    try {
      await deleteHarvest(id);
      setConfirmDeleteId(null);
      setToastMessage("Dihapus");
      await reloadData();
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : "Gagal hapus");
    } finally {
      setDeletingId(null);
    }
  };

  const summary = harvestData?.summary;
  const items = harvestData?.items ?? [];
  const totalMaggotParts = splitKgParts(summary?.total_maggot_kg ?? 0);
  const totalKasgotParts = splitKgParts(summary?.total_kasgot_kg ?? 0);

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

      {errorMessage && (
        <div
          role="alert"
          className="rounded-[22px] bg-[#FEF2F0] border border-[#F5BDB6] px-4 py-3 flex items-center justify-between gap-3 shadow-[0_6px_18px_-6px_rgba(180,35,24,0.14)]"
        >
          <p className="text-sm font-bold text-[#B42318]">{errorMessage}</p>
          <button
            type="button"
            onClick={() => void reloadData()}
            className="ios-press shrink-0 min-h-[38px] px-4 rounded-full bg-[#D92D20] hover:bg-[#B42318] text-white text-xs sm:text-sm font-bold cursor-pointer"
          >
            Ulangi
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-4" aria-busy="true">
          <div className="grid grid-cols-2 gap-3.5">
            <div className="h-[126px] rounded-[26px] bg-white/85 border border-white animate-pulse" />
            <div className="h-[126px] rounded-[26px] bg-white/85 border border-white animate-pulse" />
          </div>
          <div className="h-72 rounded-[28px] bg-white/85 border border-white animate-pulse" />
        </div>
      ) : (
        <>
          {/* 1. RINGKASAN TOTAL PANEN (CRISP iOS METRIC WIDGETS) */}
          <section
            aria-label="Total panen"
            className="grid grid-cols-2 gap-3.5"
          >
            {/* Total Maggot */}
            <div className="group ios-metric-card rounded-[26px] p-4 sm:p-5 min-h-[128px] sm:min-h-[140px] flex flex-col justify-between">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-8 -bottom-10 w-36 h-36 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle, rgba(196, 235, 208, 0.58) 0%, rgba(255,255,255,0) 70%)",
                }}
              />
              <MaggotCardArt className="pointer-events-none select-none absolute -right-0.5 -bottom-0.5 w-[88px] h-[88px] sm:w-[112px] sm:h-[112px] transition-transform duration-500 ease-[cubic-bezier(0.34,1.38,0.64,1)] group-hover:scale-105" />

              <p className="relative z-10 text-sm sm:text-[15px] font-bold text-[#3D5748] leading-tight">
                Maggot
              </p>

              <p className="relative z-10 text-[30px] sm:text-[36px] font-extrabold text-[#12542D] tracking-[-0.035em] tabular-nums leading-none whitespace-nowrap mt-2">
                {totalMaggotParts.num}
                {totalMaggotParts.unit && (
                  <span className="text-base sm:text-xl font-bold text-[#4B755B] ml-1">
                    {totalMaggotParts.unit}
                  </span>
                )}
              </p>
            </div>

            {/* Total Kasgot */}
            <div className="group ios-metric-card rounded-[26px] p-4 sm:p-5 min-h-[128px] sm:min-h-[140px] flex flex-col justify-between">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-8 -bottom-10 w-36 h-36 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle, rgba(251, 224, 168, 0.56) 0%, rgba(255,255,255,0) 70%)",
                }}
              />
              <KasgotCardArt className="pointer-events-none select-none absolute -right-0.5 -bottom-0.5 w-[88px] h-[88px] sm:w-[112px] sm:h-[112px] transition-transform duration-500 ease-[cubic-bezier(0.34,1.38,0.64,1)] group-hover:scale-105" />

              <p className="relative z-10 text-sm sm:text-[15px] font-bold text-[#3D5748] leading-tight">
                Kasgot
              </p>

              <p className="relative z-10 text-[30px] sm:text-[36px] font-extrabold text-[#8E410C] tracking-[-0.035em] tabular-nums leading-none whitespace-nowrap mt-2">
                {totalKasgotParts.num}
                {totalKasgotParts.unit && (
                  <span className="text-base sm:text-xl font-bold text-[#A56A36] ml-1">
                    {totalKasgotParts.unit}
                  </span>
                )}
              </p>
            </div>
          </section>

          {/* 2. CATAT PANEN */}
          <section
            aria-label="Catat panen"
            className="ios-card rounded-[28px] p-5 space-y-4"
          >
            <h2 className="text-xl font-extrabold tracking-[-0.025em] text-[#0F2418]">
              Catat Panen
            </h2>

            {activeBoxes.length === 0 ? (
              <div className="rounded-[20px] bg-[#F6FAF7] border border-dashed border-[#C5D8CC] py-8 text-center">
                <p className="text-base font-semibold text-[#5D7366]">
                  Belum ada boks isi
                </p>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="space-y-4"
              >
                {formError && (
                  <p className="rounded-[16px] bg-[#FEF2F0] border border-[#F5BDB6] px-4 py-3 text-sm font-bold text-[#B42318]">
                    {formError}
                  </p>
                )}

                {/* Custom Box Selector */}
                <div ref={boxMenuRef} className="space-y-1.5 relative">
                  <span className="block text-sm font-bold text-[#2F473A]">
                    Boks
                  </span>

                  <button
                    type="button"
                    aria-expanded={isBoxMenuOpen}
                    onClick={() => setIsBoxMenuOpen((prev) => !prev)}
                    className="ios-press w-full min-h-[54px] px-4 rounded-[18px] bg-[#F6FAF7] border border-[#CFE0D5] flex items-center justify-between gap-2 hover:border-[#7AC094] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E6B3A]/30 focus-visible:border-[#1E6B3A] cursor-pointer"
                  >
                    {selectedBox?.active_batch ? (
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="text-base font-extrabold text-[#0F2418] truncate">
                          {selectedBox.name}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums shrink-0 ${
                            selectedBox.active_batch.phase ===
                              "harvest_ready" ||
                            selectedBox.active_batch.phase === "overdue"
                              ? "bg-[#DBEAFE] text-[#1D4ED8]"
                              : "bg-[#E2F2E6] text-[#1D6A39]"
                          }`}
                        >
                          H+{selectedBox.active_batch.age_days}
                        </span>
                        {(selectedBox.active_batch.phase === "harvest_ready" ||
                          selectedBox.active_batch.phase === "overdue") && (
                          <span className="text-xs font-extrabold text-[#1D4ED8] shrink-0">
                            Siap Panen
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-base font-semibold text-[#5D7366]">
                        Pilih boks
                      </span>
                    )}
                    <ChevronDown
                      className={`w-5 h-5 text-[#567062] shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)] ${
                        isBoxMenuOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isBoxMenuOpen && (
                    <div className="animate-popover-spring absolute z-20 left-0 right-0 mt-1.5 rounded-[22px] bg-white/96 backdrop-blur-xl border border-[#CFE0D5] shadow-[0_18px_40px_-10px_rgba(14,40,24,0.2)] overflow-hidden">
                      <ul
                        role="listbox"
                        aria-label="Pilih boks"
                        className="max-h-60 overflow-y-auto p-1.5 space-y-0.5"
                      >
                        {activeBoxes.map((box) => {
                          const b = box.active_batch!;
                          const isReady =
                            b.phase === "harvest_ready" ||
                            b.phase === "overdue";
                          const isSelected =
                            String(b.batch_id) === effectiveBatchId;
                          return (
                            <li key={b.batch_id}>
                              <button
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => {
                                  setSelectedBatchId(String(b.batch_id));
                                  setIsBoxMenuOpen(false);
                                }}
                                className={`w-full px-3.5 py-2.5 rounded-[14px] flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                                  isSelected
                                    ? "bg-[#E6F4EB]"
                                    : "hover:bg-[#F5F9F6]"
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <span className="text-base font-extrabold text-[#0F2418]">
                                    {box.name}
                                  </span>
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums shrink-0 ${
                                      isReady
                                        ? "bg-[#DBEAFE] text-[#1D4ED8]"
                                        : "bg-[#E2F2E6] text-[#1D6A39]"
                                    }`}
                                  >
                                    H+{b.age_days}
                                  </span>
                                </span>

                                {isReady && (
                                  <span className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-extrabold text-[#1D4ED8] shrink-0">
                                    Siap Panen
                                  </span>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="harvest-maggot-kg"
                      className="block text-sm font-bold text-[#2F473A]"
                    >
                      Maggot
                    </label>
                    <div className="relative">
                      <input
                        id="harvest-maggot-kg"
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0.01"
                        placeholder="0"
                        value={maggotKg}
                        onChange={(e) => setMaggotKg(e.target.value)}
                        required
                        className="w-full min-h-[56px] rounded-[18px] border border-[#CFE0D5] bg-[#F6FAF7] pl-4 pr-12 text-2xl font-extrabold text-[#0F2418] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1E6B3A]/30 focus:border-[#1E6B3A] focus:bg-white transition"
                      />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-[#567062]">
                        kg
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="harvest-kasgot-kg"
                      className="block text-sm font-bold text-[#2F473A]"
                    >
                      Kasgot{" "}
                      <span className="font-medium text-[#768C80]">
                        (opsional)
                      </span>
                    </label>
                    <div className="relative">
                      <input
                        id="harvest-kasgot-kg"
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        placeholder="0"
                        value={kasgotKg}
                        onChange={(e) => setKasgotKg(e.target.value)}
                        className="w-full min-h-[56px] rounded-[18px] border border-[#CFE0D5] bg-[#F6FAF7] pl-4 pr-12 text-2xl font-extrabold text-[#0F2418] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1E6B3A]/30 focus:border-[#1E6B3A] focus:bg-white transition"
                      />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-[#567062]">
                        kg
                      </span>
                    </div>
                  </div>
                </div>

                <DatePickerField
                  id="harvest-date"
                  label="Tanggal"
                  value={harvestDate}
                  onChange={setHarvestDate}
                />

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="ios-press w-full min-h-[54px] rounded-[18px] bg-gradient-to-b from-[#2B7341] to-[#1B532C] hover:from-[#307E48] hover:to-[#1F5E32] text-white text-base font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_8px_20px_-4px_rgba(24,84,42,0.38),inset_0_1px_0_rgba(255,255,255,0.22)] disabled:opacity-50 cursor-pointer"
                >
                  <PackageCheck className="w-5 h-5" aria-hidden="true" />
                  <span>{isSubmitting ? "Menyimpan..." : "Simpan Panen"}</span>
                </button>
              </form>
            )}
          </section>

          {/* 3. RIWAYAT PANEN */}
          {items.length > 0 && (
            <section aria-label="Riwayat panen" className="space-y-3.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <h2 className="text-[24px] sm:text-[26px] font-extrabold tracking-[-0.03em] text-[#0E2417] leading-none">
                  Riwayat
                </h2>
                <span className="ios-glass-pill px-3 py-1 rounded-full text-xs font-bold text-[#435D4E] tabular-nums">
                  {items.length} panen
                </span>
              </div>

              <ul className="space-y-3">
                {items.map((item, idx) => {
                  const isConfirming = confirmDeleteId === item.id;
                  const maggotParts = splitKgParts(item.maggot_kg);
                  const kasgotParts = splitKgParts(item.kasgot_kg);

                  return (
                    <li
                      key={item.id}
                      style={{ animationDelay: `${Math.min(idx, 8) * 44}ms` }}
                      className="ios-metric-card animate-filter-card rounded-[24px] sm:rounded-[26px] p-4 sm:p-4.5 space-y-3.5"
                    >
                      {/* Soft botanical corner ambient light matching global metric cards */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-10 -top-10 w-36 h-36 rounded-full"
                        style={{
                          background:
                            "radial-gradient(circle, rgba(203, 236, 212, 0.42) 0%, rgba(255,255,255,0) 70%)",
                        }}
                      />

                      <div className="relative z-10 flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            aria-hidden="true"
                            className="w-10 h-10 sm:w-11 sm:h-11 rounded-[15px] bg-gradient-to-b from-[#EAF7EE] to-[#D8F0E0] border border-[#C3E5CE]/80 text-[#176536] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_4px_10px_-4px_rgba(23,101,54,0.22)] inline-flex items-center justify-center shrink-0"
                          >
                            <PackageCheck
                              className="w-[19px] h-[19px] sm:w-5 sm:h-5"
                              strokeWidth={2.2}
                            />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[16px] sm:text-[17px] font-extrabold tracking-[-0.02em] text-[#0F2418] truncate leading-tight">
                              {item.box_name}
                            </p>
                            <p className="text-xs sm:text-[13px] font-semibold text-[#5A7264] mt-0.5 [word-spacing:0.15em]">
                              {formatFullDateId(item.harvest_date)}
                            </p>
                          </div>
                        </div>

                        {isConfirming ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="ios-press px-3 py-1.5 rounded-full bg-[#F4F8F5] border border-[#DCE7DF] text-xs font-bold text-[#435D4E] cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => void handleDelete(item.id)}
                              className="ios-press px-3 py-1.5 rounded-full bg-gradient-to-b from-[#E53E30] to-[#C6281C] text-white text-xs font-bold shadow-[0_4px_10px_-2px_rgba(198,40,28,0.35)] cursor-pointer disabled:opacity-50"
                            >
                              Hapus
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label="Hapus panen"
                            className="ios-press w-9 h-9 rounded-full bg-[#F4F8F5] border border-[#E2ECE6] text-[#6C8275] hover:text-[#D92D20] hover:bg-[#FEF2F0] hover:border-[#F5BDB6] inline-flex items-center justify-center cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div
                        className={`relative z-10 grid gap-2.5 ${
                          item.kasgot_kg > 0 ? "grid-cols-2" : "grid-cols-1"
                        }`}
                      >
                        <div className="rounded-[18px] bg-gradient-to-b from-[#F2FAF5] to-[#E7F5EC] border border-[#CCE8D5] px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                          <span className="inline-flex items-center gap-1.5 text-[11.5px] sm:text-xs font-bold text-[#2D6A44]">
                            <span
                              aria-hidden="true"
                              className="w-2 h-2 rounded-full bg-[#228B49] shrink-0"
                            />
                            Maggot
                          </span>
                          <p className="mt-1 text-[20px] sm:text-[22px] font-extrabold tracking-[-0.03em] text-[#12542D] tabular-nums leading-none whitespace-nowrap">
                            {maggotParts.num}
                            {maggotParts.unit && (
                              <span className="text-xs sm:text-[13px] font-bold text-[#4B755B] ml-1">
                                {maggotParts.unit}
                              </span>
                            )}
                          </p>
                        </div>

                        {item.kasgot_kg > 0 && (
                          <div className="rounded-[18px] bg-gradient-to-b from-[#FFFBF0] to-[#FEF4DA] border border-[#F3D998] px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                            <span className="inline-flex items-center gap-1.5 text-[11.5px] sm:text-xs font-bold text-[#9A5316]">
                              <span
                                aria-hidden="true"
                                className="w-2 h-2 rounded-full bg-[#D98218] shrink-0"
                              />
                              Kasgot
                            </span>
                            <p className="mt-1 text-[20px] sm:text-[22px] font-extrabold tracking-[-0.03em] text-[#8E410C] tabular-nums leading-none whitespace-nowrap">
                              {kasgotParts.num}
                              {kasgotParts.unit && (
                                <span className="text-xs sm:text-[13px] font-bold text-[#A56A36] ml-1">
                                  {kasgotParts.unit}
                                </span>
                              )}
                            </p>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
