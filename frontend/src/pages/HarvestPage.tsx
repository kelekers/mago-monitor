import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  CheckCircle2,
  ChevronDown,
  PackageCheck,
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
  const [maggotKg, setMaggotKg] = useState("");
  const [kasgotKg, setKasgotKg] = useState("");
  const [harvestDate, setHarvestDate] = useState(getTodayWibIso);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Delete confirm
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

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

      {errorMessage && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FEE7E5] border border-[#F7B2AC] px-4 py-3 flex items-center justify-between gap-3"
        >
          <p className="text-sm font-bold text-[#991B1B]">{errorMessage}</p>
          <button
            type="button"
            onClick={() => void reloadData()}
            className="shrink-0 min-h-[40px] px-3.5 rounded-xl bg-[#DC2626] text-white text-sm font-bold cursor-pointer"
          >
            Ulangi
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-4" aria-busy="true">
          <div className="h-32 rounded-3xl bg-[#E4F4E8] animate-pulse" />
          <div className="h-64 rounded-3xl bg-white border border-[#DCEAE0] animate-pulse" />
        </div>
      ) : (
        <>
          {/* 1. RINGKASAN TOTAL PANEN */}
          <section
            aria-label="Total panen"
            className="rounded-3xl bg-gradient-to-br from-[#E4F5E8] via-[#ECF8EE] to-[#DDF1E3] border border-[#C3E5CE] p-4 shadow-[0_3px_14px_rgba(25,94,52,0.06)]"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-white p-3.5 shadow-xs">
                <p className="text-sm font-bold text-[#496354]">Maggot</p>
                <p className="text-2xl sm:text-3xl font-extrabold text-[#15693A] tabular-nums mt-1 leading-none">
                  {formatKg(summary?.total_maggot_kg ?? 0)}
                </p>
              </div>
              <div className="rounded-2xl bg-white p-3.5 shadow-xs">
                <p className="text-sm font-bold text-[#496354]">Kasgot</p>
                <p className="text-2xl sm:text-3xl font-extrabold text-[#92400E] tabular-nums mt-1 leading-none">
                  {formatKg(summary?.total_kasgot_kg ?? 0)}
                </p>
              </div>
            </div>
          </section>

          {/* 2. CATAT PANEN */}
          <section
            aria-label="Catat panen"
            className="rounded-3xl bg-white border border-[#DCEAE0] p-4 sm:p-5 space-y-4 shadow-[0_2px_10px_rgba(20,41,30,0.03)]"
          >
            <h2 className="text-xl font-extrabold text-[#123321]">
              Catat Panen
            </h2>

            {activeBoxes.length === 0 ? (
              <p className="text-base font-bold text-[#5A7265] py-3 text-center">
                Belum ada boks isi
              </p>
            ) : (
              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="space-y-4"
              >
                {formError && (
                  <p className="rounded-2xl bg-[#FEE7E5] border border-[#F7B2AC] px-4 py-3 text-sm font-bold text-[#B91C1C]">
                    {formError}
                  </p>
                )}

                {/* Custom Box Selector: distinct styling for Name vs H+ vs Siap Panen */}
                <div className="space-y-1.5 relative">
                  <span className="block text-base font-extrabold text-[#14291E]">
                    Boks
                  </span>

                  <button
                    type="button"
                    aria-expanded={isBoxMenuOpen}
                    onClick={() => setIsBoxMenuOpen((prev) => !prev)}
                    className="w-full min-h-[54px] px-4 rounded-2xl bg-[#F6FAF4] border border-[#C6DFD1] flex items-center justify-between gap-2 hover:border-[#62B87F] focus:outline-none focus:ring-2 focus:ring-[#1F8449] transition cursor-pointer"
                  >
                    {selectedBox?.active_batch ? (
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="text-base font-extrabold text-[#123321] truncate">
                          {selectedBox.name}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-lg text-sm font-bold tabular-nums shrink-0 ${
                            selectedBox.active_batch.phase === "harvest_ready" ||
                            selectedBox.active_batch.phase === "overdue"
                              ? "bg-[#EDE9FE] text-[#5B21B6]"
                              : "bg-[#E2F5E8] text-[#17693A]"
                          }`}
                        >
                          H+{selectedBox.active_batch.age_days}
                        </span>
                        {(selectedBox.active_batch.phase === "harvest_ready" ||
                          selectedBox.active_batch.phase === "overdue") && (
                          <span className="text-sm font-bold text-[#5B21B6] shrink-0">
                            Siap Panen
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-base font-bold text-[#5A7265]">
                        Pilih boks
                      </span>
                    )}
                    <ChevronDown
                      className={`w-5 h-5 text-[#4B6656] shrink-0 transition-transform ${
                        isBoxMenuOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isBoxMenuOpen && (
                    <ul
                      role="listbox"
                      aria-label="Pilih boks"
                      className="absolute z-20 left-0 right-0 mt-1 rounded-2xl bg-white border border-[#C6DFD1] shadow-lg overflow-hidden max-h-60 overflow-y-auto divide-y divide-[#EEF4F0]"
                    >
                      {activeBoxes.map((box) => {
                        const b = box.active_batch!;
                        const isReady =
                          b.phase === "harvest_ready" || b.phase === "overdue";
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
                              className={`w-full px-4 py-3 flex items-center justify-between gap-2 text-left transition cursor-pointer ${
                                isSelected
                                  ? "bg-[#EBF7EF]"
                                  : "hover:bg-[#F6FAF4]"
                              }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <span className="text-base font-extrabold text-[#123321]">
                                  {box.name}
                                </span>
                                <span
                                  className={`px-2.5 py-0.5 rounded-lg text-sm font-bold tabular-nums shrink-0 ${
                                    isReady
                                      ? "bg-[#EDE9FE] text-[#5B21B6]"
                                      : "bg-[#E2F5E8] text-[#17693A]"
                                  }`}
                                >
                                  H+{b.age_days}
                                </span>
                              </span>

                              {isReady && (
                                <span className="text-sm font-bold text-[#5B21B6] shrink-0">
                                  Siap Panen
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="harvest-maggot-kg"
                      className="block text-base font-extrabold text-[#14291E]"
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
                        className="w-full min-h-[56px] rounded-2xl border border-[#C6DFD1] bg-[#F6FAF4] pl-4 pr-12 text-2xl font-extrabold text-[#123321] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                      />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-base font-extrabold text-[#4B6656]">
                        kg
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="harvest-kasgot-kg"
                      className="block text-base font-extrabold text-[#4B6656]"
                    >
                      Kasgot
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
                        className="w-full min-h-[56px] rounded-2xl border border-[#C6DFD1] bg-[#F6FAF4] pl-4 pr-12 text-2xl font-extrabold text-[#123321] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                      />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-base font-extrabold text-[#4B6656]">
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
                  className="w-full min-h-[54px] rounded-2xl bg-[#1F8449] text-white text-base font-extrabold inline-flex items-center justify-center gap-2 hover:bg-[#196E3C] active:scale-[0.99] transition disabled:opacity-50 cursor-pointer"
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
              className="rounded-3xl bg-white border border-[#DCEAE0] p-4 sm:p-5 space-y-3 shadow-[0_2px_10px_rgba(20,41,30,0.03)]"
            >
              <h2 className="text-lg font-extrabold text-[#123321]">Riwayat</h2>

              <ul className="space-y-2">
                {items.map((item) => {
                  const isConfirming = confirmDeleteId === item.id;
                  return (
                    <li
                      key={item.id}
                      className="rounded-2xl bg-[#F6FAF4] border border-[#E2EDE5] px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-base font-extrabold text-[#123321] truncate">
                          {item.box_name}
                        </p>
                        <p className="text-sm font-bold text-[#4B6656] [word-spacing:0.25em]">
                          {formatFullDateId(item.harvest_date)}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <p className="text-base font-extrabold text-[#15693A] tabular-nums">
                            Maggot {formatKg(item.maggot_kg)}
                          </p>
                          {item.kasgot_kg > 0 && (
                            <p className="text-sm font-bold text-[#92400E] tabular-nums">
                              Kasgot {formatKg(item.kasgot_kg)}
                            </p>
                          )}
                        </div>

                        {isConfirming ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-3 py-1.5 rounded-xl bg-white text-sm font-bold text-[#4B6656] cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => void handleDelete(item.id)}
                              className="px-3 py-1.5 rounded-xl bg-[#DC2626] text-white text-sm font-extrabold cursor-pointer disabled:opacity-50"
                            >
                              Hapus
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label="Hapus panen"
                            className="w-9 h-9 rounded-xl text-[#7A9184] hover:text-[#DC2626] hover:bg-[#FEE7E5] inline-flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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
