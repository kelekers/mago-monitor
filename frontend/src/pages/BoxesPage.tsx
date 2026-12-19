import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Box,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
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

import { MaggotCircleIcon } from "../components/MaggotMascot";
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
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

function getShortBoxTitle(box: BoxResponse): string {
  const match = box.name.match(/\d+/);
  if (match && box.name.toLowerCase().includes("boks")) {
    return `Boks ${match[0]}`;
  }
  return box.name.length > 12 ? box.code : box.name;
}

function getBoxCardVisual(phase: BatchPhase, ageDays: number) {
  const daysLeft = Math.max(0, 21 - ageDays);

  switch (phase) {
    case "overdue":
      return {
        cardClass: "bg-[#FFF5F5] border-[#F5A39E]",
        pillClass: "bg-[#DC2626] text-white",
        barBgClass: "bg-[#FADBD8]",
        barFillClass: "bg-[#DC2626]",
        subLine: "Segera panen!",
        subLineClass: "text-[#B91C1C]",
        footerText: "Lewat jadwal panen",
        footerColor: "text-[#B91C1C]",
        footerType: "alert" as const,
        phaseLabel: "Lewat Panen",
        phaseBadge: "bg-[#FEE2E2] text-[#B91C1C]",
      };
    case "harvest_ready":
      return {
        cardClass:
          "bg-gradient-to-br from-[#EDF9F0] to-[#E3F5E8] border-[#62B87F] shadow-[0_3px_12px_rgba(31,132,73,0.10)]",
        pillClass: "bg-[#1B7A43] text-white",
        barBgClass: "bg-[#C7E9D2]",
        barFillClass: "bg-[#1B7A43]",
        subLine: ageDays >= 21 ? "Siap Panen!" : `(± ${daysLeft} hari lagi)`,
        subLineClass: ageDays >= 21 ? "text-[#16793E]" : "text-[#2B583E]",
        footerText: ageDays >= 21 ? "Panen Hari Ini" : "Siap Panen!",
        footerColor: ageDays >= 21 ? "text-[#16793E]" : "text-[#C96408]",
        footerType: ageDays >= 21 ? ("check" as const) : ("bell" as const),
        phaseLabel: "Siap Panen (H18–21)",
        phaseBadge: "bg-[#FEF3C7] text-[#92400E]",
      };
    case "hatchery":
      return {
        cardClass: "bg-[#FFFFFF] border-[#C8E4F8]",
        pillClass: "bg-[#E0F2FE] text-[#075985]",
        barBgClass: "bg-[#E0F2FE]",
        barFillClass: "bg-[#0EA5E9]",
        subLine: `(± ${daysLeft} hari lagi)`,
        subLineClass: "text-[#4D6A7B]",
        footerText: ageDays >= 4 ? "Pindah ke Magobox" : "Fase Penetasan",
        footerColor: ageDays >= 4 ? "text-[#0369A1]" : "text-[#4D6A7B]",
        footerType: ageDays >= 4 ? ("bell" as const) : ("calendar" as const),
        phaseLabel: "Penetasan (H1–4)",
        phaseBadge: "bg-[#E0F2FE] text-[#075985]",
      };
    case "feeding":
    default:
      return {
        cardClass: "bg-[#FFFFFF] border-[#DCECE1]",
        pillClass: "bg-[#E3F5E8] text-[#196A3B]",
        barBgClass: "bg-[#E3F3E8]",
        barFillClass: "bg-[#27A159]",
        subLine: `(± ${daysLeft} hari lagi)`,
        subLineClass: "text-[#4B6656]",
        footerText: "Panen: ± 21 Hari",
        footerColor: "text-[#4B6656]",
        footerType: "calendar" as const,
        phaseLabel: "Pembesaran (H5–17)",
        phaseBadge: "bg-[#E2F5E8] text-[#196A3B]",
      };
  }
}

function getShortReminderText(item: ReminderItem): string {
  switch (item.category) {
    case "overdue":
      return `${item.box_name} sudah lewat jadwal panen (H${item.age_days})!`;
    case "harvest_ready":
      return `${item.box_name} siap panen sekarang (H${item.age_days})!`;
    case "hatchery_transfer":
      return `${item.box_name} waktunya pindah ke Magobox!`;
    case "kasgot_maturation":
      return `Aduk pupuk Kasgot ${item.box_name} hari ini.`;
    default:
      return `${item.box_name}: ${item.reminder_text}`;
  }
}

