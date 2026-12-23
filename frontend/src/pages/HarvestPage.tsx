import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  CheckCircle2,
  ChevronDown,
  PackageCheck,
  Sprout,
  Trash2,
  X,
} from "lucide-react";

import { DatePickerField } from "../components/DatePickerField";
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

  return (
    <div className="space-y-5">
      {/* Floating Toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed top-[72px] left-1/2 z-50 w-max max-w-[calc(100vw-2rem)] rounded-full bg-[#145C32] text-white pl-4 pr-2.5 py-2.5 text-sm font-bold flex items-center gap-2.5 shadow-[0_10px_28px_-4px_rgba(16,36,25,0.28)] animate-toast-enter"
        >
          <CheckCircle2
            className="w-4.5 h-4.5 shrink-0 text-[#9BE5B4]"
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
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-[20px] bg-[#FEF1F0] border border-[#F5B7B1] px-4 py-3 flex items-center justify-between gap-3"
        >
          <p className="text-sm font-bold text-[#B42318]">{errorMessage}</p>
          <button
            type="button"
            onClick={() => void reloadData()}
            className="shrink-0 min-h-[38px] px-3.5 rounded-full bg-[#D92D20] hover:bg-[#B42318] text-white text-xs sm:text-sm font-bold transition cursor-pointer"
          >
            Ulangi
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-4" aria-busy="true">
          <div className="h-36 rounded-[28px] bg-[#E5F2E9] animate-pulse" />
          <div className="h-72 rounded-[28px] bg-white border border-[#DCE7DF] animate-pulse" />
        </div>
      ) : (
        <>
          {/* 1. RINGKASAN TOTAL PANEN */}
          <section
            aria-label="Total panen"
            className="rounded-[28px] bg-gradient-to-br from-[#E6F5EA] via-[#EFF9F2] to-[#DFF1E4] border border-[#C5E4CF] p-4 sm:p-5 shadow-[0_6px_24px_-6px_rgba(24,111,61,0.09)]"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[20px] bg-white/95 border border-black/[0.04] p-3.5 sm:p-4 shadow-[0_2px_10px_-2px_rgba(16,36,25,0.06)] flex flex-col gap-2.5">
                <div className="w-10 h-10 rounded-[14px] bg-[#E5F4EA] text-[#186F3D] flex items-center justify-center">
                  <PackageCheck className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-2xl sm:text-3xl font-extrabold text-[#145C32] tracking-tight tabular-nums leading-none">
                    {formatKg(summary?.total_maggot_kg ?? 0)}
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-[#567062]">
                    Maggot
                  </p>
                </div>
              </div>

              <div className="rounded-[20px] bg-white/95 border border-black/[0.04] p-3.5 sm:p-4 shadow-[0_2px_10px_-2px_rgba(16,36,25,0.06)] flex flex-col gap-2.5">
                <div className="w-10 h-10 rounded-[14px] bg-[#FEF3C7] text-[#B45309] flex items-center justify-center">
                  <Sprout className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-2xl sm:text-3xl font-extrabold text-[#92400E] tracking-tight tabular-nums leading-none">
                    {formatKg(summary?.total_kasgot_kg ?? 0)}
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-[#567062]">
                    Kasgot
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 2. CATAT PANEN */}
          <section
            aria-label="Catat panen"
            className="rounded-[28px] bg-white border border-[#DCE7DF] p-4 sm:p-5 space-y-4 shadow-[0_2px_12px_-2px_rgba(16,36,25,0.05)]"
          >
            <h2 className="text-xl font-extrabold tracking-tight text-[#102419]">
              Catat Panen
            </h2>

            {activeBoxes.length === 0 ? (
              <div className="rounded-[20px] bg-[#F7FAF7] border border-dashed border-[#C5D8CC] py-8 text-center">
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
                  <p className="rounded-[16px] bg-[#FEF1F0] border border-[#F5B7B1] px-4 py-3 text-sm font-bold text-[#B42318]">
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
                    className="w-full min-h-[54px] px-4 rounded-[16px] bg-[#F7FAF7] border border-[#C9DDD0] flex items-center justify-between gap-2 hover:border-[#6EB88B] hover:bg-[#F2F8F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#186F3D]/35 focus-visible:border-[#186F3D] transition cursor-pointer"
                  >
                    {selectedBox?.active_batch ? (
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="text-base font-extrabold text-[#102419] truncate">
                          {selectedBox.name}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums shrink-0 ${
                            selectedBox.active_batch.phase ===
                              "harvest_ready" ||
                            selectedBox.active_batch.phase === "overdue"
                              ? "bg-[#EDE8FE] text-[#5B21B6]"
                              : "bg-[#E5F4EA] text-[#186F3D]"
                          }`}
                        >
                          H+{selectedBox.active_batch.age_days}
                        </span>
                        {(selectedBox.active_batch.phase === "harvest_ready" ||
                          selectedBox.active_batch.phase === "overdue") && (
                          <span className="text-xs font-extrabold text-[#5B21B6] shrink-0">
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
                      className={`w-5 h-5 text-[#567062] shrink-0 transition-transform duration-150 ${
                        isBoxMenuOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isBoxMenuOpen && (
                    <div className="absolute z-20 left-0 right-0 mt-1.5 rounded-[20px] bg-white border border-[#C9DDD0] shadow-[0_14px_34px_-8px_rgba(16,36,25,0.18)] overflow-hidden">
                      <ul
                        role="listbox"
                        aria-label="Pilih boks"
                        className="max-h-60 overflow-y-auto p-1 space-y-0.5"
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
                                    ? "bg-[#EBF7EF]"
                                    : "hover:bg-[#F5F9F6]"
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <span className="text-base font-extrabold text-[#102419]">
                                    {box.name}
                                  </span>
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums shrink-0 ${
                                      isReady
                                        ? "bg-[#EDE8FE] text-[#5B21B6]"
                                        : "bg-[#E5F4EA] text-[#186F3D]"
                                    }`}
                                  >
                                    H+{b.age_days}
                                  </span>
                                </span>

                                {isReady && (
                                  <span className="px-2.5 py-0.5 rounded-full bg-[#F8F5FF] border border-[#DDD4FC] text-xs font-extrabold text-[#5B21B6] shrink-0">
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
                        className="w-full min-h-[56px] rounded-[16px] border border-[#C9DDD0] bg-[#F7FAF7] pl-4 pr-12 text-2xl font-extrabold text-[#102419] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#186F3D]/35 focus:border-[#186F3D] focus:bg-white transition"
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
                        className="w-full min-h-[56px] rounded-[16px] border border-[#C9DDD0] bg-[#F7FAF7] pl-4 pr-12 text-2xl font-extrabold text-[#102419] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#186F3D]/35 focus:border-[#186F3D] focus:bg-white transition"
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
                  className="w-full min-h-[54px] rounded-[16px] bg-[#186F3D] text-white text-base font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_3px_12px_rgba(24,111,61,0.24)] hover:bg-[#135A31] active:scale-[0.99] transition disabled:opacity-50 cursor-pointer"
                >
                  <PackageCheck className="w-5 h-5" aria-hidden="true" />
                  <span>{isSubmitting ? "Menyimpan..." : "Simpan Panen"}</span>
                </button>
              </form>
            )}
          </section>

          {/* 3. RIWAYAT PANEN */}
          {items.length > 0 && (
            <section
              aria-label="Riwayat panen"
              className="rounded-[28px] bg-white border border-[#DCE7DF] p-4 sm:p-5 space-y-3.5 shadow-[0_2px_12px_-2px_rgba(16,36,25,0.05)]"
            >
              <h2 className="text-lg font-extrabold tracking-tight text-[#102419]">
                Riwayat
              </h2>

              <ul className="space-y-2.5">
                {items.map((item) => {
                  const isConfirming = confirmDeleteId === item.id;
                  return (
                    <li
                      key={item.id}
                      className="rounded-[20px] bg-[#F7FAF7] border border-[#E2ECE6] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-base font-extrabold text-[#102419] truncate leading-snug">
                            {item.box_name}
                          </p>
                          <p className="text-xs sm:text-sm font-semibold text-[#567062] [word-spacing:0.2em]">
                            {formatFullDateId(item.harvest_date)}
                          </p>
                        </div>

                        {isConfirming ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1 rounded-full bg-white border border-[#DCE7DF] text-xs font-bold text-[#465E50] cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => void handleDelete(item.id)}
                              className="px-2.5 py-1 rounded-full bg-[#D92D20] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              Hapus
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label="Hapus panen"
                            className="w-8 h-8 rounded-full text-[#7C9185] hover:text-[#D92D20] hover:bg-[#FEF1F0] inline-flex items-center justify-center transition cursor-pointer shrink-0 -mt-0.5 -mr-0.5"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div
                        className={`grid gap-2 ${
                          item.kasgot_kg > 0 ? "grid-cols-2" : "grid-cols-1"
                        }`}
                      >
                        <div className="rounded-[12px] bg-[#E5F4EA] border border-[#C3E5CE] px-3 py-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#1E6B3E]">
                            Maggot
                          </span>
                          <span className="text-sm sm:text-base font-extrabold text-[#145C32] tabular-nums whitespace-nowrap">
                            {formatKg(item.maggot_kg)}
                          </span>
                        </div>

                        {item.kasgot_kg > 0 && (
                          <div className="rounded-[12px] bg-[#FEF3C7]/75 border border-[#F2CF78] px-3 py-2 flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#9A4E12]">
                              Kasgot
                            </span>
                            <span className="text-sm sm:text-base font-extrabold text-[#78350F] tabular-nums whitespace-nowrap">
                              {formatKg(item.kasgot_kg)}
                            </span>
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
