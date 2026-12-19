import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  Flame,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  Wrench,
  X,
} from "lucide-react";

import {
  ApiError,
  createCashTransaction,
  createK3Log,
  deleteCashTransaction,
  deleteK3Log,
  downloadReportCsv,
  getCashTransactions,
  getK3Logs,
  getReportSummary,
} from "../lib/api";
import {
  formatDateId,
  formatDecimal,
  formatRupiah,
  getTodayWibIso,
} from "../lib/format";
import type {
  CashListResponse,
  CashTxType,
  K3ListResponse,
  ReportDataset,
  ReportSummaryResponse,
} from "../types/api";

export type FinanceSubTab = "cash" | "k3";

interface FinanceK3PageProps {
  refreshSignal: number;
  initialSubTab?: FinanceSubTab;
  onRefreshingChange: (refreshing: boolean) => void;
}

const STORAGE_LAST_PIC = "mago_last_waste_pic";

const QUICK_AMOUNTS_RP = [
  { label: "25 rb", value: 25_000 },
  { label: "50 rb", value: 50_000 },
  { label: "100 rb", value: 100_000 },
  { label: "200 rb", value: 200_000 },
];

const INCOME_CATEGORIES = [
  "Maggot Segar",
  "Maggot Kering",
  "Pupuk Kasgot",
  "Lainnya",
];

const EXPENSE_CATEGORIES = [
  "LPG 3 kg Roaster",
  "Listrik PLN",
  "Kemasan",
  "Perawatan Alat",
  "Lainnya",
];

const K3_ITEMS = [
  {
    key: "gloves_mask" as const,
    label: "Pakai sarung tangan & masker",
    badge: null,
  },
  {
    key: "handwash" as const,
    label: "Cuci tangan pakai sabun",
    badge: null,
  },
  {
    key: "box_hygiene" as const,
    label: "Area boks & rak bersih",
    badge: null,
  },
  {
    key: "gas_hose_safe" as const,
    label: "Selang & regulator gas aman",
    badge: "Wajib Sangrai",
  },
];

const SOP_SECTIONS = [
  {
    id: "sop-biopond",
    title: "1. Jaga Suhu & Kelembapan Kandang",
    dotColor: "bg-[#1F8449]",
    points: [
      "Kondisi nyaman: Suhu 27–30°C dan Kelembapan 60–70%.",
      "Terlalu panas (>30°C): buka jaring/ventilasi dan aduk tipis media.",
      "Terlalu kering (<60%): semprot air tipis atau tambah sayur berair.",
      "Terlalu basah (>75%): tabur dedak kering dan kurangi sampah berkuah.",
    ],
  },
  {
    id: "sop-panen",
    title: "2. Panen (Hari 18–21) & Sisihkan 10%",
    dotColor: "bg-[#D97706]",
    points: [
      "Panen saat maggot umur 18–21 hari sebelum berubah hitam keras.",
      "Sisihkan 10% prepupa sehat ke kandang kawin agar telur terus ada.",
      "Ayak maggot segar, timbang, lalu catat di menu Logbook → Panen.",
      "Balik sisa Kasgot 7–14 hari sampai kering gembur sebelum dikemas.",
    ],
  },
  {
    id: "sop-roaster",
    title: "3. Aman Pakai Roaster & Kompor Gas",
    dotColor: "bg-[#DC2626]",
    points: [
      "Cek selang, klem, dan regulator LPG 3 kg dulu sebelum menyalakan api.",
      "Taruh tabung gas di tempat terbuka yang lancar udaranya.",
      "Pakai api kecil–sedang dan putar drum agar maggot matang merata.",
      "Setelah selesai, tutup regulator gas dan tunggu dingin sebelum dicuci.",
    ],
  },
];

const SECONDARY_EXPORTS: { dataset: ReportDataset; label: string }[] = [
  { dataset: "waste", label: "Sampah" },
  { dataset: "harvests", label: "Panen" },
  { dataset: "pond_trials", label: "Uji Kolam" },
  { dataset: "cash", label: "Buku Kas" },
  { dataset: "sensor", label: "Data Suhu" },
  { dataset: "k3", label: "Log K3" },
];

function computeSplitPreview(amountRp: number) {
  const kader = Math.round(amountRp * 0.6);
  const lembaga = Math.round(amountRp * 0.2);
  const ops = amountRp - kader - lembaga;
  return { kader, lembaga, ops };
}

function readStoredPic(): string {
  try {
    return window.localStorage.getItem(STORAGE_LAST_PIC) ?? "";
  } catch {
    return "";
  }
}

function writeStoredPic(value: string): void {
  try {
    if (value.trim()) {
      window.localStorage.setItem(STORAGE_LAST_PIC, value.trim());
    }
  } catch {
    // Ignore restricted storage
  }
}