function getReminderBadge(severity: ReminderItem["severity"]) {
  switch (severity) {
    case "danger":
      return {
        label: "Segera",
        badgeClass: "bg-[#FEE2E2] text-[#B91C1C]",
        rowClass: "bg-[#FFF5F5] border-[#F7B5B0]",
      };
    case "warning":
      return {
        label: "Panen",
        badgeClass: "bg-[#FEF3C7] text-[#92400E]",
        rowClass: "bg-[#FEF9E7] border-[#F6D67B]",
      };
    default:
      return {
        label: "Info",
        badgeClass: "bg-[#E0F2FE] text-[#075985]",
        rowClass: "bg-[#F3FAFF] border-[#BAE2FD]",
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
  const [showFilterDrawer, setShowFilterDrawer] = useState(false);

  // Picket filters
  const [shiftFilter, setShiftFilter] = useState<ShiftFilter>("all");

  // Sheet: Box Detail & Actions
  const [selectedBox, setSelectedBox] = useState<BoxResponse | null>(null);

  // Sheet: Reminders Detail
  const [showRemindersModal, setShowRemindersModal] = useState(false);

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
          : "Gagal memuat data boks dan piket.";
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

  const rackGroups = useMemo(() => {
    const unique = new Set<string>();
    for (const b of boxes) {
      if (b.rack_group.trim()) {
        unique.add(b.rack_group.trim());
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, "id"));
  }, [boxes]);

  useEffect(() => {
    if (rackFilter !== "all" && !rackGroups.includes(rackFilter)) {
      setRackFilter("all");
    }
  }, [rackFilter, rackGroups]);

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

  const nextHarvestBox = useMemo(() => {
    const growing = boxes
      .filter((b) => b.is_active && b.active_batch && b.active_batch.age_days < 21)
      .sort(
        (a, b) =>
          (b.active_batch?.age_days ?? 0) - (a.active_batch?.age_days ?? 0),
      );
    return growing[0] ?? null;
  }, [boxes]);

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
      setModalError("Kode boks, nama boks, dan rak wajib diisi.");
      return;
    }

    setIsSubmittingBox(true);
    try {
      const created = await createBox({ code, name, rack_group: rack });
      setShowAddBoxModal(false);
      showToast(`${created.name} berhasil ditambahkan!`);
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
    setSelectedBox(null);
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
      setModalError("Nama boks dan rak tidak boleh kosong.");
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
      showToast(`${updated.name} berhasil diperbarui.`);
      await fetchData();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : "Gagal memperbarui boks.",
      );
    } finally {
      setIsSubmittingBox(false);
    }
  };

  const handleQuickReactivateBox = async (box: BoxResponse) => {
    setReactivatingBoxId(box.id);
    try {
      await updateBox(box.id, { is_active: true });
      setSelectedBox(null);
      showToast(`${box.name} aktif kembali.`);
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
    setSelectedBox(null);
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
      setModalError("Jumlah telur harus angka 0 atau lebih.");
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
      const name = startingBatchBox.name;
      setStartingBatchBox(null);
      showToast(`Siklus baru dimulai di ${name}!`);
      await fetchData();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : "Gagal memulai siklus baru.",
      );
    } finally {
      setIsSubmittingBatch(false);
    }
  };

  // Handlers: Harvest Batch
  const openHarvestModal = (box: BoxResponse) => {
    setSelectedBox(null);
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
      const name = harvestingBox.name;
      setHarvestingBox(null);
      showToast(`${name} selesai dipanen!`);
      await fetchData();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : "Gagal menandai panen.",
      );
    } finally {
      setIsSubmittingBatch(false);
    }
  };

  // Handlers: Manage Batch (notes / cancel)
  const openManageBatchModal = (box: BoxResponse) => {
    setSelectedBox(null);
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
      const name = managingBox.name;
      setManagingBox(null);
      showToast(`Catatan ${name} disimpan.`);
      await fetchData();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : "Gagal menyimpan catatan.",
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
      const name = managingBox.name;
      setManagingBox(null);
      showToast(`Siklus di ${name} dibatalkan.`);
      await fetchData();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : "Gagal membatalkan siklus.",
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
        showToast(`Jadwal ${trimmedName} diperbarui.`);
      } else {
        await createPicket({
          day_of_week: picketDay,
          pic_name: trimmedName,
          shift_type: picketShift,
        });
        showToast(`${trimmedName} ditambahkan ke hari ${picketDay}.`);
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
      showToast(`Jadwal ${removedName} dihapus.`);
      await fetchData();
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : "Gagal menghapus jadwal piket.",
      );
    } finally {
      setIsSubmittingPicket(false);
    }
  };

  const topReminder = reminders[0] ?? null;
  const hasExtraFilters = rackFilter !== "all" || includeInactive;

  return (
    <div className="space-y-4">
      {/* Top 2 Sub-Tabs (Clean & Large) */}
      <div
        role="tablist"
        aria-label="Pilih halaman boks atau piket"
        className="grid grid-cols-2 p-1.5 rounded-2xl bg-[#E7F4EB] border border-[#C6E4D0]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "boxes"}
          onClick={() => setSubTab("boxes")}
          className={`min-h-[46px] px-3 rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
            subTab === "boxes"
              ? "bg-[#1F8449] text-white shadow-xs"
              : "text-[#1E6B3D] hover:bg-[#D9EFE0]"
          }`}
        >
          <Box className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
          <span>Siklus Boks</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "pickets"}
          onClick={() => setSubTab("pickets")}
          className={`min-h-[46px] px-3 rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
            subTab === "pickets"
              ? "bg-[#1F8449] text-white shadow-xs"
              : "text-[#1E6B3D] hover:bg-[#D9EFE0]"
          }`}
        >
          <Users className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
          <span>Jadwal Piket</span>
        </button>
      </div>

      {/* Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          className="rounded-2xl bg-[#1F8449] text-white px-4 py-3.5 text-sm font-bold flex items-center justify-between gap-2 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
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

      {/* Error Banner */}
      {errorMessage && (
        <section
          role="alert"
          className="rounded-3xl bg-[#FEE7E5] border border-[#F7B2AC] p-4 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[#DC2626] text-white flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </span>
            <p className="text-sm font-bold text-[#7F1D1D]">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => void fetchData()}
            className="shrink-0 min-h-[42px] px-3.5 rounded-2xl bg-[#DC2626] text-white text-sm font-bold cursor-pointer"
          >
            Ulangi
          </button>
        </section>
      )}

      {isLoading ? (
        <div className="space-y-3.5" aria-busy="true" aria-label="Memuat boks">
          <div className="h-24 rounded-3xl bg-[#E4F4E8] animate-pulse" />
          <div className="grid grid-cols-2 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-44 rounded-3xl bg-white border border-[#DCEAE0] animate-pulse"
              />
            ))}
          </div>
        </div>
      ) : subTab === "boxes" ? (
        /* ==================== SUB-TAB 1: SIKLUS BOKS ==================== */
        <div className="space-y-4">
          {/* 1. Hero Header Card (Matching Reference "Status N Boks") */}
          <section className="rounded-3xl bg-gradient-to-br from-[#E6F5EA] via-[#EDF8F0] to-[#DFF1E4] border border-[#C3E5CE] p-4 shadow-[0_2px_10px_rgba(25,94,52,0.05)]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-[#1F8449] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Box className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xl font-extrabold text-[#123321] leading-tight">
                    Status {summary.totalActive} Boks
                  </h2>
                  <p className="text-sm font-semibold text-[#3C624D] truncate">
                    Pantau siklus &amp; panen
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={openAddBoxModal}
                className="min-h-[42px] px-3.5 rounded-full bg-[#FFFFFF] border border-[#BFE2CA] text-[#17693A] text-sm font-extrabold inline-flex items-center gap-1.5 shadow-xs hover:bg-[#F3FBF5] active:scale-95 transition shrink-0 cursor-pointer"
              >
                <Plus className="w-4.5 h-4.5" aria-hidden="true" />
                <span>Boks</span>
              </button>
            </div>
          </section>

          {/* 2. Clean Filter Chips Row (Wraps Cleanly — No Scrollbar) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: `Semua (${summary.totalActive})` },
                  { id: "active_batch", label: `Isi (${summary.withBatch})` },
                  { id: "empty", label: `Kosong (${summary.empty})` },
                  {
                    id: "harvest_ready",
                    label: `Panen (${summary.readyHarvest})`,
                  },
                ] as const
              ).map((chip) => {
                const active = statusFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setStatusFilter(chip.id)}
                    className={`min-h-[38px] px-3 rounded-full text-[13px] font-bold border transition cursor-pointer ${
                      active
                        ? "bg-[#1F8449] text-white border-[#1F8449] shadow-xs"
                        : "bg-[#FFFFFF] text-[#2F4D3C] border-[#D5E6DA] hover:bg-[#EAF6EE]"
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setShowFilterDrawer((prev) => !prev)}
                aria-expanded={showFilterDrawer}
                aria-label="Filter rak dan boks nonaktif"
                className={`min-h-[38px] px-3 rounded-full text-[13px] font-bold border inline-flex items-center gap-1.5 transition cursor-pointer ${
                  showFilterDrawer || hasExtraFilters
                    ? "bg-[#DFF1FE] text-[#075985] border-[#9FD5FA]"
                    : "bg-[#FFFFFF] text-[#2F4D3C] border-[#D5E6DA] hover:bg-[#EAF6EE]"
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                <span>Rak</span>
              </button>
            </div>

            {showFilterDrawer && (
              <div className="rounded-2xl bg-[#FFFFFF] border border-[#DCEAE0] p-3.5 flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-sm font-bold text-[#2D4538]">
                  <span>Pilih Rak:</span>
                  <select
                    value={rackFilter}
                    onChange={(e) => setRackFilter(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#F6FAF4] border border-[#C6DFD1] text-sm font-bold text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                  >
                    <option value="all">Semua ({rackGroups.length})</option>
                    {rackGroups.map((rack) => (
                      <option key={rack} value={rack}>
                        {rack}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="inline-flex items-center gap-2 text-sm font-bold text-[#2D4538] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeInactive}
                    onChange={(e) => setIncludeInactive(e.target.checked)}
                    className="w-5 h-5 accent-[#1F8449] rounded cursor-pointer"
                  />
                  <span>Boks nonaktif</span>
                </label>
              </div>
            )}
          </div>

          {/* 3. 2-Column Visual Box Grid (Reference-inspired, Tap to Open Actions) */}
          {filteredBoxes.length === 0 ? (
            <section className="rounded-3xl bg-[#FFFFFF] border border-dashed border-[#C3DFCE] p-8 text-center space-y-2">
              <Box
                className="w-10 h-10 text-[#2B8A4E] mx-auto"
                aria-hidden="true"
              />
              <p className="text-base font-extrabold text-[#14291E]">
                Tidak ada boks di filter ini
              </p>
              <p className="text-sm text-[#4F685A]">
                Pilih filter "Semua" atau tambah boks baru.
              </p>
            </section>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {filteredBoxes.map((box) => {
                const batch = box.active_batch;
                const shortTitle = getShortBoxTitle(box);

                // Inactive box card
                if (!box.is_active) {
                  return (
                    <button
                      key={box.id}
                      type="button"
                      onClick={() => setSelectedBox(box)}
                      className="rounded-3xl bg-[#F2F5F3] border border-[#D8E1DB] p-3.5 text-left flex flex-col justify-between gap-3 opacity-85 hover:opacity-100 active:scale-[0.98] transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="px-2.5 py-1 rounded-full text-[13px] font-extrabold bg-[#E0E7E2] text-[#52655A] truncate">
                          {shortTitle}
                        </span>
                        <ChevronRight
                          className="w-4.5 h-4.5 text-[#7A8F82] shrink-0"
                          aria-hidden="true"
                        />
                      </div>

                      <div className="flex items-center gap-2.5">
                        <MaggotCircleIcon
                          variant="empty"
                          className="w-13 h-13 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-lg font-extrabold text-[#52655A] leading-tight">
                            Nonaktif
                          </p>
                          <p className="text-[13px] font-semibold text-[#7A8F82] truncate">
                            {box.rack_group}
                          </p>
                        </div>
                      </div>

                      <div className="text-[13px] font-bold text-[#1E7E45] flex items-center gap-1">
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Tap untuk aktifkan</span>
                      </div>
                    </button>
                  );
                }

                // Active box WITH batch
                if (batch) {
                  const visual = getBoxCardVisual(batch.phase, batch.age_days);
                  const progressPct = Math.min(
                    100,
                    Math.max(8, Math.round((batch.age_days / 21) * 100)),
                  );

                  return (
                    <button
                      key={box.id}
                      type="button"
                      onClick={() => setSelectedBox(box)}
                      className={`rounded-3xl border p-3.5 text-left flex flex-col justify-between gap-2.5 shadow-[0_2px_8px_rgba(20,41,30,0.04)] active:scale-[0.98] transition cursor-pointer ${visual.cardClass}`}
                    >
                      {/* Top row: Box pill + Chevron */}
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`px-3 py-1 rounded-full text-[13px] font-extrabold truncate ${visual.pillClass}`}
                        >
                          {shortTitle}
                        </span>
                        <ChevronRight
                          className="w-4.5 h-4.5 text-[#5D7767] shrink-0"
                          aria-hidden="true"
                        />
                      </div>

                      {/* Middle row: Maggot illustration + Huge H-day */}
                      <div className="flex items-center gap-2.5 py-0.5">
                        <MaggotCircleIcon
                          variant={batch.phase}
                          className="w-13 h-13 sm:w-14 sm:h-14 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-[26px] sm:text-[28px] font-extrabold text-[#122D1D] leading-none tabular-nums">
                            H{batch.age_days}
                          </p>
                          <p
                            className={`text-[13px] font-bold mt-1 leading-tight truncate ${visual.subLineClass}`}
                          >
                            {visual.subLine}
                          </p>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div
                        className={`w-full h-2 rounded-full overflow-hidden ${visual.barBgClass}`}
                      >
                        <div
                          className={`h-full rounded-full ${visual.barFillClass}`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>

                      {/* Footer 1-line status */}
                      <div
                        className={`flex items-center gap-1.5 text-[13px] font-bold ${visual.footerColor}`}
                      >
                        {visual.footerType === "check" ? (
                          <CheckCircle2
                            className="w-4 h-4 shrink-0"
                            aria-hidden="true"
                          />
                        ) : visual.footerType === "bell" ? (
                          <Bell
                            className="w-4 h-4 shrink-0"
                            aria-hidden="true"
                          />
                        ) : visual.footerType === "alert" ? (
                          <AlertTriangle
                            className="w-4 h-4 shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <CalendarDays
                            className="w-4 h-4 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">{visual.footerText}</span>
                      </div>
                    </button>
                  );
                }

                // Active box EMPTY
                return (
                  <button
                    key={box.id}
                    type="button"
                    onClick={() => setSelectedBox(box)}
                    className="rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-3.5 text-left flex flex-col justify-between gap-2.5 shadow-[0_2px_8px_rgba(20,41,30,0.03)] hover:border-[#A7D9B8] active:scale-[0.98] transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="px-3 py-1 rounded-full text-[13px] font-extrabold bg-[#E7F5EC] text-[#1A6B3C] truncate">
                        {shortTitle}
                      </span>
                      <ChevronRight
                        className="w-4.5 h-4.5 text-[#7A9484] shrink-0"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="flex items-center gap-2.5 py-0.5">
                      <MaggotCircleIcon
                        variant="empty"
                        className="w-13 h-13 sm:w-14 sm:h-14 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-lg font-extrabold text-[#3A5344] leading-tight">
                          Kosong
                        </p>
                        <p className="text-[13px] font-semibold text-[#668070] truncate">
                          {box.rack_group}
                        </p>
                      </div>
                    </div>

                    <div className="w-full h-2 rounded-full bg-[#EDF3EF]" />

                    <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#1E7E45]">
                      <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Mulai Siklus</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* 4. Pengingat Penting Banner (Matching Reference's Sunny Amber Footer Card) */}
          <section
            aria-label="Pengingat penting boks"
            className={`rounded-3xl border p-4 flex items-center justify-between gap-3 ${
              topReminder?.severity === "danger"
                ? "bg-[#FEE7E5] border-[#F7B2AC]"
                : "bg-[#FEF4D6] border-[#F5CF6E]"
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${
                  topReminder?.severity === "danger"
                    ? "bg-[#DC2626] text-white"
                    : "bg-[#EB9611] text-white"
                }`}
              >
                <Bell className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3
                  className={`text-base font-extrabold leading-snug ${
                    topReminder?.severity === "danger"
                      ? "text-[#8F1D1D]"
                      : "text-[#6D3B05]"
                  }`}
                >
                  Pengingat Penting
                </h3>
                <p
                  className={`text-sm font-semibold leading-snug line-clamp-2 ${
                    topReminder?.severity === "danger"
                      ? "text-[#6B2121]"
                      : "text-[#7A4B11]"
                  }`}
                >
                  {topReminder
                    ? getShortReminderText(topReminder)
                    : nextHarvestBox && nextHarvestBox.active_batch
                      ? `${getShortBoxTitle(nextHarvestBox)} panen sekitar ${Math.max(1, 21 - nextHarvestBox.active_batch.age_days)} hari lagi.`
                      : "Semua boks aman. Tap boks kosong untuk mulai siklus."}
                </p>
              </div>
            </div>

            {reminders.length > 0 && (
              <button
                type="button"
                onClick={() => setShowRemindersModal(true)}
                className="shrink-0 min-h-[42px] px-3.5 rounded-full bg-[#FFFFFF] border border-[#E8C567] text-[#6D3B05] text-[13px] font-extrabold inline-flex items-center gap-1 shadow-xs hover:bg-[#FFFDF6] active:scale-95 transition cursor-pointer"
              >
                <span>Detail</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </section>
        </div>
      ) : (
        /* ==================== SUB-TAB 2: JADWAL PIKET HARIAN ==================== */
        <div className="space-y-4">
          {/* Hero Piket Hari Ini */}
          <section
            aria-label="Petugas piket hari ini"
            className="rounded-3xl bg-gradient-to-br from-[#F2EEFE] via-[#F7F4FF] to-[#EAF7EE] border border-[#DBD2FA] p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-[#7C3AED] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Calendar className="w-5.5 h-5.5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg font-extrabold text-[#1A1A2E] leading-tight">
                    Piket Hari Ini
                  </h2>
                  <p className="text-sm font-semibold text-[#5B4582] truncate">
                    {todayPickets
                      ? `${todayPickets.day_of_week}, ${formatDateId(todayPickets.date_wib)}`
                      : "Jadwal harian"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => openAddPicketModal(todayPickets?.day_of_week)}
                className="min-h-[42px] px-3.5 rounded-full bg-[#1F8449] text-white text-sm font-extrabold inline-flex items-center gap-1.5 shadow-xs hover:bg-[#196E3C] active:scale-95 transition shrink-0 cursor-pointer"
              >
                <Plus className="w-4.5 h-4.5" aria-hidden="true" />
                <span>Tambah</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Shift Sekolah */}
              <div className="rounded-2xl bg-[#E7F5FF] border border-[#B3DDFC] p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[#075985]">
                  <School className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
                  <span>Shift Sekolah</span>
                </div>
                {todayPickets && todayPickets.sekolah.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {todayPickets.sekolah.map((p) => (
                      <span
                        key={p.id}
                        className="px-3 py-1.5 rounded-xl bg-[#FFFFFF] text-[15px] font-extrabold text-[#123321] shadow-2xs"
                      >
                        {p.pic_name}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm font-medium text-[#3B6A86]">
                    Belum ada petugas hari ini
                  </p>
                )}
              </div>

              {/* Shift Libur */}
              <div className="rounded-2xl bg-[#FEF5D6] border border-[#F5CF6E] p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[#92400E]">
                  <Sun className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
                  <span>Shift Libur</span>
                </div>
                {todayPickets && todayPickets.libur.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {todayPickets.libur.map((p) => (
                      <span
                        key={p.id}
                        className="px-3 py-1.5 rounded-xl bg-[#FFFFFF] text-[15px] font-extrabold text-[#123321] shadow-2xs"
                      >
                        {p.pic_name}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm font-medium text-[#8A5A12]">
                    Belum ada kader cadangan
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Jadwal Mingguan */}
          <section className="rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-4 sm:p-5 space-y-3.5 shadow-[0_2px_10px_rgba(20,41,30,0.03)]">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-lg font-extrabold text-[#14291E]">
                Jadwal Senin – Minggu
              </h2>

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
                      className={`min-h-[38px] px-3 rounded-full text-[13px] font-bold border transition cursor-pointer ${
                        active
                          ? "bg-[#1F8449] text-white border-[#1F8449]"
                          : "bg-[#F6FAF4] text-[#2F4D3C] border-[#D5E6DA] hover:bg-[#EAF6EE]"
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
                    className={`rounded-2xl border p-3.5 space-y-2.5 ${
                      isToday
                        ? "bg-[#EDF9F0] border-[#66BA83]"
                        : "bg-[#F8FBF8] border-[#E0ECE3]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-extrabold text-[#14291E]">
                          {day}
                        </h3>
                        {isToday && (
                          <span className="px-2.5 py-0.5 rounded-full text-[13px] font-extrabold bg-[#1F8449] text-white">
                            Hari Ini
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openAddPicketModal(day)}
                        className="min-h-[34px] px-2.5 rounded-xl bg-[#FFFFFF] border border-[#C6E4D0] text-[13px] font-extrabold text-[#1E7E45] inline-flex items-center gap-1 hover:bg-[#E7F6EC] cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Tambah</span>
                      </button>
                    </div>

                    {items.length === 0 ? (
                      <p className="text-sm text-[#5D7667]">
                        Belum ada petugas.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {items.map((picket) => (
                          <li
                            key={picket.id}
                            className="rounded-2xl bg-[#FFFFFF] border border-[#DCEAE0] px-3.5 py-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`px-2.5 py-1 rounded-full text-[13px] font-bold shrink-0 ${
                                  picket.shift_type === "sekolah"
                                    ? "bg-[#E0F2FE] text-[#075985]"
                                    : "bg-[#FEF3C7] text-[#92400E]"
                                }`}
                              >
                                {picket.shift_type === "sekolah"
                                  ? "Sekolah"
                                  : "Libur"}
                              </span>
                              <span className="text-[15px] font-bold text-[#14291E] truncate">
                                {picket.pic_name}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditPicketModal(picket)}
                                aria-label={`Edit ${picket.pic_name}`}
                                className="w-10 h-10 rounded-xl bg-[#F4FAF6] border border-[#D4E6DA] text-[#355A44] hover:text-[#1F8449] inline-flex items-center justify-center cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setModalError(null);
                                  setDeletingPicket(picket);
                                }}
                                aria-label={`Hapus ${picket.pic_name}`}
                                className="w-10 h-10 rounded-xl bg-[#FEE7E5] border border-[#F8C2BD] text-[#DC2626] hover:bg-[#FDD5D1] inline-flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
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

      {/* ==================== SHEET: DETAIL & AKSI BOKS ==================== */}
      {selectedBox && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="box-detail-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedBox(null);
          }}
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-5 space-y-4 max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <MaggotCircleIcon
                  variant={
                    !selectedBox.is_active || !selectedBox.active_batch
                      ? "empty"
                      : selectedBox.active_batch.phase
                  }
                  className="w-14 h-14 shrink-0"
                />
                <div className="min-w-0">
                  <h3
                    id="box-detail-title"
                    className="text-xl font-extrabold text-[#123321] truncate"
                  >
                    {selectedBox.name}
                  </h3>
                  <p className="text-sm font-semibold text-[#4B6656]">
                    {selectedBox.code} • {selectedBox.rack_group}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBox(null)}
                aria-label="Tutup"
                className="w-10 h-10 rounded-full bg-[#F1F6F3] text-[#4B6656] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!selectedBox.is_active ? (
              <div className="space-y-3">
                <div className="rounded-2xl bg-[#F4F6F5] border border-[#DCE4DF] p-4 text-sm font-medium text-[#4B6656]">
                  Boks ini sedang nonaktif. Riwayat panen sebelumnya tetap aman
                  tersimpan.
                </div>
                <button
                  type="button"
                  disabled={reactivatingBoxId === selectedBox.id}
                  onClick={() => void handleQuickReactivateBox(selectedBox)}
                  className="w-full min-h-[50px] rounded-2xl bg-[#1F8449] text-white text-base font-extrabold inline-flex items-center justify-center gap-2 hover:bg-[#196E3C] cursor-pointer disabled:opacity-60"
                >
                  <RotateCcw className="w-5 h-5" />
                  <span>
                    {reactivatingBoxId === selectedBox.id
                      ? "Mengaktifkan..."
                      : "Aktifkan Boks Kembali"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => openEditBoxModal(selectedBox)}
                  className="w-full min-h-[48px] rounded-2xl bg-[#F3F8F5] border border-[#D4E6DA] text-[#1C4D30] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                  <span>Ubah Nama / Rak Boks</span>
                </button>
              </div>
            ) : selectedBox.active_batch ? (
              (() => {
                const batch = selectedBox.active_batch;
                const visual = getBoxCardVisual(batch.phase, batch.age_days);
                return (
                  <div className="space-y-3.5">
                    <div className="rounded-2xl bg-[#F6FAF4] border border-[#DCEAE0] p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-3 py-1 rounded-full text-[13px] font-extrabold ${visual.phaseBadge}`}
                        >
                          {visual.phaseLabel}
                        </span>
                        <span className="text-lg font-extrabold text-[#123321]">
                          Hari ke-{batch.age_days} / 21
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-sm font-semibold text-[#3C5647] pt-1">
                        <div>
                          Mulai:{" "}
                          <strong className="text-[#123321]">
                            {formatDateId(batch.start_date)}
                          </strong>
                        </div>
                        <div>
                          Telur:{" "}
                          <strong className="text-[#123321]">
                            {batch.egg_gram !== null
                              ? `${batch.egg_gram} gram`
                              : "-"}
                          </strong>
                        </div>
                      </div>

                      <p className="rounded-xl bg-[#FFFFFF] border border-[#DCEAE0] px-3.5 py-2.5 text-sm font-medium text-[#24402F] leading-relaxed">
                        {batch.reminder_text}
                      </p>

                      {batch.notes && (
                        <p className="text-sm text-[#4B6656]">
                          <strong>Catatan:</strong> {batch.notes}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() => openHarvestModal(selectedBox)}
                        className="w-full min-h-[52px] rounded-2xl bg-[#1F8449] text-white text-base font-extrabold inline-flex items-center justify-center gap-2 hover:bg-[#196E3C] active:scale-[0.99] transition cursor-pointer"
                      >
                        <PackageCheck className="w-5 h-5" aria-hidden="true" />
                        <span>Tandai Sudah Panen</span>
                      </button>

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => openManageBatchModal(selectedBox)}
                          className="min-h-[48px] px-3 rounded-2xl bg-[#DFF1FE] border border-[#B3DDFC] text-[#075985] text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" aria-hidden="true" />
                          <span>Catatan / Batal</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditBoxModal(selectedBox)}
                          className="min-h-[48px] px-3 rounded-2xl bg-[#F3F8F5] border border-[#D4E6DA] text-[#1F5A37] text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                          <span>Ubah Boks</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="space-y-3">
                <div className="rounded-2xl bg-[#F4FAF5] border border-[#DCEAE0] p-4 text-center space-y-1">
                  <p className="text-base font-extrabold text-[#165C33]">
                    Boks Kosong — Siap Diisi
                  </p>
                  <p className="text-sm text-[#4B6656]">
                    Mulai siklus baru saat telur BSF dimasukkan ke boks ini.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openStartBatchModal(selectedBox)}
                  className="w-full min-h-[52px] rounded-2xl bg-[#1F8449] text-white text-base font-extrabold inline-flex items-center justify-center gap-2 hover:bg-[#196E3C] active:scale-[0.99] transition cursor-pointer"
                >
                  <Play className="w-5 h-5" aria-hidden="true" />
                  <span>Mulai Siklus Baru</span>
                </button>

                <button
                  type="button"
                  onClick={() => openEditBoxModal(selectedBox)}
                  className="w-full min-h-[48px] rounded-2xl bg-[#F3F8F5] border border-[#D4E6DA] text-[#1F5A37] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Pencil className="w-4 h-4" aria-hidden="true" />
                  <span>Ubah Nama / Rak Boks</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODAL: DETAIL PENGINGAT PENTING ==================== */}
      {showRemindersModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reminders-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowRemindersModal(false);
          }}
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-5 space-y-4 max-h-[85vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-2xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center">
                  <Bell className="w-5 h-5" aria-hidden="true" />
                </span>
                <h3
                  id="reminders-modal-title"
                  className="text-lg font-extrabold text-[#14291E]"
                >
                  Pengingat ({reminders.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRemindersModal(false)}
                aria-label="Tutup"
                className="w-10 h-10 rounded-full bg-[#F1F6F3] text-[#4B6656] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <ul className="space-y-2.5">
              {reminders.map((item) => {
                const badge = getReminderBadge(item.severity);
                return (
                  <li
                    key={`${item.batch_id}-${item.category}-${item.kasgot_ready_date ?? ""}`}
                    className={`rounded-2xl border p-3.5 space-y-1.5 ${badge.rowClass}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-extrabold text-[#14291E]">
                        {item.box_name} • H{item.age_days}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[13px] font-bold ${badge.badgeClass}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#2A3F32] leading-relaxed">
                      {item.reminder_text}
                    </p>
                  </li>
                );
              })}
            </ul>

            <button
              type="button"
              onClick={() => setShowRemindersModal(false)}
              className="w-full min-h-[48px] rounded-2xl bg-[#1F8449] text-white text-base font-extrabold cursor-pointer"
            >
              Tutup
            </button>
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
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-5 space-y-4 max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between">
              <h3
                id="add-box-title"
                className="text-lg font-extrabold text-[#14291E]"
              >
                Tambah Boks Baru
              </h3>
              <button
                type="button"
                onClick={() => setShowAddBoxModal(false)}
                aria-label="Tutup"
                className="w-10 h-10 rounded-full bg-[#F1F6F3] text-[#4B6656] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <p className="rounded-2xl bg-[#FEE7E5] border border-[#F7B2AC] px-3.5 py-2.5 text-sm font-bold text-[#B91C1C]">
                {modalError}
              </p>
            )}

            <form
              onSubmit={(e) => void handleCreateBox(e)}
              className="space-y-3.5"
            >
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-[#14291E]">
                  Kode Boks
                </label>
                <input
                  type="text"
                  required
                  value={addBoxCode}
                  onChange={(e) => setAddBoxCode(e.target.value)}
                  placeholder="Contoh: BOX-13"
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-[#F6FAF4] border border-[#C6DFD1] text-base font-semibold text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-[#14291E]">
                  Nama Boks
                </label>
                <input
                  type="text"
                  required
                  value={addBoxName}
                  onChange={(e) => setAddBoxName(e.target.value)}
                  placeholder="Contoh: Boks 13"
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-[#F6FAF4] border border-[#C6DFD1] text-base font-semibold text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-[#14291E]">
                  Lokasi Rak
                </label>
                <input
                  type="text"
                  required
                  value={addBoxRack}
                  onChange={(e) => setAddBoxRack(e.target.value)}
                  placeholder="Contoh: Rak E"
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-[#F6FAF4] border border-[#C6DFD1] text-base font-semibold text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                />
                {rackGroups.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {rackGroups.map((rack) => (
                      <button
                        key={rack}
                        type="button"
                        onClick={() => setAddBoxRack(rack)}
                        className={`px-3 py-1.5 rounded-full text-[13px] font-bold border cursor-pointer ${
                          addBoxRack === rack
                            ? "bg-[#1F8449] text-white border-[#1F8449]"
                            : "bg-[#E7F5EC] text-[#1B6E3D] border-[#C3E5CE]"
                        }`}
                      >
                        {rack}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddBoxModal(false)}
                  className="min-h-[48px] rounded-2xl bg-[#F2F6F3] text-base font-bold text-[#4B6656] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingBox}
                  className="min-h-[48px] rounded-2xl bg-[#1F8449] text-white text-base font-extrabold hover:bg-[#196E3C] disabled:opacity-60 cursor-pointer"
                >
                  {isSubmittingBox ? "Menyimpan..." : "Simpan"}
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
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3
                  id="edit-box-title"
                  className="text-lg font-extrabold text-[#14291E]"
                >
                  Ubah {editingBox.name}
                </h3>
                <p className="text-sm font-semibold text-[#4B6656]">
                  Kode: {editingBox.code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingBox(null)}
                aria-label="Tutup"
                className="w-10 h-10 rounded-full bg-[#F1F6F3] text-[#4B6656] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <p className="rounded-2xl bg-[#FEE7E5] border border-[#F7B2AC] px-3.5 py-2.5 text-sm font-bold text-[#B91C1C]">
                {modalError}
              </p>
            )}

            <form
              onSubmit={(e) => void handleUpdateBox(e)}
              className="space-y-3.5"
            >
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-[#14291E]">
                  Nama Boks
                </label>
                <input
                  type="text"
                  required
                  value={editBoxName}
                  onChange={(e) => setEditBoxName(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-[#F6FAF4] border border-[#C6DFD1] text-base font-semibold text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-[#14291E]">
                  Lokasi Rak
                </label>
                <input
                  type="text"
                  required
                  value={editBoxRack}
                  onChange={(e) => setEditBoxRack(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-[#F6FAF4] border border-[#C6DFD1] text-base font-semibold text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                />
              </div>

              <div className="rounded-2xl bg-[#F6FAF4] border border-[#DCEAE0] p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-extrabold text-[#14291E]">
                    Status Boks
                  </p>
                  <p className="text-[13px] text-[#4B6656]">
                    Matikan jika boks rusak
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditBoxActive((prev) => !prev)}
                  className={`min-h-[42px] px-3.5 rounded-2xl text-sm font-extrabold inline-flex items-center gap-1.5 border shrink-0 cursor-pointer ${
                    editBoxActive
                      ? "bg-[#E2F5E8] text-[#1A6E3C] border-[#B6E3C6]"
                      : "bg-[#FEE7E5] text-[#C82323] border-[#F7B2AC]"
                  }`}
                >
                  <Power className="w-4 h-4" />
                  <span>{editBoxActive ? "Aktif" : "Nonaktif"}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingBox(null)}
                  className="min-h-[48px] rounded-2xl bg-[#F2F6F3] text-base font-bold text-[#4B6656] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingBox}
                  className="min-h-[48px] rounded-2xl bg-[#1F8449] text-white text-base font-extrabold hover:bg-[#196E3C] disabled:opacity-60 cursor-pointer"
                >
                  {isSubmittingBox ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: MULAI SIKLUS BARU ==================== */}
      {startingBatchBox && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="start-batch-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3
                  id="start-batch-title"
                  className="text-lg font-extrabold text-[#14291E]"
                >
                  Mulai Siklus — {startingBatchBox.name}
                </h3>
                <p className="text-sm font-semibold text-[#4B6656]">
                  {startingBatchBox.rack_group}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStartingBatchBox(null)}
                aria-label="Tutup"
                className="w-10 h-10 rounded-full bg-[#F1F6F3] text-[#4B6656] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <p className="rounded-2xl bg-[#FEE7E5] border border-[#F7B2AC] px-3.5 py-2.5 text-sm font-bold text-[#B91C1C]">
                {modalError}
              </p>
            )}

            <form
              onSubmit={(e) => void handleStartBatch(e)}
              className="space-y-3.5"
            >
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-[#14291E]">
                  Tanggal Mulai (Hari ke-1)
                </label>
                <input
                  type="date"
                  required
                  value={batchStartDate}
                  onChange={(e) => setBatchStartDate(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-[#F6FAF4] border border-[#C6DFD1] text-base font-semibold text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-[#14291E]">
                  Jumlah Telur (gram)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={batchEggGram}
                  onChange={(e) => setBatchEggGram(e.target.value)}
                  placeholder="Contoh: 3"
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-[#F6FAF4] border border-[#C6DFD1] text-base font-semibold text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-[#14291E]">
                  Catatan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={batchNotes}
                  onChange={(e) => setBatchNotes(e.target.value)}
                  placeholder="Misal: Telur dari kandang kawin A"
                  className="w-full p-3.5 rounded-2xl bg-[#F6FAF4] border border-[#C6DFD1] text-base text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setStartingBatchBox(null)}
                  className="min-h-[48px] rounded-2xl bg-[#F2F6F3] text-base font-bold text-[#4B6656] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingBatch}
                  className="min-h-[48px] rounded-2xl bg-[#1F8449] text-white text-base font-extrabold hover:bg-[#196E3C] disabled:opacity-60 cursor-pointer"
                >
                  {isSubmittingBatch ? "Memulai..." : "Mulai Siklus"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: KONFIRMASI PANEN ==================== */}
      {harvestingBox && harvestingBox.active_batch && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="harvest-batch-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3
                  id="harvest-batch-title"
                  className="text-lg font-extrabold text-[#14291E]"
                >
                  Panen {harvestingBox.name}
                </h3>
                <p className="text-sm font-semibold text-[#1E7E45]">
                  Umur larva: Hari ke-{harvestingBox.active_batch.age_days}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHarvestingBox(null)}
                aria-label="Tutup"
                className="w-10 h-10 rounded-full bg-[#F1F6F3] text-[#4B6656] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#E7F6EC] border border-[#B8E3C6] p-3.5 text-sm font-semibold text-[#165C33] leading-relaxed">
              Sisihkan sekitar <strong>10% prepupa</strong> ke kandang kawin
              agar telur terus tersedia.
            </div>

            {modalError && (
              <p className="rounded-2xl bg-[#FEE7E5] border border-[#F7B2AC] px-3.5 py-2.5 text-sm font-bold text-[#B91C1C]">
                {modalError}
              </p>
            )}

            <form
              onSubmit={(e) => void handleConfirmHarvest(e)}
              className="space-y-3.5"
            >
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-[#14291E]">
                  Tanggal Panen
                </label>
                <input
                  type="date"
                  required
                  value={harvestDate}
                  onChange={(e) => setHarvestDate(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-[#F6FAF4] border border-[#C6DFD1] text-base font-semibold text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-[#14291E]">
                  Catatan Panen (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={harvestNotes}
                  onChange={(e) => setHarvestNotes(e.target.value)}
                  placeholder="Misal: Larva gemuk, siap disangrai"
                  className="w-full p-3.5 rounded-2xl bg-[#F6FAF4] border border-[#C6DFD1] text-base text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setHarvestingBox(null)}
                  className="min-h-[48px] rounded-2xl bg-[#F2F6F3] text-base font-bold text-[#4B6656] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingBatch}
                  className="min-h-[48px] rounded-2xl bg-[#1F8449] text-white text-base font-extrabold hover:bg-[#196E3C] disabled:opacity-60 cursor-pointer"
                >
                  {isSubmittingBatch ? "Menyimpan..." : "Selesai Panen"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: KELOLA CATATAN / BATAL SIKLUS ==================== */}
      {managingBox && managingBox.active_batch && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="manage-batch-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3
                  id="manage-batch-title"
                  className="text-lg font-extrabold text-[#14291E]"
                >
                  Catatan {managingBox.name}
                </h3>
                <p className="text-sm font-semibold text-[#4B6656]">
                  Hari ke-{managingBox.active_batch.age_days}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManagingBox(null)}
                aria-label="Tutup"
                className="w-10 h-10 rounded-full bg-[#F1F6F3] text-[#4B6656] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <p className="rounded-2xl bg-[#FEE7E5] border border-[#F7B2AC] px-3.5 py-2.5 text-sm font-bold text-[#B91C1C]">
                {modalError}
              </p>
            )}

            <form
              onSubmit={(e) => void handleSaveBatchNotes(e)}
              className="space-y-3.5"
            >
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-[#14291E]">
                  Catatan Harian
                </label>
                <textarea
                  rows={3}
                  value={manageNotes}
                  onChange={(e) => setManageNotes(e.target.value)}
                  placeholder="Tulis catatan kondisi pakan atau larva..."
                  className="w-full p-3.5 rounded-2xl bg-[#F6FAF4] border border-[#C6DFD1] text-base text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmittingBatch}
                className="w-full min-h-[48px] rounded-2xl bg-[#1F8449] text-white text-base font-extrabold hover:bg-[#196E3C] disabled:opacity-60 cursor-pointer"
              >
                {isSubmittingBatch ? "Menyimpan..." : "Simpan Catatan"}
              </button>
            </form>

            <div className="pt-3 border-t border-[#E6EFEA]">
              {!confirmCancelBatch ? (
                <button
                  type="button"
                  onClick={() => setConfirmCancelBatch(true)}
                  className="w-full min-h-[46px] rounded-2xl bg-[#FEE7E5] border border-[#F7B2AC] text-[#C82323] text-sm font-extrabold hover:bg-[#FDD8D5] cursor-pointer"
                >
                  Batalkan Siklus Ini
                </button>
              ) : (
                <div className="rounded-2xl bg-[#FEE7E5] border border-[#F7B2AC] p-3.5 space-y-3">
                  <p className="text-sm font-bold text-[#8F1D1D]">
                    Yakin membatalkan siklus di {managingBox.name}? Boks akan
                    kembali kosong.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmCancelBatch(false)}
                      className="min-h-[42px] rounded-xl bg-[#FFFFFF] text-sm font-bold text-[#4B6656] cursor-pointer"
                    >
                      Tidak
                    </button>
                    <button
                      type="button"
                      disabled={isSubmittingBatch}
                      onClick={() => void handleCancelBatch()}
                      className="min-h-[42px] rounded-xl bg-[#DC2626] text-white text-sm font-extrabold hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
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
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3
                id="picket-modal-title"
                className="text-lg font-extrabold text-[#14291E]"
              >
                {editingPicket ? "Ubah Jadwal Piket" : "Tambah Jadwal Piket"}
              </h3>
              <button
                type="button"
                onClick={() => setShowPicketModal(false)}
                aria-label="Tutup"
                className="w-10 h-10 rounded-full bg-[#F1F6F3] text-[#4B6656] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <p className="rounded-2xl bg-[#FEE7E5] border border-[#F7B2AC] px-3.5 py-2.5 text-sm font-bold text-[#B91C1C]">
                {modalError}
              </p>
            )}

            <form
              onSubmit={(e) => void handleSubmitPicket(e)}
              className="space-y-3.5"
            >
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-[#14291E]">
                  Hari
                </label>
                <select
                  value={picketDay}
                  onChange={(e) => setPicketDay(e.target.value as DayOfWeek)}
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-[#F6FAF4] border border-[#C6DFD1] text-base font-bold text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                >
                  {DAYS_OF_WEEK.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-[#14291E]">
                  Nama Petugas / Ibu Kader
                </label>
                <input
                  type="text"
                  required
                  value={picketName}
                  onChange={(e) => setPicketName(e.target.value)}
                  placeholder="Contoh: Bu Siti"
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-[#F6FAF4] border border-[#C6DFD1] text-base font-semibold text-[#14291E] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-sm font-bold text-[#14291E]">
                  Jenis Shift
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPicketShift("sekolah")}
                    className={`min-h-[48px] px-3 rounded-2xl text-sm font-extrabold border inline-flex items-center justify-center gap-2 cursor-pointer ${
                      picketShift === "sekolah"
                        ? "bg-[#0284C7] text-white border-[#0284C7]"
                        : "bg-[#F6FAF4] text-[#14291E] border-[#DCEAE0]"
                    }`}
                  >
                    <School className="w-4.5 h-4.5" />
                    <span>Sekolah</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPicketShift("libur")}
                    className={`min-h-[48px] px-3 rounded-2xl text-sm font-extrabold border inline-flex items-center justify-center gap-2 cursor-pointer ${
                      picketShift === "libur"
                        ? "bg-[#D97706] text-white border-[#D97706]"
                        : "bg-[#F6FAF4] text-[#14291E] border-[#DCEAE0]"
                    }`}
                  >
                    <Sun className="w-4.5 h-4.5" />
                    <span>Libur</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPicketModal(false)}
                  className="min-h-[48px] rounded-2xl bg-[#F2F6F3] text-base font-bold text-[#4B6656] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPicket}
                  className="min-h-[48px] rounded-2xl bg-[#1F8449] text-white text-base font-extrabold hover:bg-[#196E3C] disabled:opacity-60 cursor-pointer"
                >
                  {isSubmittingPicket ? "Menyimpan..." : "Simpan"}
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
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-5 space-y-4 shadow-xl">
            <h3
              id="delete-picket-title"
              className="text-lg font-extrabold text-[#14291E]"
            >
              Hapus Jadwal Piket?
            </h3>
            <p className="text-base text-[#4B6656]">
              Hapus{" "}
              <strong className="text-[#14291E]">
                {deletingPicket.pic_name}
              </strong>{" "}
              dari hari{" "}
              <strong className="text-[#14291E]">
                {deletingPicket.day_of_week}
              </strong>
              ?
            </p>
            {modalError && (
              <p className="rounded-2xl bg-[#FEE7E5] border border-[#F7B2AC] px-3.5 py-2.5 text-sm font-bold text-[#B91C1C]">
                {modalError}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingPicket(null)}
                className="min-h-[48px] rounded-2xl bg-[#F2F6F3] text-base font-bold text-[#4B6656] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSubmittingPicket}
                onClick={() => void handleConfirmDeletePicket()}
                className="min-h-[48px] rounded-2xl bg-[#DC2626] text-white text-base font-extrabold hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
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
