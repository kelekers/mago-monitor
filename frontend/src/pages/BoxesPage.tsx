import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Bell,
  Box,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  PackageCheck,
  Pencil,
  Play,
  Plus,
  Power,
  RotateCcw,
  School,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  Trash2,
  Users,
  X,
} from "lucide-react";

import {
  ApiError,
  createBox,
  createPicket,
  deletePicket,
  getBoxes,
  getPickets,
  getReminders,
  getTodayPickets,
  startBatch,
  updateBatch,
  updateBox,
  updatePicket,
} from "../lib/api";
import type {
  BatchPhase,
  BoxResponse,
  DayOfWeek,
  PicketResponse,
  PicketTodayResponse,
  ReminderItem,
  ShiftType,
} from "../types/api";

export type BoxesSubTab = "boxes" | "pickets";

type BoxStatusFilter = "all" | "active_batch" | "empty" | "harvest_ready";
type ShiftFilter = "all" | ShiftType;

interface BoxesPageProps {
  refreshSignal: number;
  initialSubTab?: BoxesSubTab;
  onRefreshingChange: (refreshing: boolean) => void;
}

const DAYS_OF_WEEK: DayOfWeek[] = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
  "Minggu",
];

function getTodayWibIso(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

function formatDateId(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

function getPhaseStyle(phase: BatchPhase) {
  switch (phase) {
    case "overdue":
      return {
        label: "Lewat Panen (>H21)",
        badgeClass: "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]",
        barClass: "bg-[#DC2626]",
        cardBorder: "border-[#FCA5A5]",
        reminderBoxClass: "bg-[#FEF2F2] border-[#FECACA] text-[#7F1D1D]",
      };
    case "harvest_ready":
      return {
        label: "Siap Panen (H18-21)",
        badgeClass: "bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]",
        barClass: "bg-[#D97706]",
        cardBorder: "border-[#FCD34D]",
        reminderBoxClass: "bg-[#FFFBEB] border-[#FDE68A] text-[#78350F]",
      };
    case "feeding":
      return {
        label: "Pembesaran (H5-17)",
        badgeClass: "bg-[#EAF3EE] text-[#1F6E43] border-[#BFE0CD]",
        barClass: "bg-[#2E8B57]",
        cardBorder: "border-[#C6DFD1]",
        reminderBoxClass: "bg-[#F8FAF9] border-[#D6E4DC] text-[#1A241E]",
      };
    case "hatchery":
    default:
      return {
        label: "Penetasan (H1-4)",
        badgeClass: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
        barClass: "bg-[#2563EB]",
        cardBorder: "border-[#D6E4DC]",
        reminderBoxClass: "bg-[#F8FAF9] border-[#D6E4DC] text-[#1A241E]",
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
        label: "Panen",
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

function suggestNextBoxNumber(boxes: BoxResponse[]): number {
  let maxNum = boxes.length;
  for (const box of boxes) {
    const match = box.code.match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return maxNum + 1;
}

export function BoxesPage({
  refreshSignal,
  initialSubTab = "boxes",
  onRefreshingChange,
}: BoxesPageProps) {
  const [subTab, setSubTab] = useState<BoxesSubTab>(initialSubTab);

  // Sync subTab if parent explicitly switches it
  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Data state
  const [boxes, setBoxes] = useState<BoxResponse[]>([]);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [pickets, setPickets] = useState<PicketResponse[]>([]);
  const [todayPickets, setTodayPickets] = useState<PicketTodayResponse | null>(
    null,
  );

  // Loading & feedback state
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Box filters
  const [statusFilter, setStatusFilter] = useState<BoxStatusFilter>("all");
  const [rackFilter, setRackFilter] = useState<string>("all");
  const [includeInactive, setIncludeInactive] = useState(false);
  const [remindersExpanded, setRemindersExpanded] = useState(false);

  // Picket filters
  const [shiftFilter, setShiftFilter] = useState<ShiftFilter>("all");

  // Modal: Add Box
  const [showAddBoxModal, setShowAddBoxModal] = useState(false);
  const [addBoxCode, setAddBoxCode] = useState("");
  const [addBoxName, setAddBoxName] = useState("");
  const [addBoxRack, setAddBoxRack] = useState("");
  const [isSubmittingBox, setIsSubmittingBox] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Modal: Edit Box
  const [editingBox, setEditingBox] = useState<BoxResponse | null>(null);
  const [editBoxName, setEditBoxName] = useState("");
  const [editBoxRack, setEditBoxRack] = useState("");
  const [editBoxActive, setEditBoxActive] = useState(true);

  // Modal: Start Batch
  const [startingBatchBox, setStartingBatchBox] = useState<BoxResponse | null>(
    null,
  );
  const [batchStartDate, setBatchStartDate] = useState(getTodayWibIso);
  const [batchEggGram, setBatchEggGram] = useState("3");
  const [batchNotes, setBatchNotes] = useState("");
  const [isSubmittingBatch, setIsSubmittingBatch] = useState(false);

  // Modal: Harvest Batch
  const [harvestingBox, setHarvestingBox] = useState<BoxResponse | null>(null);
  const [harvestDate, setHarvestDate] = useState(getTodayWibIso);
  const [harvestNotes, setHarvestNotes] = useState("");

  // Modal: Manage Batch (edit notes / cancel)
  const [managingBox, setManagingBox] = useState<BoxResponse | null>(null);
  const [manageNotes, setManageNotes] = useState("");
  const [confirmCancelBatch, setConfirmCancelBatch] = useState(false);

  // Modal: Add/Edit Picket
  const [showPicketModal, setShowPicketModal] = useState(false);
  const [editingPicket, setEditingPicket] = useState<PicketResponse | null>(
    null,
  );
  const [picketDay, setPicketDay] = useState<DayOfWeek>("Senin");
  const [picketName, setPicketName] = useState("");
  const [picketShift, setPicketShift] = useState<ShiftType>("sekolah");
  const [isSubmittingPicket, setIsSubmittingPicket] = useState(false);

  // Modal: Confirm Delete Picket
  const [deletingPicket, setDeletingPicket] = useState<PicketResponse | null>(
    null,
  );

  // Quick busy state for inline reactivate
  const [reactivatingBoxId, setReactivatingBoxId] = useState<number | null>(
    null,
  );

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const fetchData = useCallback(async () => {
    onRefreshingChange(true);
    try {
      const [boxesRes, remindersRes, picketsRes, todayPicketsRes] =
        await Promise.all([
          getBoxes(includeInactive),
          getReminders(),
          getPickets({ includeInactive: false }),
          getTodayPickets(),
        ]);

      setBoxes(boxesRes);
      setReminders(remindersRes);
      setPickets(picketsRes);
      setTodayPickets(todayPicketsRes);
      setErrorMessage(null);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Gagal memuat data boks dan jadwal piket.";
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
      onRefreshingChange(false);
    }
  }, [includeInactive, onRefreshingChange]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (refreshSignal > 0) {
      void fetchData();
    }
  }, [refreshSignal, fetchData]);

  // Dynamic rack groups built from API boxes
  const rackGroups = useMemo(() => {
    const unique = new Set<string>();
    for (const b of boxes) {
      if (b.rack_group.trim()) {
        unique.add(b.rack_group.trim());
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, "id"));
  }, [boxes]);

  // Reset rackFilter if selected rack no longer exists
  useEffect(() => {
    if (rackFilter !== "all" && !rackGroups.includes(rackFilter)) {
      setRackFilter("all");
    }
  }, [rackFilter, rackGroups]);

  // Dynamic summary stats (only counting active boxes)
  const summary = useMemo(() => {
    const activeBoxes = boxes.filter((b) => b.is_active);
    const withBatch = activeBoxes.filter((b) => b.active_batch !== null);
    const empty = activeBoxes.filter((b) => b.active_batch === null);
    const readyHarvest = withBatch.filter(
      (b) =>
        b.active_batch?.phase === "harvest_ready" ||
        b.active_batch?.phase === "overdue",
    );
    return {
      totalActive: activeBoxes.length,
      withBatch: withBatch.length,
      empty: empty.length,
      readyHarvest: readyHarvest.length,
    };
  }, [boxes]);

  // Filtered boxes
  const filteredBoxes = useMemo(() => {
    return boxes.filter((box) => {
      if (rackFilter !== "all" && box.rack_group !== rackFilter) {
        return false;
      }
      if (statusFilter === "active_batch") {
        return box.is_active && box.active_batch !== null;
      }
      if (statusFilter === "empty") {
        return box.is_active && box.active_batch === null;
      }
      if (statusFilter === "harvest_ready") {
        return (
          box.is_active &&
          (box.active_batch?.phase === "harvest_ready" ||
            box.active_batch?.phase === "overdue")
        );
      }
      return true;
    });
  }, [boxes, rackFilter, statusFilter]);

  // Filtered pickets grouped by day (Senin - Minggu)
  const filteredPickets = useMemo(() => {
    if (shiftFilter === "all") return pickets;
    return pickets.filter((p) => p.shift_type === shiftFilter);
  }, [pickets, shiftFilter]);

  const picketsByDay = useMemo(() => {
    return DAYS_OF_WEEK.map((day) => ({
      day,
      items: filteredPickets.filter((p) => p.day_of_week === day),
    }));
  }, [filteredPickets]);

  // Handlers: Add Box
  const openAddBoxModal = () => {
    const nextNum = suggestNextBoxNumber(boxes);
    const padded = String(nextNum).padStart(2, "0");
    setAddBoxCode(`BOX-${padded}`);
    setAddBoxName(`Boks ${nextNum}`);
    setAddBoxRack(rackGroups[rackGroups.length - 1] ?? "Rak A");
    setModalError(null);
    setShowAddBoxModal(true);
  };

  const handleCreateBox = async (e: FormEvent) => {
    e.preventDefault();
    setModalError(null);
    const code = addBoxCode.trim();
    const name = addBoxName.trim();
    const rack = addBoxRack.trim();
    if (!code || !name || !rack) {
      setModalError("Kode boks, nama boks, dan grup rak wajib diisi.");
      return;
    }

    setIsSubmittingBox(true);
    try {
      const created = await createBox({
        code,
        name,
        rack_group: rack,
      });
      setShowAddBoxModal(false);
      showToast(`Boks ${created.code} (${created.name}) berhasil ditambahkan.`);
      await fetchData();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : "Gagal menambahkan boks baru.",
      );
    } finally {
      setIsSubmittingBox(false);
    }
  };

  // Handlers: Edit Box
  const openEditBoxModal = (box: BoxResponse) => {
    setEditingBox(box);
    setEditBoxName(box.name);
    setEditBoxRack(box.rack_group);
    setEditBoxActive(box.is_active);
    setModalError(null);
  };

  const handleUpdateBox = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingBox) return;
    setModalError(null);
    const name = editBoxName.trim();
    const rack = editBoxRack.trim();
    if (!name || !rack) {
      setModalError("Nama boks dan grup rak tidak boleh kosong.");
      return;
    }

    setIsSubmittingBox(true);
    try {
      const updated = await updateBox(editingBox.id, {
        name,
        rack_group: rack,
        is_active: editBoxActive,
      });
      setEditingBox(null);
      showToast(`Boks ${updated.code} berhasil diperbarui.`);
      await fetchData();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : "Gagal memperbarui data boks.",
      );
    } finally {
      setIsSubmittingBox(false);
    }
  };

  const handleQuickReactivateBox = async (box: BoxResponse) => {
    setReactivatingBoxId(box.id);
    try {
      await updateBox(box.id, { is_active: true });
      showToast(`Boks ${box.code} diaktifkan kembali.`);
      await fetchData();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Gagal mengaktifkan boks kembali.",
      );
    } finally {
      setReactivatingBoxId(null);
    }
  };

  // Handlers: Start Batch
  const openStartBatchModal = (box: BoxResponse) => {
    setStartingBatchBox(box);
    setBatchStartDate(getTodayWibIso());
    setBatchEggGram("3");
    setBatchNotes("");
    setModalError(null);
  };

  const handleStartBatch = async (e: FormEvent) => {
    e.preventDefault();
    if (!startingBatchBox) return;
    setModalError(null);

    const parsedEgg =
      batchEggGram.trim() === "" ? null : Number(batchEggGram.replace(",", "."));
    if (parsedEgg !== null && (Number.isNaN(parsedEgg) || parsedEgg < 0)) {
      setModalError("Jumlah telur harus berupa angka 0 atau lebih.");
      return;
    }

    setIsSubmittingBatch(true);
    try {
      await startBatch({
        box_id: startingBatchBox.id,
        start_date: batchStartDate || getTodayWibIso(),
        egg_gram: parsedEgg,
        notes: batchNotes.trim() || null,
      });
      const code = startingBatchBox.code;
      setStartingBatchBox(null);
      showToast(`Batch baru dimulai pada ${code}.`);
      await fetchData();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : "Gagal memulai batch baru.",
      );
    } finally {
      setIsSubmittingBatch(false);
    }
  };

  // Handlers: Harvest Batch
  const openHarvestModal = (box: BoxResponse) => {
    setHarvestingBox(box);
    setHarvestDate(getTodayWibIso());
    setHarvestNotes(box.active_batch?.notes ?? "");
    setModalError(null);
  };

  const handleConfirmHarvest = async (e: FormEvent) => {
    e.preventDefault();
    if (!harvestingBox?.active_batch) return;
    setModalError(null);

    setIsSubmittingBatch(true);
    try {
      await updateBatch(harvestingBox.active_batch.batch_id, {
        status: "harvested",
        harvest_date: harvestDate || getTodayWibIso(),
        notes: harvestNotes.trim() || null,
      });
      const code = harvestingBox.code;
      setHarvestingBox(null);
      showToast(`Batch di ${code} ditandai selesai panen.`);
      await fetchData();
    } catch (err) {
      setModalError(
        err instanceof ApiError
          ? err.message
          : "Gagal menandai panen batch.",
      );
    } finally {
      setIsSubmittingBatch(false);
    }
  };

  // Handlers: Manage Batch (edit notes / cancel)
  const openManageBatchModal = (box: BoxResponse) => {
    setManagingBox(box);
    setManageNotes(box.active_batch?.notes ?? "");
    setConfirmCancelBatch(false);
    setModalError(null);
  };

  const handleSaveBatchNotes = async (e: FormEvent) => {
    e.preventDefault();
    if (!managingBox?.active_batch) return;
    setModalError(null);

    setIsSubmittingBatch(true);
    try {
      await updateBatch(managingBox.active_batch.batch_id, {
        notes: manageNotes.trim(),
      });
      const code = managingBox.code;
      setManagingBox(null);
      showToast(`Catatan batch ${code} disimpan.`);
      await fetchData();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : "Gagal menyimpan catatan batch.",
      );
    } finally {
      setIsSubmittingBatch(false);
    }
  };

  const handleCancelBatch = async () => {
    if (!managingBox?.active_batch) return;
    setModalError(null);

    setIsSubmittingBatch(true);
    try {
      await updateBatch(managingBox.active_batch.batch_id, {
        status: "cancelled",
        notes: manageNotes.trim() || null,
      });
      const code = managingBox.code;
      setManagingBox(null);
      showToast(`Batch aktif di ${code} dibatalkan.`);
      await fetchData();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : "Gagal membatalkan batch.",
      );
    } finally {
      setIsSubmittingBatch(false);
    }
  };

  // Handlers: Picket Add/Edit/Delete
  const openAddPicketModal = (defaultDay?: DayOfWeek) => {
    setEditingPicket(null);
    setPicketDay(defaultDay ?? todayPickets?.day_of_week ?? "Senin");
    setPicketName("");
    setPicketShift("sekolah");
    setModalError(null);
    setShowPicketModal(true);
  };

  const openEditPicketModal = (picket: PicketResponse) => {
    setEditingPicket(picket);
    setPicketDay(picket.day_of_week);
    setPicketName(picket.pic_name);
    setPicketShift(picket.shift_type);
    setModalError(null);
    setShowPicketModal(true);
  };

  const handleSubmitPicket = async (e: FormEvent) => {
    e.preventDefault();
    setModalError(null);
    const trimmedName = picketName.trim();
    if (!trimmedName) {
      setModalError("Nama petugas piket wajib diisi.");
      return;
    }

    setIsSubmittingPicket(true);
    try {
      if (editingPicket) {
        await updatePicket(editingPicket.id, {
          day_of_week: picketDay,
          pic_name: trimmedName,
          shift_type: picketShift,
        });
        showToast(`Jadwal piket ${trimmedName} diperbarui.`);
      } else {
        await createPicket({
          day_of_week: picketDay,
          pic_name: trimmedName,
          shift_type: picketShift,
        });
        showToast(`Petugas ${trimmedName} ditambahkan ke jadwal ${picketDay}.`);
      }
      setShowPicketModal(false);
      await fetchData();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : "Gagal menyimpan jadwal piket.",
      );
    } finally {
      setIsSubmittingPicket(false);
    }
  };

  const handleConfirmDeletePicket = async () => {
    if (!deletingPicket) return;
    setIsSubmittingPicket(true);
    setModalError(null);
    try {
      await deletePicket(deletingPicket.id);
      const removedName = deletingPicket.pic_name;
      setDeletingPicket(null);
      showToast(`Jadwal piket ${removedName} dihapus.`);
      await fetchData();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : "Gagal menghapus jadwal piket.",
      );
    } finally {
      setIsSubmittingPicket(false);
    }
  };

  const visibleReminders = remindersExpanded
    ? reminders
    : reminders.slice(0, 2);

  return (
    <div className="space-y-4">
      {/* Top 2 Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Sub menu manajemen boks"
        className="grid grid-cols-2 p-1 rounded-2xl bg-[#EAF3EE] border border-[#C6DFD1]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "boxes"}
          onClick={() => setSubTab("boxes")}
          className={`min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
            subTab === "boxes"
              ? "bg-[#1F6E43] text-white shadow-xs"
              : "text-[#1F6E43] hover:bg-[#DCECE3]"
          }`}
        >
          <Box className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Daftar Boks & Siklus</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "pickets"}
          onClick={() => setSubTab("pickets")}
          className={`min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
            subTab === "pickets"
              ? "bg-[#1F6E43] text-white shadow-xs"
              : "text-[#1F6E43] hover:bg-[#DCECE3]"
          }`}
        >
          <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Jadwal Piket Harian</span>
        </button>
      </div>

      {/* Toast feedback */}
      {toastMessage && (
        <div
          role="status"
          className="rounded-xl bg-[#1F6E43] text-white px-4 py-3 text-sm font-semibold flex items-center justify-between gap-2 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Tutup notifikasi"
            className="p-1 hover:bg-white/15 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Error banner */}
      {errorMessage && (
        <section
          role="alert"
          className="rounded-2xl bg-[#FEF2F2] border border-[#FCA5A5] p-4 space-y-2.5"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert
              className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <h2 className="text-sm font-bold text-[#991B1B]">
                Gagal Memuat Data
              </h2>
              <p className="text-sm text-[#7F1D1D]">{errorMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void fetchData()}
            className="w-full min-h-[42px] rounded-xl bg-[#DC2626] text-white text-sm font-bold hover:bg-[#B91C1C] transition cursor-pointer"
          >
            Coba Muat Ulang
          </button>
        </section>
      )}

      {isLoading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Memuat data">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-20 rounded-2xl bg-[#EAF3EE] animate-pulse"
              />
            ))}
          </div>
          <div className="h-44 rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] animate-pulse" />
          <div className="h-44 rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] animate-pulse" />
        </div>
      ) : subTab === "boxes" ? (
        /* ==================== SUB-TAB 1: DAFTAR BOKS & SIKLUS ==================== */
        <div className="space-y-4">
          {/* Ringkasan Dinamis & Tombol + Tambah Boks */}
          <section className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#1A241E]">
                  Ringkasan Biopond
                </h2>
                <p className="text-xs text-[#52655A]">
                  Jumlah boks otomatis mengikuti konfigurasi lapangan
                </p>
              </div>
              <button
                type="button"
                onClick={openAddBoxModal}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#1F6E43] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:bg-[#195A36] active:scale-[0.98] transition shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Tambah Boks</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl bg-[#EAF3EE] p-3">
                <p className="text-[11px] font-semibold text-[#52655A]">
                  Total Boks Aktif
                </p>
                <p className="text-2xl font-extrabold text-[#1F6E43] tabular-nums mt-0.5">
                  {summary.totalActive}
                </p>
              </div>
              <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-3">
                <p className="text-[11px] font-semibold text-[#52655A]">
                  Berisi Batch
                </p>
                <p className="text-2xl font-extrabold text-[#2E8B57] tabular-nums mt-0.5">
                  {summary.withBatch}
                </p>
              </div>
              <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-3">
                <p className="text-[11px] font-semibold text-[#52655A]">
                  Kosong
                </p>
                <p className="text-2xl font-extrabold text-[#1A241E] tabular-nums mt-0.5">
                  {summary.empty}
                </p>
              </div>
              <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-3">
                <p className="text-[11px] font-semibold text-[#92400E]">
                  Siap Panen
                </p>
                <p className="text-2xl font-extrabold text-[#D97706] tabular-nums mt-0.5">
                  {summary.readyHarvest}
                </p>
              </div>
            </div>
          </section>

          {/* Panel Pengingat Aktif */}
          {reminders.length > 0 && (
            <section
              aria-label="Pengingat prioritas aktif"
              className="rounded-2xl bg-[#FFFFFF] border border-[#FCD34D] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A] flex items-center justify-center shrink-0">
                    <Bell className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-[#1A241E]">
                      Pengingat Prioritas Hari Ini ({reminders.length})
                    </h2>
                    <p className="text-xs text-[#52655A] truncate">
                      Pindah penetasan, panen H18–21, dan pematangan Kasgot
                    </p>
                  </div>
                </div>
                {reminders.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setRemindersExpanded((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#EAF3EE] text-[#1F6E43] hover:bg-[#DCECE3] shrink-0 cursor-pointer"
                  >
                    <span>
                      {remindersExpanded
                        ? "Ringkas"
                        : `Lihat semua (${reminders.length})`}
                    </span>
                    {remindersExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>

              <ul className="space-y-2">
                {visibleReminders.map((item) => {
                  const style = getReminderStyle(item.severity);
                  return (
                    <li
                      key={`${item.batch_id}-${item.category}-${item.kasgot_ready_date ?? ""}`}
                      className={`rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] border-l-4 p-3 space-y-1 ${style.border}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold text-[#1A241E]">
                          {item.box_name}{" "}
                          <span className="font-medium text-[#52655A]">
                            ({item.box_code} • {item.rack_group})
                          </span>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${style.badge}`}
                        >
                          {style.label}
                        </span>
                      </div>
                      <p className="text-xs text-[#1A241E] leading-relaxed">
                        {item.reminder_text}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Filter Boks */}
          <section
            aria-label="Filter daftar boks"
            className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-3.5 space-y-3"
          >
            {/* Status Filter Chips */}
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "Semua" },
                  { id: "active_batch", label: "Aktif Batch" },
                  { id: "empty", label: "Kosong" },
                  { id: "harvest_ready", label: "Siap Panen" },
                ] as const
              ).map((chip) => {
                const active = statusFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setStatusFilter(chip.id)}
                    className={`min-h-[36px] px-3 rounded-full text-xs font-bold border transition cursor-pointer ${
                      active
                        ? "bg-[#1F6E43] text-white border-[#1F6E43]"
                        : "bg-[#F8FAF9] text-[#1A241E] border-[#D6E4DC] hover:bg-[#EAF3EE]"
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {/* Rack Group Filter + Inactive Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#E6EFEA]">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#52655A]">
                <SlidersHorizontal
                  className="w-3.5 h-3.5 text-[#1F6E43]"
                  aria-hidden="true"
                />
                <span>Rak:</span>
                <select
                  value={rackFilter}
                  onChange={(e) => setRackFilter(e.target.value)}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#F8FAF9] border border-[#C6DFD1] text-xs font-bold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#1F6E43]"
                >
                  <option value="all">Semua Rak ({rackGroups.length})</option>
                  {rackGroups.map((rack) => (
                    <option key={rack} value={rack}>
                      {rack}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1A241E] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeInactive}
                  onChange={(e) => setIncludeInactive(e.target.checked)}
                  className="w-4 h-4 accent-[#1F6E43] rounded cursor-pointer"
                />
                <span>Tampilkan Boks Nonaktif</span>
              </label>
            </div>
          </section>

          {/* Grid Kartu Boks (1 kolom HP, 2 kolom layar lebar) */}
          {filteredBoxes.length === 0 ? (
            <section className="rounded-2xl bg-[#FFFFFF] border border-dashed border-[#C6DFD1] p-8 text-center space-y-2">
              <Box
                className="w-8 h-8 text-[#2E8B57] mx-auto"
                aria-hidden="true"
              />
              <p className="text-sm font-bold text-[#1A241E]">
                Tidak ada boks yang sesuai filter
              </p>
              <p className="text-xs text-[#52655A]">
                Ubah filter status/rak atau tambahkan boks baru untuk mulai
                mencatat siklus.
              </p>
            </section>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredBoxes.map((box) => {
                const batch = box.active_batch;

                // Inactive box card
                if (!box.is_active) {
                  return (
                    <article
                      key={box.id}
                      className="rounded-2xl bg-[#F3F6F4] border border-[#D6E4DC] p-4 flex flex-col justify-between gap-3 opacity-80"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-[#E2EAE5] text-[#52655A]">
                              {box.code}
                            </span>
                            <span className="text-xs font-semibold text-[#52655A]">
                              {box.rack_group}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#E5E7EB] text-[#4B5563]">
                              Nonaktif
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-[#52655A] mt-1 truncate">
                            {box.name}
                          </h3>
                        </div>

                        <button
                          type="button"
                          onClick={() => openEditBoxModal(box)}
                          aria-label={`Edit ${box.name}`}
                          title="Edit boks"
                          className="w-9 h-9 rounded-xl bg-[#FFFFFF] border border-[#D6E4DC] text-[#52655A] hover:text-[#1F6E43] inline-flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      </div>

                      <p className="text-xs text-[#52655A]">
                        Boks dinonaktifkan sementara (riwayat batch tetap
                        tersimpan).
                      </p>

                      <button
                        type="button"
                        disabled={reactivatingBoxId === box.id}
                        onClick={() => void handleQuickReactivateBox(box)}
                        className="w-full min-h-[44px] px-3 rounded-xl bg-[#FFFFFF] border border-[#1F6E43] text-[#1F6E43] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#EAF3EE] transition cursor-pointer disabled:opacity-60"
                      >
                        <RotateCcw className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {reactivatingBoxId === box.id
                            ? "Mengaktifkan..."
                            : "Aktifkan Kembali"}
                        </span>
                      </button>
                    </article>
                  );
                }

                // Active box WITH active batch
                if (batch) {
                  const phaseStyle = getPhaseStyle(batch.phase);
                  const progressPct = Math.min(
                    100,
                    Math.max(4, Math.round((batch.age_days / 21) * 100)),
                  );

                  return (
                    <article
                      key={box.id}
                      className={`rounded-2xl bg-[#FFFFFF] border p-4 flex flex-col justify-between gap-3 ${phaseStyle.cardBorder}`}
                    >
                      <div className="space-y-3">
                        {/* Header */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-[#EAF3EE] text-[#1F6E43]">
                                {box.code}
                              </span>
                              <span className="text-xs font-semibold text-[#52655A]">
                                {box.rack_group}
                              </span>
                            </div>
                            <h3 className="text-base font-bold text-[#1A241E] mt-1 truncate">
                              {box.name}
                            </h3>
                          </div>

                          <button
                            type="button"
                            onClick={() => openEditBoxModal(box)}
                            aria-label={`Edit ${box.name}`}
                            title="Edit boks"
                            className="w-9 h-9 rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] text-[#52655A] hover:text-[#1F6E43] hover:bg-[#EAF3EE] inline-flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Phase Badge */}
                        <div>
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${phaseStyle.badgeClass}`}
                          >
                            {batch.phase === "overdue" && (
                              <AlertTriangle className="w-3.5 h-3.5" />
                            )}
                            <span>{phaseStyle.label}</span>
                          </span>
                        </div>

                        {/* Progress Bar & Cycle Info */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-bold">
                            <span className="text-[#1A241E]">
                              Hari ke-{batch.age_days} / 21
                            </span>
                            <span className="text-[#52655A] font-semibold">
                              {batch.egg_gram !== null
                                ? `${batch.egg_gram} gram telur`
                                : "Telur: -"}
                            </span>
                          </div>
                          <div
                            className="w-full h-2.5 rounded-full bg-[#EAF3EE] overflow-hidden"
                            role="progressbar"
                            aria-valuenow={Math.min(batch.age_days, 21)}
                            aria-valuemin={0}
                            aria-valuemax={21}
                          >
                            <div
                              className={`h-full rounded-full transition-all ${phaseStyle.barClass}`}
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                          <p className="text-[11px] font-medium text-[#52655A]">
                            Mulai: {formatDateId(batch.start_date)}
                            {batch.notes ? ` • Catatan: ${batch.notes}` : ""}
                          </p>
                        </div>

                        {/* Reminder Text Box */}
                        <div
                          className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${phaseStyle.reminderBoxClass}`}
                        >
                          {batch.reminder_text}
                        </div>
                      </div>

                      {/* Touch-friendly actions */}
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openHarvestModal(box)}
                          className={`min-h-[44px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                            batch.phase === "harvest_ready" ||
                            batch.phase === "overdue"
                              ? "bg-[#1F6E43] text-white hover:bg-[#195A36]"
                              : "bg-[#EAF3EE] text-[#1F6E43] border border-[#BFE0CD] hover:bg-[#DCECE3]"
                          }`}
                        >
                          <PackageCheck
                            className="w-4 h-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Tandai Panen</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openManageBatchModal(box)}
                          className="min-h-[44px] px-3 rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] text-[#1A241E] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#EAF3EE] transition cursor-pointer"
                        >
                          <Edit3
                            className="w-3.5 h-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Kelola Batch</span>
                        </button>
                      </div>
                    </article>
                  );
                }

                // Active box EMPTY
                return (
                  <article
                    key={box.id}
                    className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-[#EAF3EE] text-[#1F6E43]">
                              {box.code}
                            </span>
                            <span className="text-xs font-semibold text-[#52655A]">
                              {box.rack_group}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-[#1A241E] mt-1 truncate">
                            {box.name}
                          </h3>
                        </div>

                        <button
                          type="button"
                          onClick={() => openEditBoxModal(box)}
                          aria-label={`Edit ${box.name}`}
                          title="Edit boks"
                          className="w-9 h-9 rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] text-[#52655A] hover:text-[#1F6E43] hover:bg-[#EAF3EE] inline-flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="rounded-xl bg-[#F8FAF9] border border-dashed border-[#C6DFD1] px-3 py-3 text-center">
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#EAF3EE] text-[#2E8B57]">
                          Kosong - Siap Diisi
                        </span>
                        <p className="text-xs text-[#52655A] mt-1.5">
                          Belum ada batch aktif di boks ini.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openStartBatchModal(box)}
                      className="w-full min-h-[44px] px-4 rounded-xl bg-[#1F6E43] text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#195A36] active:scale-[0.99] transition cursor-pointer"
                    >
                      <Play className="w-4 h-4" aria-hidden="true" />
                      <span>Mulai Batch Baru</span>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ==================== SUB-TAB 2: JADWAL PIKET HARIAN ==================== */
        <div className="space-y-4">
          {/* Kartu Piket Hari Ini */}
          <section
            aria-label="Petugas piket hari ini"
            className="rounded-2xl bg-[#FFFFFF] border border-[#BFE0CD] p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-[#1F6E43] text-white flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#1A241E]">
                    Piket Hari Ini
                  </h2>
                  <p className="text-xs font-medium text-[#2E8B57]">
                    {todayPickets
                      ? `${todayPickets.day_of_week}, ${formatDateId(todayPickets.date_wib)} (WIB)`
                      : "Zona waktu WIB"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openAddPicketModal(todayPickets?.day_of_week)}
                className="min-h-[40px] px-3 rounded-xl bg-[#1F6E43] text-white text-xs font-bold inline-flex items-center gap-1 hover:bg-[#195A36] transition shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Tambah Jadwal</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Shift Hari Sekolah */}
              <div className="rounded-xl bg-[#EAF3EE] border border-[#C6DFD1] p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F6E43]">
                  <School className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Shift Hari Sekolah</span>
                </div>
                {todayPickets && todayPickets.sekolah.length > 0 ? (
                  <ul className="space-y-1.5">
                    {todayPickets.sekolah.map((p) => (
                      <li
                        key={p.id}
                        className="rounded-lg bg-[#FFFFFF] px-3 py-2 text-sm font-bold text-[#1A241E] border border-[#D6E4DC]"
                      >
                        {p.pic_name}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#52655A] italic">
                    Belum ada petugas terdaftar untuk shift sekolah hari ini.
                  </p>
                )}
              </div>

              {/* Shift Hari Libur / Akhir Pekan */}
              <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#B45309]">
                  <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Shift Hari Libur / Akhir Pekan</span>
                </div>
                {todayPickets && todayPickets.libur.length > 0 ? (
                  <ul className="space-y-1.5">
                    {todayPickets.libur.map((p) => (
                      <li
                        key={p.id}
                        className="rounded-lg bg-[#FFFFFF] px-3 py-2 text-sm font-bold text-[#1A241E] border border-[#FDE68A]"
                      >
                        {p.pic_name}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#92400E] italic">
                    Belum ada kader cadangan terdaftar untuk hari libur hari
                    ini.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Daftar Jadwal Mingguan */}
          <section className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-4 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h2 className="text-base font-bold text-[#1A241E]">
                  Jadwal Mingguan (Senin – Minggu)
                </h2>
                <p className="text-xs text-[#52655A]">
                  Pastikan setiap hari memiliki petugas sekolah & cadangan libur
                </p>
              </div>

              {/* Shift Filter */}
              <div className="inline-flex items-center gap-1.5">
                {(
                  [
                    { id: "all", label: "Semua" },
                    { id: "sekolah", label: "Sekolah" },
                    { id: "libur", label: "Libur" },
                  ] as const
                ).map((item) => {
                  const active = shiftFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setShiftFilter(item.id)}
                      className={`min-h-[36px] px-3 rounded-full text-xs font-bold border transition cursor-pointer ${
                        active
                          ? "bg-[#1F6E43] text-white border-[#1F6E43]"
                          : "bg-[#F8FAF9] text-[#1A241E] border-[#D6E4DC] hover:bg-[#EAF3EE]"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              {picketsByDay.map(({ day, items }) => {
                const isToday = todayPickets?.day_of_week === day;
                return (
                  <div
                    key={day}
                    className={`rounded-xl border p-3 space-y-2 ${
                      isToday
                        ? "bg-[#F4FAF6] border-[#2E8B57]"
                        : "bg-[#F8FAF9] border-[#D6E4DC]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-[#1A241E]">
                          {day}
                        </h3>
                        {isToday && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#1F6E43] text-white">
                            Hari Ini
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openAddPicketModal(day)}
                        className="text-xs font-bold text-[#1F6E43] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah</span>
                      </button>
                    </div>

                    {items.length === 0 ? (
                      <p className="text-xs text-[#52655A] italic">
                        Belum ada petugas piket.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {items.map((picket) => (
                          <li
                            key={picket.id}
                            className="rounded-lg bg-[#FFFFFF] border border-[#D6E4DC] px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                                  picket.shift_type === "sekolah"
                                    ? "bg-[#EAF3EE] text-[#1F6E43]"
                                    : "bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]"
                                }`}
                              >
                                {picket.shift_type === "sekolah"
                                  ? "Sekolah"
                                  : "Libur"}
                              </span>
                              <span className="text-sm font-semibold text-[#1A241E] truncate">
                                {picket.pic_name}
                              </span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditPicketModal(picket)}
                                aria-label={`Edit jadwal ${picket.pic_name}`}
                                className="w-8 h-8 rounded-lg bg-[#F8FAF9] border border-[#D6E4DC] text-[#52655A] hover:text-[#1F6E43] inline-flex items-center justify-center cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setModalError(null);
                                  setDeletingPicket(picket);
                                }}
                                aria-label={`Hapus jadwal ${picket.pic_name}`}
                                className="w-8 h-8 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] hover:bg-[#FEE2E2] inline-flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ==================== MODAL: TAMBAH BOKS ==================== */}
      {showAddBoxModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-box-title"
        >
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 id="add-box-title" className="text-base font-bold text-[#1A241E]">
                Tambah Boks Biopond Baru
              </h3>
              <button
                type="button"
                onClick={() => setShowAddBoxModal(false)}
                aria-label="Tutup"
                className="w-8 h-8 rounded-lg bg-[#F8FAF9] text-[#52655A] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <p className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {modalError}
              </p>
            )}

            <form onSubmit={(e) => void handleCreateBox(e)} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#1A241E]">
                  Kode Boks
                </label>
                <input
                  type="text"
                  required
                  value={addBoxCode}
                  onChange={(e) => setAddBoxCode(e.target.value)}
                  placeholder="Contoh: BOX-13"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F8FAF9] border border-[#C6DFD1] text-sm font-medium text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#1F6E43]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#1A241E]">
                  Nama Boks
                </label>
                <input
                  type="text"
                  required
                  value={addBoxName}
                  onChange={(e) => setAddBoxName(e.target.value)}
                  placeholder="Contoh: Boks 13"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F8FAF9] border border-[#C6DFD1] text-sm font-medium text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#1F6E43]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#1A241E]">
                  Grup Rak
                </label>
                <input
                  type="text"
                  required
                  value={addBoxRack}
                  onChange={(e) => setAddBoxRack(e.target.value)}
                  placeholder="Contoh: Rak E"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F8FAF9] border border-[#C6DFD1] text-sm font-medium text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#1F6E43]"
                />
                {rackGroups.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {rackGroups.map((rack) => (
                      <button
                        key={rack}
                        type="button"
                        onClick={() => setAddBoxRack(rack)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                          addBoxRack === rack
                            ? "bg-[#1F6E43] text-white border-[#1F6E43]"
                            : "bg-[#EAF3EE] text-[#1F6E43] border-[#C6DFD1]"
                        }`}
                      >
                        {rack}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddBoxModal(false)}
                  className="min-h-[44px] rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] text-sm font-bold text-[#52655A] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingBox}
                  className="min-h-[44px] rounded-xl bg-[#1F6E43] text-white text-sm font-bold hover:bg-[#195A36] disabled:opacity-60 cursor-pointer"
                >
                  {isSubmittingBox ? "Menyimpan..." : "Simpan Boks"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: EDIT BOKS ==================== */}
      {editingBox && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-box-title"
        >
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-extrabold text-[#1F6E43]">
                  {editingBox.code}
                </span>
                <h3 id="edit-box-title" className="text-base font-bold text-[#1A241E]">
                  Edit Boks Biopond
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingBox(null)}
                aria-label="Tutup"
                className="w-8 h-8 rounded-lg bg-[#F8FAF9] text-[#52655A] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <p className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {modalError}
              </p>
            )}

            <form onSubmit={(e) => void handleUpdateBox(e)} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#1A241E]">
                  Nama Boks
                </label>
                <input
                  type="text"
                  required
                  value={editBoxName}
                  onChange={(e) => setEditBoxName(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F8FAF9] border border-[#C6DFD1] text-sm font-medium text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#1F6E43]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#1A241E]">
                  Grup Rak
                </label>
                <input
                  type="text"
                  required
                  value={editBoxRack}
                  onChange={(e) => setEditBoxRack(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F8FAF9] border border-[#C6DFD1] text-sm font-medium text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#1F6E43]"
                />
              </div>

              <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-[#1A241E]">
                    Status Boks
                  </p>
                  <p className="text-[11px] text-[#52655A]">
                    Nonaktifkan jika boks sedang diperbaiki tanpa menghapus
                    riwayat.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditBoxActive((prev) => !prev)}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border shrink-0 cursor-pointer ${
                    editBoxActive
                      ? "bg-[#EAF3EE] text-[#1F6E43] border-[#BFE0CD]"
                      : "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]"
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{editBoxActive ? "Aktif" : "Nonaktif"}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingBox(null)}
                  className="min-h-[44px] rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] text-sm font-bold text-[#52655A] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingBox}
                  className="min-h-[44px] rounded-xl bg-[#1F6E43] text-white text-sm font-bold hover:bg-[#195A36] disabled:opacity-60 cursor-pointer"
                >
                  {isSubmittingBox ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: MULAI BATCH BARU ==================== */}
      {startingBatchBox && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="start-batch-title"
        >
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-extrabold text-[#1F6E43]">
                  {startingBatchBox.code} • {startingBatchBox.rack_group}
                </span>
                <h3
                  id="start-batch-title"
                  className="text-base font-bold text-[#1A241E]"
                >
                  Mulai Batch Baru ({startingBatchBox.name})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setStartingBatchBox(null)}
                aria-label="Tutup"
                className="w-8 h-8 rounded-lg bg-[#F8FAF9] text-[#52655A] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <p className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {modalError}
              </p>
            )}

            <form onSubmit={(e) => void handleStartBatch(e)} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#1A241E]">
                  Tanggal Mulai (Hari ke-1)
                </label>
                <input
                  type="date"
                  required
                  value={batchStartDate}
                  onChange={(e) => setBatchStartDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F8FAF9] border border-[#C6DFD1] text-sm font-medium text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#1F6E43]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#1A241E]">
                  Jumlah Telur BSF (gram)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={batchEggGram}
                  onChange={(e) => setBatchEggGram(e.target.value)}
                  placeholder="Contoh: 3"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F8FAF9] border border-[#C6DFD1] text-sm font-medium text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#1F6E43]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#1A241E]">
                  Catatan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={batchNotes}
                  onChange={(e) => setBatchNotes(e.target.value)}
                  placeholder="Misal: Sumber telur kandang kawin A"
                  className="w-full p-3 rounded-xl bg-[#F8FAF9] border border-[#C6DFD1] text-sm text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#1F6E43]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setStartingBatchBox(null)}
                  className="min-h-[44px] rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] text-sm font-bold text-[#52655A] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingBatch}
                  className="min-h-[44px] rounded-xl bg-[#1F6E43] text-white text-sm font-bold hover:bg-[#195A36] disabled:opacity-60 cursor-pointer"
                >
                  {isSubmittingBatch ? "Memulai..." : "Mulai Batch"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: TANDAI PANEN ==================== */}
      {harvestingBox && harvestingBox.active_batch && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="harvest-batch-title"
        >
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-extrabold text-[#1F6E43]">
                  {harvestingBox.code} • Hari ke-{harvestingBox.active_batch.age_days}
                </span>
                <h3
                  id="harvest-batch-title"
                  className="text-base font-bold text-[#1A241E]"
                >
                  Konfirmasi Panen ({harvestingBox.name})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setHarvestingBox(null)}
                aria-label="Tutup"
                className="w-8 h-8 rounded-lg bg-[#F8FAF9] text-[#52655A] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#EAF3EE] border border-[#BFE0CD] p-3 text-xs text-[#1F6E43] leading-relaxed">
              Pastikan sekitar <strong>10% prepupa</strong> disisihkan ke kandang
              kawin agar siklus telur BSF tetap berkelanjutan.
            </div>

            {modalError && (
              <p className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {modalError}
              </p>
            )}

            <form
              onSubmit={(e) => void handleConfirmHarvest(e)}
              className="space-y-3.5"
            >
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#1A241E]">
                  Tanggal Panen
                </label>
                <input
                  type="date"
                  required
                  value={harvestDate}
                  onChange={(e) => setHarvestDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F8FAF9] border border-[#C6DFD1] text-sm font-medium text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#1F6E43]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#1A241E]">
                  Catatan Panen (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={harvestNotes}
                  onChange={(e) => setHarvestNotes(e.target.value)}
                  placeholder="Misal: Larva sehat, siap disangrai"
                  className="w-full p-3 rounded-xl bg-[#F8FAF9] border border-[#C6DFD1] text-sm text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#1F6E43]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setHarvestingBox(null)}
                  className="min-h-[44px] rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] text-sm font-bold text-[#52655A] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingBatch}
                  className="min-h-[44px] rounded-xl bg-[#1F6E43] text-white text-sm font-bold hover:bg-[#195A36] disabled:opacity-60 cursor-pointer"
                >
                  {isSubmittingBatch ? "Menyimpan..." : "Tandai Panen"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: KELOLA BATCH ==================== */}
      {managingBox && managingBox.active_batch && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="manage-batch-title"
        >
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-extrabold text-[#1F6E43]">
                  {managingBox.code} • Hari ke-{managingBox.active_batch.age_days}
                </span>
                <h3
                  id="manage-batch-title"
                  className="text-base font-bold text-[#1A241E]"
                >
                  Kelola Batch ({managingBox.name})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setManagingBox(null)}
                aria-label="Tutup"
                className="w-8 h-8 rounded-lg bg-[#F8FAF9] text-[#52655A] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <p className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {modalError}
              </p>
            )}

            <form
              onSubmit={(e) => void handleSaveBatchNotes(e)}
              className="space-y-3.5"
            >
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#1A241E]">
                  Catatan Batch
                </label>
                <textarea
                  rows={3}
                  value={manageNotes}
                  onChange={(e) => setManageNotes(e.target.value)}
                  placeholder="Tulis catatan kondisi media, pakan, atau observasi larva..."
                  className="w-full p-3 rounded-xl bg-[#F8FAF9] border border-[#C6DFD1] text-sm text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#1F6E43]"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmittingBatch}
                className="w-full min-h-[44px] rounded-xl bg-[#1F6E43] text-white text-sm font-bold hover:bg-[#195A36] disabled:opacity-60 cursor-pointer"
              >
                {isSubmittingBatch ? "Menyimpan..." : "Simpan Catatan"}
              </button>
            </form>

            {/* Cancel batch section */}
            <div className="pt-3 border-t border-[#E6EFEA] space-y-2">
              {!confirmCancelBatch ? (
                <button
                  type="button"
                  onClick={() => setConfirmCancelBatch(true)}
                  className="w-full min-h-[42px] rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs font-bold hover:bg-[#FEE2E2] cursor-pointer"
                >
                  Batalkan Batch Ini
                </button>
              ) : (
                <div className="rounded-xl bg-[#FEF2F2] border border-[#FCA5A5] p-3 space-y-2.5">
                  <p className="text-xs font-semibold text-[#991B1B]">
                    Yakin membatalkan batch aktif di {managingBox.code}? Boks
                    akan kembali kosong dan siap diisi batch baru.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmCancelBatch(false)}
                      className="min-h-[38px] rounded-lg bg-[#FFFFFF] border border-[#D6E4DC] text-xs font-bold text-[#52655A] cursor-pointer"
                    >
                      Tidak
                    </button>
                    <button
                      type="button"
                      disabled={isSubmittingBatch}
                      onClick={() => void handleCancelBatch()}
                      className="min-h-[38px] rounded-lg bg-[#DC2626] text-white text-xs font-bold hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
                    >
                      Ya, Batalkan
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: TAMBAH / EDIT PIKET ==================== */}
      {showPicketModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="picket-modal-title"
        >
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3
                id="picket-modal-title"
                className="text-base font-bold text-[#1A241E]"
              >
                {editingPicket ? "Edit Jadwal Piket" : "Tambah Jadwal Piket"}
              </h3>
              <button
                type="button"
                onClick={() => setShowPicketModal(false)}
                aria-label="Tutup"
                className="w-8 h-8 rounded-lg bg-[#F8FAF9] text-[#52655A] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <p className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {modalError}
              </p>
            )}

            <form
              onSubmit={(e) => void handleSubmitPicket(e)}
              className="space-y-3.5"
            >
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#1A241E]">
                  Hari
                </label>
                <select
                  value={picketDay}
                  onChange={(e) => setPicketDay(e.target.value as DayOfWeek)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F8FAF9] border border-[#C6DFD1] text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#1F6E43]"
                >
                  {DAYS_OF_WEEK.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-[#1A241E]">
                  Nama Petugas / Kader
                </label>
                <input
                  type="text"
                  required
                  value={picketName}
                  onChange={(e) => setPicketName(e.target.value)}
                  placeholder="Contoh: Bu Siti / Regu Siswa 1"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F8FAF9] border border-[#C6DFD1] text-sm font-medium text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#1F6E43]"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-[#1A241E]">
                  Jenis Shift
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPicketShift("sekolah")}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      picketShift === "sekolah"
                        ? "bg-[#1F6E43] text-white border-[#1F6E43]"
                        : "bg-[#F8FAF9] text-[#1A241E] border-[#D6E4DC]"
                    }`}
                  >
                    <School className="w-4 h-4" />
                    <span>Hari Sekolah</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPicketShift("libur")}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      picketShift === "libur"
                        ? "bg-[#D97706] text-white border-[#D97706]"
                        : "bg-[#F8FAF9] text-[#1A241E] border-[#D6E4DC]"
                    }`}
                  >
                    <Sun className="w-4 h-4" />
                    <span>Hari Libur</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPicketModal(false)}
                  className="min-h-[44px] rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] text-sm font-bold text-[#52655A] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPicket}
                  className="min-h-[44px] rounded-xl bg-[#1F6E43] text-white text-sm font-bold hover:bg-[#195A36] disabled:opacity-60 cursor-pointer"
                >
                  {isSubmittingPicket ? "Menyimpan..." : "Simpan Jadwal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: KONFIRMASI HAPUS PIKET ==================== */}
      {deletingPicket && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-picket-title"
        >
          <div className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-5 space-y-4">
            <h3
              id="delete-picket-title"
              className="text-base font-bold text-[#1A241E]"
            >
              Hapus Jadwal Piket?
            </h3>
            <p className="text-sm text-[#52655A]">
              Hapus{" "}
              <strong className="text-[#1A241E]">
                {deletingPicket.pic_name}
              </strong>{" "}
              dari jadwal hari{" "}
              <strong className="text-[#1A241E]">
                {deletingPicket.day_of_week}
              </strong>{" "}
              (shift {deletingPicket.shift_type})?
            </p>
            {modalError && (
              <p className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {modalError}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeletingPicket(null)}
                className="min-h-[44px] rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] text-sm font-bold text-[#52655A] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSubmittingPicket}
                onClick={() => void handleConfirmDeletePicket()}
                className="min-h-[44px] rounded-xl bg-[#DC2626] text-white text-sm font-bold hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
              >
                {isSubmittingPicket ? "Menghapus..." : "Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