export function FinanceK3Page({
  refreshSignal,
  initialSubTab = "cash",
  onRefreshingChange,
}: FinanceK3PageProps) {
  const [subTab, setSubTab] = useState<FinanceSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [txFilter, setTxFilter] = useState<CashTxType | "">("");
  const [cashData, setCashData] = useState<CashListResponse | null>(null);

  // Cash form states
  const [txType, setTxType] = useState<CashTxType>("income");
  const [txDate, setTxDate] = useState(getTodayWibIso);
  const [category, setCategory] = useState(INCOME_CATEGORIES[0]);
  const [amountInput, setAmountInput] = useState("");
  const [description, setDescription] = useState("");
  const [showCashExtras, setShowCashExtras] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Delete confirmation (Cash)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // K3 & Reports states
  const [k3Loading, setK3Loading] = useState(true);
  const [k3Error, setK3Error] = useState<string | null>(null);
  const [k3Feedback, setK3Feedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [k3Data, setK3Data] = useState<K3ListResponse | null>(null);
  const [reportSummary, setReportSummary] =
    useState<ReportSummaryResponse | null>(null);

  // K3 form states
  const [checkDate, setCheckDate] = useState(getTodayWibIso);
  const [picName, setPicName] = useState(readStoredPic);
  const [glovesMask, setGlovesMask] = useState(false);
  const [handwash, setHandwash] = useState(false);
  const [boxHygiene, setBoxHygiene] = useState(false);
  const [gasHoseSafe, setGasHoseSafe] = useState(false);
  const [k3Notes, setK3Notes] = useState("");
  const [showK3Extras, setShowK3Extras] = useState(false);
  const [k3Submitting, setK3Submitting] = useState(false);

  // K3 Delete confirmation
  const [confirmDeleteK3Id, setConfirmDeleteK3Id] = useState<number | null>(
    null,
  );
  const [deletingK3Id, setDeletingK3Id] = useState<number | null>(null);

  // SOP & Export collapsibles (collapsed by default to reduce clutter)
  const [openSopId, setOpenSopId] = useState<string | null>(null);
  const [showTableExports, setShowTableExports] = useState(false);

  // CSV export loading & feedback
  const [exportingDataset, setExportingDataset] =
    useState<ReportDataset | null>(null);
  const [exportFeedback, setExportFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!feedback || feedback.type !== "success") return;
    const timer = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  useEffect(() => {
    if (!k3Feedback || k3Feedback.type !== "success") return;
    const timer = window.setTimeout(() => setK3Feedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [k3Feedback]);

  const loadCash = useCallback(
    async (filter: CashTxType | "" = txFilter) => {
      onRefreshingChange(true);
      setErrorMessage(null);
      try {
        const res = await getCashTransactions({ txType: filter });
        setCashData(res);
      } catch (err) {
        setErrorMessage(
          err instanceof ApiError
            ? err.message
            : "Gagal memuat data buku kas.",
        );
      } finally {
        setLoading(false);
        onRefreshingChange(false);
      }
    },
    [onRefreshingChange, txFilter],
  );

  const loadK3AndReports = useCallback(async () => {
    onRefreshingChange(true);
    setK3Error(null);
    try {
      const [k3Res, summaryRes] = await Promise.all([
        getK3Logs(30),
        getReportSummary(),
      ]);
      setK3Data(k3Res);
      setReportSummary(summaryRes);
    } catch (err) {
      setK3Error(
        err instanceof ApiError
          ? err.message
          : "Gagal memuat data K3 dan laporan.",
      );
    } finally {
      setK3Loading(false);
      onRefreshingChange(false);
    }
  }, [onRefreshingChange]);

  useEffect(() => {
    if (subTab === "cash") {
      void loadCash(txFilter);
    } else {
      void loadK3AndReports();
    }
  }, [loadCash, loadK3AndReports, refreshSignal, subTab, txFilter]);

  function handleSwitchTxType(nextType: CashTxType) {
    setTxType(nextType);
    setCategory(
      nextType === "income" ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0],
    );
    setFeedback(null);
  }

  const parsedAmount = useMemo(() => {
    const cleaned = amountInput.replace(/[^\d]/g, "");
    const n = parseInt(cleaned, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [amountInput]);

  const splitPreview = useMemo(
    () =>
      txType === "income" && parsedAmount > 0
        ? computeSplitPreview(parsedAmount)
        : null,
    [txType, parsedAmount],
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (parsedAmount <= 0) {
      setFeedback({
        type: "error",
        text: "Isi nominal uang lebih dari Rp 0 ya.",
      });
      return;
    }

    if (!category.trim()) {
      setFeedback({
        type: "error",
        text: "Pilih kategori dulu ya.",
      });
      return;
    }

    setSubmitting(true);
    try {
      await createCashTransaction({
        tx_date: txDate || getTodayWibIso(),
        tx_type: txType,
        category: category.trim(),
        amount_rp: parsedAmount,
        description: description.trim() || null,
      });
      setAmountInput("");
      setDescription("");
      setShowCashExtras(false);
      setFeedback({
        type: "success",
        text:
          txType === "income"
            ? `Pemasukan ${formatRupiah(parsedAmount)} tersimpan & otomatis dibagi 60:20:20!`
            : `Pengeluaran ${formatRupiah(parsedAmount)} tersimpan.`,
      });
      await loadCash(txFilter);
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Gagal menyimpan transaksi kas.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: number) {
    setDeletingId(id);
    setFeedback(null);
    try {
      await deleteCashTransaction(id);
      setConfirmDeleteId(null);
      setFeedback({ type: "success", text: "Catatan kas dihapus." });
      await loadCash(txFilter);
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Gagal menghapus catatan kas.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  function getK3FieldValue(
    key: "gloves_mask" | "handwash" | "box_hygiene" | "gas_hose_safe",
  ): boolean {
    switch (key) {
      case "gloves_mask":
        return glovesMask;
      case "handwash":
        return handwash;
      case "box_hygiene":
        return boxHygiene;
      case "gas_hose_safe":
        return gasHoseSafe;
    }
  }

  function toggleK3Field(
    key: "gloves_mask" | "handwash" | "box_hygiene" | "gas_hose_safe",
  ) {
    switch (key) {
      case "gloves_mask":
        setGlovesMask((prev) => !prev);
        break;
      case "handwash":
        setHandwash((prev) => !prev);
        break;
      case "box_hygiene":
        setBoxHygiene((prev) => !prev);
        break;
      case "gas_hose_safe":
        setGasHoseSafe((prev) => !prev);
        break;
    }
  }

  async function handleK3Submit(e: FormEvent) {
    e.preventDefault();
    setK3Feedback(null);

    if (!picName.trim()) {
      setK3Feedback({
        type: "error",
        text: "Isi nama petugas yang mengecek dulu ya.",
      });
      return;
    }

    setK3Submitting(true);
    try {
      const saved = await createK3Log({
        check_date: checkDate || getTodayWibIso(),
        pic_name: picName.trim(),
        gloves_mask: glovesMask,
        handwash,
        box_hygiene: boxHygiene,
        gas_hose_safe: gasHoseSafe,
        notes: k3Notes.trim() || null,
      });
      writeStoredPic(picName);
      setGlovesMask(false);
      setHandwash(false);
      setBoxHygiene(false);
      setGasHoseSafe(false);
      setK3Notes("");
      setShowK3Extras(false);
      setK3Feedback({
        type: "success",
        text: saved.all_safe
          ? "Cek K3 tersimpan — semua aman!"
          : "Cek K3 tersimpan. Pastikan poin yang belum dicek segera dirapikan.",
      });
      await loadK3AndReports();
    } catch (err) {
      setK3Feedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Gagal menyimpan cek K3.",
      });
    } finally {
      setK3Submitting(false);
    }
  }

  async function handleDeleteK3(id: number) {
    setDeletingK3Id(id);
    setK3Feedback(null);
    try {
      await deleteK3Log(id);
      setConfirmDeleteK3Id(null);
      setK3Feedback({ type: "success", text: "Catatan K3 dihapus." });
      await loadK3AndReports();
    } catch (err) {
      setK3Feedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Gagal menghapus catatan K3.",
      });
    } finally {
      setDeletingK3Id(null);
    }
  }

  async function handleExportCsv(dataset: ReportDataset) {
    setExportingDataset(dataset);
    setExportFeedback(null);
    try {
      const filename = await downloadReportCsv(dataset);
      setExportFeedback({
        type: "success",
        text: `File ${filename} berhasil diunduh!`,
      });
    } catch (err) {
      setExportFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Gagal mengunduh file Excel/CSV.",
      });
    } finally {
      setExportingDataset(null);
    }
  }

  const k3Summary = k3Data?.summary;
  const k3CheckedCount =
    Number(glovesMask) +
    Number(handwash) +
    Number(boxHygiene) +
    Number(gasHoseSafe);

  const summary = cashData?.summary;
  const remainingOps = summary?.remaining_ops_fund_rp ?? 0;
  const isOpsNegative = remainingOps < 0;

  const categories =
    txType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <div className="space-y-4 pb-4">
      {/* Sub-Tab Switcher (Clean & Colorful) */}
      <div
        role="tablist"
        aria-label="Pilih menu kas atau K3"
        className="rounded-2xl bg-[#E7F4EB] p-1.5 grid grid-cols-2 gap-1.5 border border-[#C6E4D0]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "cash"}
          onClick={() => setSubTab("cash")}
          className={`min-h-[46px] px-3 rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
            subTab === "cash"
              ? "bg-[#1F8449] text-white shadow-xs"
              : "text-[#1E6B3D] hover:bg-white/70"
          }`}
        >
          <Wallet className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
          <span>Kas 60:20:20</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "k3"}
          onClick={() => setSubTab("k3")}
          className={`min-h-[46px] px-3 rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
            subTab === "k3"
              ? "bg-[#0F766E] text-white shadow-xs"
              : "text-[#1E6B3D] hover:bg-white/70"
          }`}
        >
          <ShieldCheck className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
          <span>K3 &amp; Laporan</span>
        </button>
      </div>

      {/* ==================== SUB-TAB 1: KAS 60:20:20 ==================== */}
      {subTab === "cash" && (
        <div className="space-y-4">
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

          {/* Hero Ringkasan Kas & Bagi Hasil */}
          <section className="rounded-3xl bg-gradient-to-br from-[#E5F5E9] via-[#ECF8EE] to-[#DCF0E2] border border-[#C2E4CD] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-base font-extrabold text-[#123321]">
                Saldo Kas
              </span>
              <span className="px-3 py-1 rounded-full bg-[#FFFFFF] text-base font-extrabold text-[#15693A] tabular-nums shadow-2xs">
                {formatRupiah(summary?.net_balance_rp ?? 0)}
              </span>
            </div>

            {/* Masuk & Keluar */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-[#FFFFFF] p-3.5 shadow-2xs">
                <p className="text-[13px] font-bold text-[#186A3B] flex items-center gap-1">
                  <ArrowDownLeft className="w-4 h-4 shrink-0" />
                  <span>Uang Masuk</span>
                </p>
                <p className="text-lg sm:text-xl font-extrabold text-[#123321] tabular-nums mt-1 truncate">
                  {formatRupiah(summary?.total_income_rp ?? 0)}
                </p>
              </div>
              <div className="rounded-2xl bg-[#FFFFFF] p-3.5 shadow-2xs">
                <p className="text-[13px] font-bold text-[#C82323] flex items-center gap-1">
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                  <span>Uang Keluar</span>
                </p>
                <p className="text-lg sm:text-xl font-extrabold text-[#C82323] tabular-nums mt-1 truncate">
                  {formatRupiah(summary?.total_expense_rp ?? 0)}
                </p>
              </div>
            </div>

            {/* 3 Pos Bagi Hasil 60:20:20 (Warna-Warni) */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-[#FFFFFF] border border-[#C5E4CF] p-2.5">
                <p className="text-[13px] font-bold text-[#186A3B] flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>Kader</span>
                </p>
                <p className="text-sm sm:text-base font-extrabold text-[#123321] tabular-nums mt-0.5 truncate">
                  {formatRupiah(summary?.total_kader_share_rp ?? 0)}
                </p>
                <p className="text-[12px] font-bold text-[#4F745E]">60%</p>
              </div>

              <div className="rounded-2xl bg-[#E8F6FF] border border-[#B5DFFC] p-2.5">
                <p className="text-[13px] font-bold text-[#075985] flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Lembaga</span>
                </p>
                <p className="text-sm sm:text-base font-extrabold text-[#0C3B5E] tabular-nums mt-0.5 truncate">
                  {formatRupiah(summary?.total_lembaga_share_rp ?? 0)}
                </p>
                <p className="text-[12px] font-bold text-[#2F759E]">20%</p>
              </div>

              <div
                className={`rounded-2xl border p-2.5 ${
                  isOpsNegative
                    ? "bg-[#FEE7E5] border-[#F7B2AC]"
                    : "bg-[#FEF4D6] border-[#F5CF6E]"
                }`}
              >
                <p
                  className={`text-[13px] font-bold flex items-center gap-1 ${
                    isOpsNegative ? "text-[#B91C1C]" : "text-[#854D0E]"
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5 shrink-0" />
                  <span>Sisa Ops</span>
                </p>
                <p
                  className={`text-sm sm:text-base font-extrabold tabular-nums mt-0.5 truncate ${
                    isOpsNegative ? "text-[#B91C1C]" : "text-[#6D3B05]"
                  }`}
                >
                  {formatRupiah(remainingOps)}
                </p>
                <p
                  className={`text-[12px] font-bold ${
                    isOpsNegative ? "text-[#DC2626]" : "text-[#9A6315]"
                  }`}
                >
                  {isOpsNegative ? "Minus!" : "20%"}
                </p>
              </div>
            </div>
          </section>

          {/* Simple 3-Step Cash Form */}
          <section className="rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-4 sm:p-5 shadow-[0_2px_10px_rgba(20,41,30,0.03)] space-y-4">
            <h2 className="text-lg font-extrabold text-[#14291E]">
              Catat Uang Kas
            </h2>

            {/* Step 1: Income vs Expense */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleSwitchTxType("income")}
                className={`min-h-[52px] px-3 rounded-2xl border text-sm font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  txType === "income"
                    ? "bg-[#1F8449] text-white border-[#1F8449] shadow-xs"
                    : "bg-[#F6FAF4] text-[#24402F] border-[#DCEAE0]"
                }`}
              >
                <ArrowDownLeft className="w-4.5 h-4.5 shrink-0" />
                <span>Uang Masuk</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchTxType("expense")}
                className={`min-h-[52px] px-3 rounded-2xl border text-sm font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  txType === "expense"
                    ? "bg-[#DC2626] text-white border-[#DC2626] shadow-xs"
                    : "bg-[#F6FAF4] text-[#24402F] border-[#DCEAE0]"
                }`}
              >
                <ArrowUpRight className="w-4.5 h-4.5 shrink-0" />
                <span>Uang Keluar</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Step 2: Category Chips */}
              <div className="space-y-1.5">
                <span className="block text-sm font-extrabold text-[#24402F]">
                  1. Untuk apa?
                </span>
                <div className="flex flex-wrap gap-2">
                  {categories.map((cat) => {
                    const active = category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`min-h-[40px] px-3.5 rounded-full text-[13px] font-bold border transition cursor-pointer ${
                          active
                            ? txType === "income"
                              ? "bg-[#1F8449] text-white border-[#1F8449]"
                              : "bg-[#DC2626] text-white border-[#DC2626]"
                            : "bg-[#F6FAF4] text-[#24402F] border-[#DCEAE0] hover:bg-[#EAF6EE]"
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Amount + Quick Preset Chips */}
              <div className="space-y-2">
                <label
                  htmlFor="cash-amount"
                  className="block text-sm font-extrabold text-[#24402F]"
                >
                  2. Jumlah uang (Rp)
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-extrabold text-[#4B6656]">
                    Rp
                  </span>
                  <input
                    id="cash-amount"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    step="1000"
                    placeholder="0"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    required
                    className="w-full min-h-[54px] rounded-2xl border border-[#C6DFD1] bg-[#F6FAF4] pl-12 pr-4 text-2xl font-extrabold text-[#123321] focus:outline-none focus:ring-2 focus:ring-[#1F8449]"
                  />
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {QUICK_AMOUNTS_RP.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => setAmountInput(String(preset.value))}
                      className={`min-h-[38px] rounded-xl text-[13px] font-extrabold border transition cursor-pointer ${
                        amountInput === String(preset.value)
                          ? "bg-[#E2F5E8] text-[#15693A] border-[#76C693]"
                          : "bg-[#F8FBF8] text-[#3B5948] border-[#DCEAE0] hover:bg-[#EDF7F0]"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live 60:20:20 Split Preview */}
              {splitPreview && (
                <div className="rounded-2xl bg-[#ECF8F0] border border-[#BBE5C8] p-3.5 space-y-2">
                  <p className="text-[13px] font-extrabold text-[#165C33]">
                    Otomatis dibagi 60 : 20 : 20
                  </p>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-white p-2 flex flex-col justify-between">
                      <p className="text-[12px] font-bold text-[#4B6656] whitespace-nowrap">
                        Kader 60%
                      </p>
                      <p className="text-[13px] font-extrabold text-[#15693A] mt-1 truncate">
                        {formatRupiah(splitPreview.kader)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white p-2 flex flex-col justify-between">
                      <p className="text-[12px] font-bold text-[#4B6656] whitespace-nowrap">
                        Lembaga 20%
                      </p>
                      <p className="text-[13px] font-extrabold text-[#075985] mt-1 truncate">
                        {formatRupiah(splitPreview.lembaga)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white p-2 flex flex-col justify-between">
                      <p className="text-[12px] font-bold text-[#4B6656] whitespace-nowrap">
                        Ops 20%
                      </p>
                      <p className="text-[13px] font-extrabold text-[#92400E] mt-1 truncate">
                        {formatRupiah(splitPreview.ops)}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Optional Toggle: Date & Notes */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowCashExtras((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-left text-sm font-bold text-[#1E7E45] hover:underline cursor-pointer"
                >
                  {showCashExtras ? (
                    <ChevronUp className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {showCashExtras
                      ? "Sembunyikan tanggal & keterangan"
                      : "Ubah tanggal atau tambah keterangan (opsional)"}
                  </span>
                </button>

                {showCashExtras && (
                  <div className="mt-3 space-y-3 rounded-2xl bg-[#F6FAF4] border border-[#DCEAE0] p-3.5">
                    <div className="space-y-1">
                      <label
                        htmlFor="cash-date"
                        className="block text-sm font-bold text-[#24402F]"
                      >
                        Tanggal
                      </label>
                      <input
                        id="cash-date"
                        type="date"
                        value={txDate}
                        onChange={(e) => setTxDate(e.target.value)}
                        required
                        className="w-full min-h-[46px] rounded-xl border border-[#C6DFD1] bg-[#FFFFFF] px-3.5 text-base font-semibold text-[#123321]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="cash-desc"
                        className="block text-sm font-bold text-[#24402F]"
                      >
                        Keterangan
                      </label>
                      <input
                        id="cash-desc"
                        type="text"
                        placeholder={
                          txType === "income"
                            ? "Contoh: Jual 3 kg maggot kering"
                            : "Contoh: Beli gas LPG 3 kg"
                        }
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        className="w-full min-h-[46px] rounded-xl border border-[#C6DFD1] bg-[#FFFFFF] px-3.5 text-base text-[#123321]"
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`w-full min-h-[54px] rounded-2xl text-white font-extrabold text-base shadow-xs active:scale-[0.99] transition disabled:opacity-60 cursor-pointer ${
                  txType === "income"
                    ? "bg-[#1F8449] hover:bg-[#196E3C]"
                    : "bg-[#DC2626] hover:bg-[#B91C1C]"
                }`}
              >
                {submitting
                  ? "Menyimpan..."
                  : txType === "income"
                    ? "Simpan Uang Masuk"
                    : "Simpan Uang Keluar"}
              </button>
            </form>
          </section>

          {/* Riwayat Kas */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-base font-extrabold text-[#14291E]">
                Riwayat Kas
              </h3>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { value: "", label: "Semua" },
                    { value: "income", label: "Masuk" },
                    { value: "expense", label: "Keluar" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setTxFilter(opt.value)}
                    className={`min-h-[36px] px-3 rounded-full text-[13px] font-bold border cursor-pointer ${
                      txFilter === opt.value
                        ? "bg-[#1F8449] text-white border-[#1F8449]"
                        : "bg-white text-[#4B6656] border-[#DCEAE0]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {loading && !cashData ? (
              <div className="rounded-3xl bg-white border border-[#DCEAE0] p-6 text-center text-sm font-semibold text-[#4B6656]">
                Memuat riwayat kas...
              </div>
            ) : !cashData || cashData.items.length === 0 ? (
              <div className="rounded-3xl bg-white border border-dashed border-[#C6DFD1] p-6 text-center text-sm font-semibold text-[#4B6656]">
                Belum ada catatan uang kas.
              </div>
            ) : (
              <div className="space-y-2.5">
                {cashData.items.map((tx) => {
                  const isIncome = tx.tx_type === "income";
                  const isConfirming = confirmDeleteId === tx.id;
                  return (
                    <div
                      key={tx.id}
                      className="rounded-2xl bg-[#FFFFFF] border border-[#DCEAE0] p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[13px] font-bold ${
                              isIncome
                                ? "bg-[#E2F5E8] text-[#186A3B]"
                                : "bg-[#FEE7E5] text-[#C82323]"
                            }`}
                          >
                            {tx.category}
                          </span>
                          <span className="text-sm font-semibold text-[#587263]">
                            {formatDateId(tx.tx_date)}
                          </span>
                        </div>

                        <p
                          className={`text-lg font-extrabold tabular-nums ${
                            isIncome ? "text-[#15693A]" : "text-[#C82323]"
                          }`}
                        >
                          {isIncome ? "+" : "-"}
                          {formatRupiah(tx.amount_rp)}
                        </p>

                        {isIncome && (
                          <p className="text-[13px] font-semibold text-[#4B6656]">
                            Kader {formatRupiah(tx.kader_share_rp)} • Lembaga{" "}
                            {formatRupiah(tx.lembaga_share_rp)} • Ops{" "}
                            {formatRupiah(tx.ops_share_rp)}
                          </p>
                        )}

                        {tx.description && (
                          <p className="text-sm text-[#587263] break-words">
                            {tx.description}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 flex items-center gap-1.5">
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={deletingId === tx.id}
                              onClick={() => void handleDelete(tx.id)}
                              className="min-h-[38px] px-3 rounded-xl bg-[#DC2626] text-white text-[13px] font-bold cursor-pointer"
                            >
                              {deletingId === tx.id ? "..." : "Hapus"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[38px] px-3 rounded-xl bg-[#F1F5F3] text-[#4B6656] text-[13px] font-bold cursor-pointer"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(tx.id)}
                            aria-label="Hapus catatan kas"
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

      {/* ==================== SUB-TAB 2: K3 & LAPORAN ==================== */}
      {subTab === "k3" && (
        <div className="space-y-4">
          {k3Error && (
            <div
              role="alert"
              className="rounded-3xl bg-[#FEE7E5] border border-[#F7B2AC] p-4 flex items-center gap-3 text-sm font-bold text-[#8F1D1D]"
            >
              <AlertTriangle className="w-5 h-5 shrink-0 text-[#DC2626]" />
              <span>{k3Error}</span>
            </div>
          )}

          {k3Feedback && (
            <div
              role="status"
              className={`rounded-2xl px-4 py-3.5 flex items-center justify-between gap-2 text-sm font-bold border shadow-xs ${
                k3Feedback.type === "success"
                  ? "bg-[#1F8449] border-[#196E3C] text-white"
                  : "bg-[#FEE7E5] border-[#F7B2AC] text-[#B91C1C]"
              }`}
            >
              <div className="flex items-center gap-2">
                {k3Feedback.type === "success" ? (
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                ) : (
                  <AlertTriangle className="w-5 h-5 shrink-0" />
                )}
                <span>{k3Feedback.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setK3Feedback(null)}
                aria-label="Tutup"
                className="p-1 rounded-lg hover:bg-black/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* 1. Banner Status K3 Hari Ini (Concise & High Contrast) */}
          {k3Summary?.today_completed ? (
            k3Summary.today_all_safe ? (
              <section className="rounded-3xl bg-[#E6F6EC] border border-[#B2E3C2] p-4 flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[#1F8449] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <ShieldCheck className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-base font-extrabold text-[#14532D]">
                    Cek K3 Hari Ini Aman
                  </h2>
                  <p className="text-sm font-semibold text-[#2B593E]">
                    Semua 4 poin APD &amp; gas sudah dicek.
                  </p>
                </div>
              </section>
            ) : !k3Summary.gas_safe_today ? (
              <section className="rounded-3xl bg-[#FEE7E5] border border-[#F7B2AC] p-4 flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[#DC2626] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Flame className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-base font-extrabold text-[#8F1D1D]">
                    Selang Gas Belum Aman!
                  </h2>
                  <p className="text-sm font-semibold text-[#6B2121]">
                    Cek ulang selang &amp; regulator LPG sebelum menyalakan api.
                  </p>
                </div>
              </section>
            ) : (
              <section className="rounded-3xl bg-[#FEF4D6] border border-[#F5CF6E] p-4 flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[#E07B12] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <ShieldAlert className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-base font-extrabold text-[#7A3A06]">
                    Ada Poin K3 Belum Lengkap
                  </h2>
                  <p className="text-sm font-semibold text-[#6B4212]">
                    Lengkapi APD dan kebersihan sebelum bekerja.
                  </p>
                </div>
              </section>
            )
          ) : (
            <section className="rounded-3xl bg-[#FEF4D6] border border-[#F5CF6E] p-4 flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#E07B12] text-white flex items-center justify-center shrink-0 shadow-xs">
                <AlertTriangle className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-base font-extrabold text-[#7A3A06]">
                  Belum Isi Cek K3 Hari Ini
                </h2>
                <p className="text-sm font-semibold text-[#6B4212]">
                  Centang 4 poin di bawah sebelum mulai kerja.
                </p>
              </div>
            </section>
          )}

          {/* 2. Simple Form Checklist K3 (Name + 4 Big 1-Line Checkboxes) */}
          <section className="rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-4 sm:p-5 shadow-[0_2px_10px_rgba(20,41,30,0.03)] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold text-[#14291E]">
                Checklist K3 Harian
              </h3>
              <span className="px-3 py-1 rounded-full text-[13px] font-extrabold bg-[#E6F6EC] text-[#166534]">
                {k3CheckedCount} / 4
              </span>
            </div>

            <form onSubmit={handleK3Submit} className="space-y-4">
              {/* Name */}
              <div className="space-y-1.5">
                <label
                  htmlFor="k3-pic"
                  className="block text-sm font-extrabold text-[#24402F]"
                >
                  1. Nama petugas
                </label>
                <input
                  id="k3-pic"
                  type="text"
                  placeholder="Contoh: Bu Siti"
                  value={picName}
                  onChange={(e) => setPicName(e.target.value)}
                  required
                  className="w-full min-h-[50px] rounded-2xl border border-[#C6DFD1] bg-[#F6FAF4] px-4 text-base font-bold text-[#123321] focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                />
              </div>

              {/* 4 Big Single-Line Checkboxes */}
              <div className="space-y-2">
                <span className="block text-sm font-extrabold text-[#24402F]">
                  2. Centang yang sudah aman
                </span>
                <div className="space-y-2.5">
                  {K3_ITEMS.map((item) => {
                    const checked = getK3FieldValue(item.key);
                    const isGas = item.key === "gas_hose_safe";
                    return (
                      <button
                        key={item.key}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        onClick={() => toggleK3Field(item.key)}
                        className={`w-full min-h-[58px] text-left rounded-2xl border-2 px-3.5 py-3 flex items-center gap-3 transition cursor-pointer ${
                          checked
                            ? "bg-[#E7F6EC] border-[#1F8449]"
                            : isGas
                              ? "bg-[#FFF9E6] border-[#F5C542] hover:border-[#D97706]"
                              : "bg-[#F8FBF8] border-[#DCEAE0] hover:border-[#8BC9A0]"
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border-2 transition ${
                            checked
                              ? "bg-[#1F8449] border-[#1F8449] text-white"
                              : "bg-white border-[#9FB5A8]"
                          }`}
                        >
                          {checked && <Check className="w-4.5 h-4.5 stroke-[3]" />}
                        </span>
                        <div className="flex-1 min-w-0 flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[15px] font-extrabold text-[#14291E] leading-snug">
                            {item.label}
                          </span>
                          {item.badge && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[12px] font-extrabold bg-[#FEE7E5] text-[#C82323]">
                              <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{item.badge}</span>
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Toggle: Date & Notes */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowK3Extras((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-left text-sm font-bold text-[#0F766E] hover:underline cursor-pointer"
                >
                  {showK3Extras ? (
                    <ChevronUp className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {showK3Extras
                      ? "Sembunyikan tanggal & catatan"
                      : "Ubah tanggal atau tambah catatan (opsional)"}
                  </span>
                </button>

                {showK3Extras && (
                  <div className="mt-3 space-y-3 rounded-2xl bg-[#F6FAF4] border border-[#DCEAE0] p-3.5">
                    <div className="space-y-1">
                      <label
                        htmlFor="k3-date"
                        className="block text-sm font-bold text-[#24402F]"
                      >
                        Tanggal
                      </label>
                      <input
                        id="k3-date"
                        type="date"
                        value={checkDate}
                        onChange={(e) => setCheckDate(e.target.value)}
                        required
                        className="w-full min-h-[46px] rounded-xl border border-[#C6DFD1] bg-[#FFFFFF] px-3.5 text-base font-semibold text-[#123321]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="k3-notes"
                        className="block text-sm font-bold text-[#24402F]"
                      >
                        Catatan
                      </label>
                      <input
                        id="k3-notes"
                        type="text"
                        placeholder="Contoh: Masker cadangan perlu dibeli"
                        value={k3Notes}
                        onChange={(e) => setK3Notes(e.target.value)}
                        className="w-full min-h-[46px] rounded-xl border border-[#C6DFD1] bg-[#FFFFFF] px-3.5 text-base text-[#123321]"
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={k3Submitting}
                className="w-full min-h-[54px] rounded-2xl bg-[#0F766E] hover:bg-[#0D5F59] active:scale-[0.99] text-white font-extrabold text-base shadow-xs transition disabled:opacity-60 cursor-pointer"
              >
                {k3Submitting ? "Menyimpan..." : "Simpan Checklist K3"}
              </button>
            </form>
          </section>

          {/* 3. Panduan SOP Ringkas (Collapsed by Default) */}
          <section className="rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-4 sm:p-5 shadow-[0_2px_10px_rgba(20,41,30,0.03)] space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[#E6F6EC] text-[#1F8449] flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" aria-hidden="true" />
              </span>
              <h3 className="text-lg font-extrabold text-[#14291E]">
                Panduan SOP
              </h3>
            </div>

            <div className="space-y-2">
              {SOP_SECTIONS.map((sop) => {
                const isOpen = openSopId === sop.id;
                return (
                  <div
                    key={sop.id}
                    className="rounded-2xl border border-[#DCEAE0] overflow-hidden bg-[#F8FBF8]"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenSopId(isOpen ? null : sop.id)}
                      className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#ECF7EF] transition cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${sop.dotColor}`}
                        />
                        <span className="text-[15px] font-extrabold text-[#14291E]">
                          {sop.title}
                        </span>
                      </span>
                      <ChevronDown
                        className={`w-5 h-5 text-[#1F8449] shrink-0 transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4 pt-2 bg-white border-t border-[#E5EFE9]">
                        <ul className="space-y-2 text-sm font-medium text-[#24402F] leading-relaxed">
                          {sop.points.map((point, idx) => (
                            <li key={idx} className="flex items-start gap-2.5">
                              <span
                                className={`w-2 h-2 rounded-full mt-2 shrink-0 ${sop.dotColor}`}
                              />
                              <span>{point}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4. Ekspor Laporan Excel (CSV) */}
          <section className="rounded-3xl bg-[#FFFFFF] border border-[#DCEAE0] p-4 sm:p-5 shadow-[0_2px_10px_rgba(20,41,30,0.03)] space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#DFF1FE] text-[#0284C7] flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
                </span>
                <h3 className="text-lg font-extrabold text-[#14291E]">
                  Laporan Excel
                </h3>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[13px] font-bold bg-[#E6F6EC] text-[#186A3B]">
                CSV
              </span>
            </div>

            {exportFeedback && (
              <div
                className={`rounded-2xl p-3 flex items-center gap-2 text-sm font-bold border ${
                  exportFeedback.type === "success"
                    ? "bg-[#E6F6EC] border-[#B2E3C2] text-[#14532D]"
                    : "bg-[#FEE7E5] border-[#F7B2AC] text-[#B91C1C]"
                }`}
              >
                {exportFeedback.type === "success" ? (
                  <CheckCircle2 className="w-4.5 h-4.5 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4.5 h-4.5 shrink-0" />
                )}
                <span>{exportFeedback.text}</span>
              </div>
            )}

            {/* Compact 4-Tile Impact Overview */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-[#ECF8F0] p-3">
                <p className="text-[13px] font-bold text-[#3B624C]">
                  Sampah Terolah
                </p>
                <p className="text-lg font-extrabold text-[#15693A] tabular-nums mt-0.5">
                  {formatDecimal(reportSummary?.total_waste_kg ?? 0, 1)} kg
                </p>
              </div>
              <div className="rounded-2xl bg-[#FEF5D6] p-3">
                <p className="text-[13px] font-bold text-[#7A4B11]">
                  Panen Maggot
                </p>
                <p className="text-lg font-extrabold text-[#92400E] tabular-nums mt-0.5">
                  {formatDecimal(reportSummary?.total_fresh_maggot_kg ?? 0, 1)}{" "}
                  kg
                </p>
              </div>
              <div className="rounded-2xl bg-[#E8F6FF] p-3">
                <p className="text-[13px] font-bold text-[#1D5A80]">
                  Kas Masuk
                </p>
                <p className="text-lg font-extrabold text-[#075985] tabular-nums mt-0.5 truncate">
                  {formatRupiah(reportSummary?.total_income_rp ?? 0)}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F4F0FE] p-3">
                <p className="text-[13px] font-bold text-[#5B4582]">
                  Kepatuhan K3
                </p>
                <p className="text-lg font-extrabold text-[#6D28D9] tabular-nums mt-0.5">
                  {formatDecimal(reportSummary?.k3_compliance_rate_pct ?? 0, 0)}
                  %
                </p>
              </div>
            </div>

            {/* Primary Export Button */}
            <button
              type="button"
              disabled={exportingDataset !== null}
              onClick={() => void handleExportCsv("summary")}
              className="w-full min-h-[52px] rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] active:scale-[0.99] text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-xs transition disabled:opacity-60 cursor-pointer"
            >
              <Download className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>
                {exportingDataset === "summary"
                  ? "Menyiapkan file..."
                  : "Unduh Ringkasan Laporan"}
              </span>
            </button>

            {/* Collapsible Secondary Table Exports */}
            <div>
              <button
                type="button"
                onClick={() => setShowTableExports((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0284C7] hover:underline cursor-pointer"
              >
                {showTableExports ? (
                  <ChevronUp className="w-4 h-4 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {showTableExports
                    ? "Tutup pilihan tabel"
                    : "Unduh data per tabel (6 pilihan)"}
                </span>
              </button>

              {showTableExports && (
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {SECONDARY_EXPORTS.map((item) => {
                    const isDownloading = exportingDataset === item.dataset;
                    return (
                      <button
                        key={item.dataset}
                        type="button"
                        disabled={exportingDataset !== null}
                        onClick={() => void handleExportCsv(item.dataset)}
                        className="min-h-[44px] px-3 rounded-xl bg-[#EAF6EE] hover:bg-[#D9EFE0] border border-[#C3E5CE] text-[#166534] text-[13px] font-extrabold flex items-center justify-center gap-1.5 transition disabled:opacity-60 cursor-pointer"
                      >
                        <Download
                          className="w-4 h-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {isDownloading ? "..." : item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* 5. Riwayat Checklist K3 */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#14291E]">
                Riwayat Cek K3
              </h3>
              <span className="text-sm font-bold text-[#587263]">
                {k3Summary?.total_checks ?? 0} catatan
              </span>
            </div>

            {k3Loading && !k3Data ? (
              <div className="rounded-3xl bg-white border border-[#DCEAE0] p-6 text-center text-sm font-semibold text-[#4B6656]">
                Memuat riwayat K3...
              </div>
            ) : !k3Data || k3Data.items.length === 0 ? (
              <div className="rounded-3xl bg-white border border-dashed border-[#C6DFD1] p-6 text-center text-sm font-semibold text-[#4B6656]">
                Belum ada catatan K3.
              </div>
            ) : (
              <div className="space-y-2.5">
                {k3Data.items.map((item) => {
                  const isConfirming = confirmDeleteK3Id === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-[#FFFFFF] border border-[#DCEAE0] p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[13px] font-bold ${
                              item.all_safe
                                ? "bg-[#E2F5E8] text-[#186A3B]"
                                : !item.gas_hose_safe
                                  ? "bg-[#FEE7E5] text-[#C82323]"
                                  : "bg-[#FEF3C7] text-[#92400E]"
                            }`}
                          >
                            {item.all_safe
                              ? "Aman"
                              : !item.gas_hose_safe
                                ? "Gas!"
                                : "Belum Lengkap"}
                          </span>
                          <span className="text-base font-extrabold text-[#123321]">
                            {item.pic_name}
                          </span>
                          <span className="text-sm font-semibold text-[#587263]">
                            • {formatDateId(item.check_date)}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { label: "APD", ok: item.gloves_mask },
                            { label: "Cuci Tangan", ok: item.handwash },
                            { label: "Bersih", ok: item.box_hygiene },
                            { label: "Gas", ok: item.gas_hose_safe },
                          ].map((badge) => (
                            <span
                              key={badge.label}
                              className={`px-2.5 py-0.5 rounded-lg text-[13px] font-bold ${
                                badge.ok
                                  ? "bg-[#ECF8F0] text-[#186A3B]"
                                  : "bg-[#FEE7E5] text-[#C82323]"
                              }`}
                            >
                              {badge.ok ? "✓" : "✕"} {badge.label}
                            </span>
                          ))}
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
                              disabled={deletingK3Id === item.id}
                              onClick={() => void handleDeleteK3(item.id)}
                              className="min-h-[38px] px-3 rounded-xl bg-[#DC2626] text-white text-[13px] font-bold cursor-pointer"
                            >
                              {deletingK3Id === item.id ? "..." : "Hapus"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteK3Id(null)}
                              className="min-h-[38px] px-3 rounded-xl bg-[#F1F5F3] text-[#4B6656] text-[13px] font-bold cursor-pointer"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteK3Id(item.id)}
                            aria-label="Hapus catatan K3"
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
    </div>
  );
}
