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
  Coins,
  Download,
  FileSpreadsheet,
  Flame,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  Wrench,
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
    detail: "Lindungi tangan dan pernapasan saat memilah sampah organik & media biopond.",
    badge: null,
  },
  {
    key: "handwash" as const,
    label: "Cuci tangan pakai sabun sebelum & sesudah kerja",
    detail: "Gunakan air mengalir dan sabun terutama sebelum makan atau menyentuh wajah.",
    badge: null,
  },
  {
    key: "box_hygiene" as const,
    label: "Area biopond & rak bersih serta tidak berbau menyengat",
    detail: "Pastikan tidak ada genangan lindi, sampah tercecer, atau hama di sekitar rak.",
    badge: null,
  },
  {
    key: "gas_hose_safe" as const,
    label: "Selang & regulator kompor gas roaster aman, tidak ada bau bocor",
    detail: "Periksa klem selang, karet seal tabung LPG 3 kg, dan pastikan ventilasi terbuka.",
    badge: "Wajib Sebelum Sangrai",
  },
];

const SOP_SECTIONS = [
  {
    id: "sop-biopond",
    title: "1. SOP Harian Biopond & Penanganan Suhu/Kelembapan",
    points: [
      "Target mikroklimat kandang: Suhu 27–30°C dan Kelembapan 60–70% (pantau sensor DHT22 setiap pagi & sore).",
      "Jika suhu > 30°C: buka penutup jaring/ventilasi kandang dan aduk tipis lapisan atas media agar panas tidak terperangkap.",
      "Jika kelembapan < 60%: semprot air bersih tipis menggunakan sprayer atau tambah pakan sayur/buah berair.",
      "Jika kelembapan > 75%: taburkan dedak/serbuk kering dan kurangi sampah organik berkuah agar larva tidak kabur (migrasi).",
    ],
  },
  {
    id: "sop-panen",
    title: "2. SOP Panen (Hari 18–21) & Penyisihan 10% Prepupa",
    points: [
      "Panen maggot pada umur 18–21 hari saat bobot & protein puncak, sebelum berubah menjadi pupa hitam keras.",
      "Wajib sisihkan minimal 10% prepupa sehat ke kandang kawin (breeding) agar siklus telur BSF terus berlanjut mandiri.",
      "Pisahkan maggot segar dari residu media menggunakan ayakan, lalu timbang dan catat hasilnya di menu Logbook -> Panen & Roaster.",
      "Residu media (Kasgot) dibalik/diaerasi rutin selama 7–14 hari hingga kering gembur dan tidak berbau sebelum dikemas sebagai pupuk.",
    ],
  },
  {
    id: "sop-roaster",
    title: "3. SOP Keamanan Pengeringan Maggot dengan Roaster & Kompor Gas",
    points: [
      "Wajib isi Checklist K3 dan pastikan poin selang & regulator gas aman sebelum menyalakan api kompor roaster.",
      "Pastikan tabung LPG 3 kg diletakkan di area berventilasi baik, jauh dari percikan api dan bahan mudah terbakar.",
      "Gunakan api kecil–sedang dan aduk/putar drum roaster secara berkala agar maggot matang merata tanpa gosong.",
      "Setelah selesai sangrai, matikan kompor, lepaskan/tutup regulator LPG jika tidak dipakai, dan tunggu drum dingin sebelum dibersihkan.",
    ],
  },
];

const SECONDARY_EXPORTS: { dataset: ReportDataset; label: string }[] = [
  { dataset: "waste", label: "Sampah Masuk" },
  { dataset: "harvests", label: "Panen & Roaster" },
  { dataset: "pond_trials", label: "Uji Kolam" },
  { dataset: "cash", label: "Buku Kas 60:20:20" },
  { dataset: "sensor", label: "Riwayat DHT22" },
  { dataset: "k3", label: "Log K3" },
];

function computeSplitPreview(amountRp: number) {
  const kader = Math.round(amountRp * 0.6);
  const lembaga = Math.round(amountRp * 0.2);
  const ops = amountRp - kader - lembaga;
  return { kader, lembaga, ops };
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

  // Form states
  const [txType, setTxType] = useState<CashTxType>("income");
  const [txDate, setTxDate] = useState(getTodayWibIso);
  const [category, setCategory] = useState(INCOME_CATEGORIES[0]);
  const [amountInput, setAmountInput] = useState("");
  const [description, setDescription] = useState("");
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

  // K3 Form states
  const [checkDate, setCheckDate] = useState(getTodayWibIso);
  const [picName, setPicName] = useState("");
  const [glovesMask, setGlovesMask] = useState(false);
  const [handwash, setHandwash] = useState(false);
  const [boxHygiene, setBoxHygiene] = useState(false);
  const [gasHoseSafe, setGasHoseSafe] = useState(false);
  const [k3Notes, setK3Notes] = useState("");
  const [k3Submitting, setK3Submitting] = useState(false);

  // K3 Delete confirmation
  const [confirmDeleteK3Id, setConfirmDeleteK3Id] = useState<number | null>(
    null,
  );
  const [deletingK3Id, setDeletingK3Id] = useState<number | null>(null);

  // SOP Accordion state
  const [openSopId, setOpenSopId] = useState<string | null>(SOP_SECTIONS[0].id);

  // CSV export loading & feedback
  const [exportingDataset, setExportingDataset] =
    useState<ReportDataset | null>(null);
  const [exportFeedback, setExportFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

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
          : "Gagal memuat data K3 dan ringkasan laporan.",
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
    () => (txType === "income" && parsedAmount > 0 ? computeSplitPreview(parsedAmount) : null),
    [txType, parsedAmount],
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (parsedAmount <= 0) {
      setFeedback({
        type: "error",
        text: "Nominal transaksi harus lebih dari Rp 0.",
      });
      return;
    }

    if (!category.trim()) {
      setFeedback({
        type: "error",
        text: "Pilih kategori transaksi terlebih dahulu.",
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
      setFeedback({
        type: "success",
        text:
          txType === "income"
            ? `Pemasukan ${formatRupiah(parsedAmount)} berhasil dicatat & dibagi 60:20:20.`
            : `Pengeluaran operasional ${formatRupiah(parsedAmount)} berhasil dicatat.`,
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
      setFeedback({ type: "success", text: "Transaksi kas berhasil dihapus." });
      await loadCash(txFilter);
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Gagal menghapus transaksi kas.",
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
        text: "Masukkan nama PIC yang melakukan pengecekan K3.",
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
      setGlovesMask(false);
      setHandwash(false);
      setBoxHygiene(false);
      setGasHoseSafe(false);
      setK3Notes("");
      setK3Feedback({
        type: "success",
        text: saved.all_safe
          ? "Checklist K3 tersimpan — seluruh 4 poin dinyatakan aman."
          : "Checklist K3 tersimpan. Perhatikan poin yang belum tercentang sebelum bekerja.",
      });
      await loadK3AndReports();
    } catch (err) {
      setK3Feedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Gagal menyimpan checklist K3.",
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
      setK3Feedback({
        type: "success",
        text: "Entri checklist K3 berhasil dihapus.",
      });
      await loadK3AndReports();
    } catch (err) {
      setK3Feedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Gagal menghapus entri checklist K3.",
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
        text: `Berhasil mengunduh ${filename}.`,
      });
    } catch (err) {
      setExportFeedback({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Gagal mengunduh file CSV.",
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
  const isOpsLow =
    !isOpsNegative &&
    (summary?.total_ops_share_rp ?? 0) > 0 &&
    remainingOps <= (summary?.total_ops_share_rp ?? 0) * 0.2;

  const opsCardClass = isOpsNegative
    ? "bg-[#FEF2F2] border-[#FECACA]"
    : isOpsLow
      ? "bg-[#FFFBEB] border-[#FDE68A]"
      : "bg-[#EAF3EE] border-[#BFE0CD]";

  const opsRemainingTextClass = isOpsNegative
    ? "text-[#DC2626]"
    : isOpsLow
      ? "text-[#D97706]"
      : "text-[#1F6E43]";

  const categories =
    txType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <div className="space-y-4 pb-6">
      {/* Sub-Tab Switcher */}
      <div className="rounded-2xl bg-[#EAF3EE] p-1.5 grid grid-cols-2 gap-1.5 border border-[#D6E4DC]">
        <button
          type="button"
          onClick={() => setSubTab("cash")}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-colors ${
            subTab === "cash"
              ? "bg-[#1F6E43] text-white shadow-xs"
              : "text-[#1A241E] hover:bg-white/70"
          }`}
        >
          <Wallet className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Kas 60:20:20</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("k3")}
          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-colors ${
            subTab === "k3"
              ? "bg-[#1F6E43] text-white shadow-xs"
              : "text-[#1A241E] hover:bg-white/70"
          }`}
        >
          <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>K3 & Ekspor Laporan</span>
        </button>
      </div>

      {/* ==================== SUB-TAB 1: KAS 60:20:20 ==================== */}
      {subTab === "cash" && (
        <div className="space-y-4">
          {errorMessage && (
            <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 flex items-start gap-3 text-sm text-[#991B1B]">
              <AlertTriangle className="w-5 h-5 shrink-0 text-[#DC2626] mt-0.5" />
              <div>
                <p className="font-bold">Gagal memuat data kas</p>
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

          {/* Ringkasan Bagi Hasil */}
          <section className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#1A241E] flex items-center gap-2">
                <Coins className="w-4 h-4 text-[#1F6E43]" />
                Ringkasan Kas & Bagi Hasil
              </h2>
              <span className="text-xs font-semibold text-[#52655A]">
                Saldo: {formatRupiah(summary?.net_balance_rp ?? 0)}
              </span>
            </div>

            {/* Total Income & Expense */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#EAF3EE] border border-[#C6DFD1] p-3">
                <p className="text-xs font-bold text-[#1F6E43] flex items-center gap-1">
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  <span>Total Pemasukan</span>
                </p>
                <p className="text-lg font-extrabold text-[#1F6E43] mt-1">
                  {formatRupiah(summary?.total_income_rp ?? 0)}
                </p>
              </div>
              <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3">
                <p className="text-xs font-bold text-[#DC2626] flex items-center gap-1">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>Pengeluaran Ops</span>
                </p>
                <p className="text-lg font-extrabold text-[#DC2626] mt-1">
                  {formatRupiah(summary?.total_expense_rp ?? 0)}
                </p>
              </div>
            </div>

            {/* 3 Kartu Alokasi Otomatis 60:20:20 */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-3">
                <p className="text-xs font-bold text-[#52655A] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#1F6E43]" />
                  <span>Upah Kader (60%)</span>
                </p>
                <p className="text-base font-extrabold text-[#1A241E] mt-1">
                  {formatRupiah(summary?.total_kader_share_rp ?? 0)}
                </p>
              </div>

              <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-3">
                <p className="text-xs font-bold text-[#52655A] flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#2E8B57]" />
                  <span>Kas Lembaga (20%)</span>
                </p>
                <p className="text-base font-extrabold text-[#1A241E] mt-1">
                  {formatRupiah(summary?.total_lembaga_share_rp ?? 0)}
                </p>
              </div>

              <div className={`rounded-xl border p-3 ${opsCardClass}`}>
                <p className="text-xs font-bold text-[#1A241E] flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-[#1F6E43]" />
                  <span>Dana Operasional (20%)</span>
                </p>
                <p className="text-xs font-semibold text-[#52655A] mt-0.5">
                  Alokasi: {formatRupiah(summary?.total_ops_share_rp ?? 0)}
                </p>
                <p className={`text-base font-extrabold mt-0.5 ${opsRemainingTextClass}`}>
                  Sisa: {formatRupiah(remainingOps)}
                </p>
                {isOpsNegative && (
                  <p className="text-[11px] font-bold text-[#DC2626] mt-0.5">
                    Defisit! Pengeluaran melebihi pos 20% operasional.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Form Catat Transaksi */}
          <section className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-4 space-y-3.5">
            <h3 className="text-sm font-bold text-[#1A241E]">
              Catat Transaksi Kas
            </h3>

            {/* Toggle besar Pemasukan vs Pengeluaran */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleSwitchTxType("income")}
                className={`py-3 px-3 rounded-xl border text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
                  txType === "income"
                    ? "bg-[#1F6E43] text-white border-[#1F6E43]"
                    : "bg-[#F8FAF9] text-[#1A241E] border-[#D6E4DC]"
                }`}
              >
                <ArrowDownLeft className="w-4 h-4" />
                <span>Pemasukan (Penjualan)</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchTxType("expense")}
                className={`py-3 px-3 rounded-xl border text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
                  txType === "expense"
                    ? "bg-[#DC2626] text-white border-[#DC2626]"
                    : "bg-[#F8FAF9] text-[#1A241E] border-[#D6E4DC]"
                }`}
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Pengeluaran Operasional</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {/* Quick Category Chips */}
              <div>
                <label className="block text-xs font-bold text-[#52655A] mb-1.5">
                  Kategori
                </label>
                <div className="flex flex-wrap gap-2">
                  {categories.map((cat) => {
                    const active = category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                          active
                            ? txType === "income"
                              ? "bg-[#1F6E43] text-white border-[#1F6E43]"
                              : "bg-[#DC2626] text-white border-[#DC2626]"
                            : "bg-[#F8FAF9] text-[#1A241E] border-[#D6E4DC] hover:bg-[#EAF3EE]"
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="cash-date"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Tanggal
                  </label>
                  <input
                    id="cash-date"
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="cash-amount"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Nominal (Rp) *
                  </label>
                  <input
                    id="cash-amount"
                    type="number"
                    min="1"
                    step="1000"
                    placeholder="cth. 150000"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="cash-desc"
                  className="block text-xs font-bold text-[#52655A] mb-1"
                >
                  Deskripsi / Keterangan
                </label>
                <input
                  id="cash-desc"
                  type="text"
                  placeholder={
                    txType === "income"
                      ? "cth. Penjualan 3 kg maggot kering ke Pak Ujang"
                      : "cth. Isi ulang gas LPG 3 kg untuk roaster"
                  }
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                />
              </div>

              {/* Real-time 60:20:20 Profit-Sharing Preview */}
              {splitPreview && (
                <div className="rounded-xl bg-[#EAF3EE] border border-[#BFE0CD] p-3 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#1F6E43]">
                    Preview Bagi Hasil Otomatis 60 : 20 : 20
                  </p>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-white border border-[#C6DFD1] p-2">
                      <p className="text-[10px] font-bold text-[#52655A]">
                        Kader (60%)
                      </p>
                      <p className="text-xs font-extrabold text-[#1F6E43] mt-0.5">
                        {formatRupiah(splitPreview.kader)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white border border-[#C6DFD1] p-2">
                      <p className="text-[10px] font-bold text-[#52655A]">
                        Lembaga (20%)
                      </p>
                      <p className="text-xs font-extrabold text-[#1A241E] mt-0.5">
                        {formatRupiah(splitPreview.lembaga)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white border border-[#C6DFD1] p-2">
                      <p className="text-[10px] font-bold text-[#52655A]">
                        Ops (20%)
                      </p>
                      <p className="text-xs font-extrabold text-[#2E8B57] mt-0.5">
                        {formatRupiah(splitPreview.ops)}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className={`w-full rounded-xl text-white font-bold py-3 text-sm transition-colors disabled:opacity-60 ${
                  txType === "income"
                    ? "bg-[#1F6E43] hover:bg-[#195936]"
                    : "bg-[#DC2626] hover:bg-[#B91C1C]"
                }`}
              >
                {submitting
                  ? "Menyimpan..."
                  : txType === "income"
                    ? "Simpan Pemasukan & Hitung Bagi Hasil"
                    : "Simpan Pengeluaran Operasional"}
              </button>
            </form>
          </section>

          {/* Riwayat Transaksi */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-[#1A241E]">
                Riwayat Transaksi Kas
              </h3>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { value: "", label: "Semua" },
                    { value: "income", label: "Pemasukan" },
                    { value: "expense", label: "Pengeluaran" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setTxFilter(opt.value)}
                    className={`px-3 py-1 rounded-full text-xs font-bold border ${
                      txFilter === opt.value
                        ? "bg-[#1F6E43] text-white border-[#1F6E43]"
                        : "bg-white text-[#52655A] border-[#D6E4DC]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {loading && !cashData ? (
              <div className="rounded-2xl bg-white border border-[#D6E4DC] p-6 text-center text-sm text-[#52655A]">
                Memuat riwayat transaksi...
              </div>
            ) : !cashData || cashData.items.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#D6E4DC] p-6 text-center text-sm text-[#52655A]">
                Belum ada transaksi kas tercatat.
              </div>
            ) : (
              <div className="space-y-2.5">
                {cashData.items.map((tx) => {
                  const isIncome = tx.tx_type === "income";
                  const isConfirming = confirmDeleteId === tx.id;
                  return (
                    <div
                      key={tx.id}
                      className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                              isIncome
                                ? "bg-[#EAF3EE] text-[#1F6E43] border-[#BFE0CD]"
                                : "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]"
                            }`}
                          >
                            {isIncome ? "Pemasukan" : "Pengeluaran Ops"}
                          </span>
                          <span className="text-xs font-bold text-[#1A241E]">
                            {tx.category}
                          </span>
                          <span className="text-xs text-[#52655A]">
                            &middot; {formatDateId(tx.tx_date)}
                          </span>
                        </div>

                        <p
                          className={`text-base font-extrabold ${
                            isIncome ? "text-[#1F6E43]" : "text-[#DC2626]"
                          }`}
                        >
                          {isIncome ? "+" : "-"}
                          {formatRupiah(tx.amount_rp)}
                        </p>

                        {isIncome ? (
                          <p className="text-[11px] font-semibold text-[#52655A]">
                            Kader {formatRupiah(tx.kader_share_rp)} &middot;
                            Lembaga {formatRupiah(tx.lembaga_share_rp)} &middot;
                            Ops {formatRupiah(tx.ops_share_rp)}
                          </p>
                        ) : (
                          <p className="text-[11px] font-semibold text-[#D97706]">
                            Memotong pos Dana Operasional (20%)
                          </p>
                        )}

                        {tx.description && (
                          <p className="text-xs text-[#52655A] break-words">
                            {tx.description}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 flex items-center gap-1">
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={deletingId === tx.id}
                              onClick={() => void handleDelete(tx.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#DC2626] text-white text-xs font-bold"
                            >
                              {deletingId === tx.id ? "..." : "Hapus"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 rounded-lg bg-[#F3F4F6] text-[#374151] text-xs font-bold"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(tx.id)}
                            aria-label="Hapus transaksi kas"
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

      {/* ==================== SUB-TAB 2: K3 & EKSPOR LAPORAN ==================== */}
      {subTab === "k3" && (
        <div className="space-y-4">
          {k3Error && (
            <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 flex items-start gap-3 text-sm text-[#991B1B]">
              <AlertTriangle className="w-5 h-5 shrink-0 text-[#DC2626] mt-0.5" />
              <div>
                <p className="font-bold">Gagal memuat data K3 & laporan</p>
                <p className="mt-0.5">{k3Error}</p>
              </div>
            </div>
          )}

          {k3Feedback && (
            <div
              className={`rounded-2xl p-3.5 flex items-center gap-2.5 text-sm font-semibold border ${
                k3Feedback.type === "success"
                  ? "bg-[#EAF3EE] border-[#BFE0CD] text-[#1F6E43]"
                  : "bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]"
              }`}
            >
              {k3Feedback.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{k3Feedback.text}</span>
            </div>
          )}

          {/* 1. Banner Status K3 Hari Ini */}
          {k3Summary?.today_completed ? (
            k3Summary.today_all_safe ? (
              <section className="rounded-2xl bg-[#EAF3EE] border-2 border-[#BFE0CD] p-4 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#1F6E43] text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-0.5 flex-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h2 className="text-sm sm:text-base font-extrabold text-[#1F6E43]">
                      Checklist K3 Hari Ini Lengkap & Aman
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#1F6E43] text-white">
                      Kepatuhan {formatDecimal(k3Summary.compliance_rate_pct, 1)}%
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#1A241E]">
                    Seluruh 4 poin keselamatan kerja dan keamanan kompor gas
                    roaster telah terverifikasi hari ini.
                  </p>
                </div>
              </section>
            ) : !k3Summary.gas_safe_today ? (
              <section className="rounded-2xl bg-[#FEF2F2] border-2 border-[#FCA5A5] p-4 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#DC2626] text-white flex items-center justify-center shrink-0">
                  <Flame className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1 flex-1">
                  <h2 className="text-sm sm:text-base font-extrabold text-[#991B1B]">
                    Peringatan: Selang & Regulator Gas Belum Aman!
                  </h2>
                  <p className="text-xs sm:text-sm text-[#7F1D1D] leading-relaxed">
                    Jangan nyalakan kompor roaster sebelum selang, klem, dan
                    regulator LPG diperiksa ulang serta dipastikan tidak ada bau
                    bocor.
                  </p>
                </div>
              </section>
            ) : (
              <section className="rounded-2xl bg-[#FFFBEB] border-2 border-[#FCD34D] p-4 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#D97706] text-white flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1 flex-1">
                  <h2 className="text-sm sm:text-base font-extrabold text-[#92400E]">
                    Checklist K3 Hari Ini Perlu Perhatian
                  </h2>
                  <p className="text-xs sm:text-sm text-[#78350F] leading-relaxed">
                    Ada poin kebersihan atau APD yang belum tercentang hari ini.
                    Segera lengkapi sebelum melanjutkan operasional kandang.
                  </p>
                </div>
              </section>
            )
          ) : (
            <section className="rounded-2xl bg-[#FFFBEB] border-2 border-[#FCD34D] p-4 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#D97706] text-white flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-0.5 flex-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-extrabold text-[#92400E]">
                    Checklist K3 Hari Ini Belum Diisi
                  </h2>
                  {k3Summary && k3Summary.total_checks > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
                      Kepatuhan {formatDecimal(k3Summary.compliance_rate_pct, 1)}%
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-[#78350F]">
                  Lengkapi pemeriksaan APD, kebersihan biopond, dan keamanan
                  kompor gas sebelum memulai piket atau sangrai maggot.
                </p>
              </div>
            </section>
          )}

          {/* 2. Form Checklist K3 Harian */}
          <section className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1A241E] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#1F6E43]" />
                <span>Form Checklist K3 Harian</span>
              </h3>
              <span className="text-xs font-bold text-[#1F6E43] bg-[#EAF3EE] px-2.5 py-0.5 rounded-full">
                {k3CheckedCount} / 4 Tercentang
              </span>
            </div>

            <form onSubmit={handleK3Submit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="k3-date"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Tanggal Pengecekan
                  </label>
                  <input
                    id="k3-date"
                    type="date"
                    value={checkDate}
                    onChange={(e) => setCheckDate(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="k3-pic"
                    className="block text-xs font-bold text-[#52655A] mb-1"
                  >
                    Nama PIC / Kader *
                  </label>
                  <input
                    id="k3-pic"
                    type="text"
                    placeholder="cth. Bu Siti / Kang Dedi"
                    value={picName}
                    onChange={(e) => setPicName(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm font-semibold text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                  />
                </div>
              </div>

              {/* 4 Kartu Centang Besar Ramah Sentuh */}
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
                      className={`w-full text-left rounded-xl border-2 p-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                        checked
                          ? "bg-[#EAF3EE] border-[#1F6E43]"
                          : isGas
                            ? "bg-[#FFFBEB] border-[#FCD34D] hover:border-[#D97706]"
                            : "bg-[#F8FAF9] border-[#D6E4DC] hover:border-[#2E8B57]"
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border-2 transition-colors ${
                          checked
                            ? "bg-[#1F6E43] border-[#1F6E43] text-white"
                            : "bg-white border-[#9CA3AF]"
                        }`}
                      >
                        {checked && <Check className="w-4 h-4 stroke-[3]" />}
                      </span>
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-[#1A241E] leading-snug">
                            {item.label}
                          </span>
                          {item.badge && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]">
                              <Flame className="w-3 h-3" aria-hidden="true" />
                              <span>{item.badge}</span>
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#52655A] leading-relaxed">
                          {item.detail}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div>
                <label
                  htmlFor="k3-notes"
                  className="block text-xs font-bold text-[#52655A] mb-1"
                >
                  Catatan Tambahan (Opsional)
                </label>
                <input
                  id="k3-notes"
                  type="text"
                  placeholder="cth. Klem selang gas baru diganti, masker cadangan menipis"
                  value={k3Notes}
                  onChange={(e) => setK3Notes(e.target.value)}
                  className="w-full rounded-xl border border-[#C6DFD1] bg-[#F8FAF9] px-3 py-2.5 text-sm text-[#1A241E] focus:outline-none focus:ring-2 focus:ring-[#2E8B57]"
                />
              </div>

              <button
                type="submit"
                disabled={k3Submitting}
                className="w-full min-h-[48px] rounded-xl bg-[#1F6E43] hover:bg-[#195936] text-white font-bold py-3 text-sm transition-colors disabled:opacity-60 cursor-pointer"
              >
                {k3Submitting
                  ? "Menyimpan Checklist..."
                  : "Simpan Checklist K3 Hari Ini"}
              </button>
            </form>
          </section>

          {/* 3. Panduan Saku SOP (Accordion/Collapsible) */}
          <section className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#1F6E43]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#1A241E]">
                Panduan Saku SOP Kader
              </h3>
            </div>

            <div className="space-y-2">
              {SOP_SECTIONS.map((sop) => {
                const isOpen = openSopId === sop.id;
                return (
                  <div
                    key={sop.id}
                    className="rounded-xl border border-[#D6E4DC] overflow-hidden bg-[#F8FAF9]"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenSopId(isOpen ? null : sop.id)}
                      className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#EAF3EE] transition-colors cursor-pointer"
                    >
                      <span className="text-xs sm:text-sm font-bold text-[#1A241E]">
                        {sop.title}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#1F6E43] shrink-0 transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <div className="px-3.5 pb-3.5 pt-1 bg-white border-t border-[#E5EFE9]">
                        <ul className="space-y-1.5 text-xs sm:text-sm text-[#1A241E] leading-relaxed">
                          {sop.points.map((point, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#2E8B57] mt-2 shrink-0" />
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

          {/* 4. Kartu Ringkasan Dampak & Ekspor CSV */}
          <section className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSpreadsheet
                  className="w-4 h-4 text-[#1F6E43]"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-bold text-[#1A241E]">
                  Ringkasan Dampak & Ekspor CSV
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-[#52655A]">
                Siap buka di Excel
              </span>
            </div>

            {exportFeedback && (
              <div
                className={`rounded-xl p-3 flex items-center gap-2 text-xs sm:text-sm font-semibold border ${
                  exportFeedback.type === "success"
                    ? "bg-[#EAF3EE] border-[#BFE0CD] text-[#1F6E43]"
                    : "bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]"
                }`}
              >
                {exportFeedback.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{exportFeedback.text}</span>
              </div>
            )}

            {/* Pratinjau Metrik Dampak */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-[#EAF3EE] border border-[#C6DFD1] p-3">
                <p className="text-[11px] font-bold text-[#52655A]">
                  Total Sampah Terkelola
                </p>
                <p className="text-base font-extrabold text-[#1F6E43] mt-0.5 tabular-nums">
                  {formatDecimal(reportSummary?.total_waste_kg ?? 0, 1)} kg
                </p>
              </div>
              <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-3">
                <p className="text-[11px] font-bold text-[#52655A]">
                  Maggot Segar / Kering
                </p>
                <p className="text-base font-extrabold text-[#1A241E] mt-0.5 tabular-nums">
                  {formatDecimal(reportSummary?.total_fresh_maggot_kg ?? 0, 1)} /{" "}
                  {formatDecimal(reportSummary?.total_dry_maggot_kg ?? 0, 1)} kg
                </p>
              </div>
              <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-3">
                <p className="text-[11px] font-bold text-[#52655A]">
                  Pupuk Kasgot
                </p>
                <p className="text-base font-extrabold text-[#1A241E] mt-0.5 tabular-nums">
                  {formatDecimal(reportSummary?.total_kasgot_kg ?? 0, 1)} kg
                </p>
              </div>
              <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-3">
                <p className="text-[11px] font-bold text-[#52655A]">
                  Hemat Pelet Ikan
                </p>
                <p className="text-base font-extrabold text-[#2E8B57] mt-0.5 tabular-nums">
                  {formatRupiah(reportSummary?.total_pellet_saved_rp ?? 0)}
                </p>
              </div>
              <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-3">
                <p className="text-[11px] font-bold text-[#52655A]">
                  Total Pemasukan Kas
                </p>
                <p className="text-base font-extrabold text-[#1F6E43] mt-0.5 tabular-nums">
                  {formatRupiah(reportSummary?.total_income_rp ?? 0)}
                </p>
              </div>
              <div className="rounded-xl bg-[#F8FAF9] border border-[#D6E4DC] p-3">
                <p className="text-[11px] font-bold text-[#52655A]">
                  Kepatuhan K3
                </p>
                <p className="text-base font-extrabold text-[#1A241E] mt-0.5 tabular-nums">
                  {formatDecimal(
                    reportSummary?.k3_compliance_rate_pct ?? 0,
                    1,
                  )}
                  %{" "}
                  <span className="text-[11px] font-semibold text-[#52655A]">
                    ({reportSummary?.k3_total_checks ?? 0}x)
                  </span>
                </p>
              </div>
            </div>

            {/* Tombol Primer Penuh: Unduh Ringkasan Dampak */}
            <button
              type="button"
              disabled={exportingDataset !== null}
              onClick={() => void handleExportCsv("summary")}
              className="w-full min-h-[48px] rounded-xl bg-[#1F6E43] hover:bg-[#195936] text-white font-bold py-3 px-4 text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {exportingDataset === "summary"
                  ? "Menyiapkan Ringkasan CSV..."
                  : "Unduh Ringkasan Dampak (CSV)"}
              </span>
            </button>

            {/* Grid Tombol Sekunder per Tabel */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#52655A]">
                Ekspor Detail Per Tabel (CSV)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {SECONDARY_EXPORTS.map((item) => {
                  const isDownloading = exportingDataset === item.dataset;
                  return (
                    <button
                      key={item.dataset}
                      type="button"
                      disabled={exportingDataset !== null}
                      onClick={() => void handleExportCsv(item.dataset)}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-[#EAF3EE] hover:bg-[#DCECE3] border border-[#C6DFD1] text-[#1F6E43] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {isDownloading ? "Mengunduh..." : item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 5. Riwayat Checklist K3 */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1A241E]">
                Riwayat Checklist K3
              </h3>
              <span className="text-xs font-semibold text-[#52655A]">
                Total {k3Summary?.total_checks ?? 0} catatan
              </span>
            </div>

            {k3Loading && !k3Data ? (
              <div className="rounded-2xl bg-white border border-[#D6E4DC] p-6 text-center text-sm text-[#52655A]">
                Memuat riwayat checklist K3...
              </div>
            ) : !k3Data || k3Data.items.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#D6E4DC] p-6 text-center text-sm text-[#52655A]">
                Belum ada checklist K3 tercatat.
              </div>
            ) : (
              <div className="space-y-2.5">
                {k3Data.items.map((item) => {
                  const isConfirming = confirmDeleteK3Id === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                              item.all_safe
                                ? "bg-[#EAF3EE] text-[#1F6E43] border-[#BFE0CD]"
                                : !item.gas_hose_safe
                                  ? "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]"
                                  : "bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]"
                            }`}
                          >
                            {item.all_safe
                              ? "Lulus & Aman"
                              : !item.gas_hose_safe
                                ? "Gas Belum Aman"
                                : "Perlu Perbaikan"}
                          </span>
                          <span className="text-xs font-bold text-[#1A241E]">
                            {item.pic_name}
                          </span>
                          <span className="text-xs text-[#52655A]">
                            &middot; {formatDateId(item.check_date)}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {[
                            { label: "APD", ok: item.gloves_mask },
                            { label: "Cuci Tangan", ok: item.handwash },
                            { label: "Kebersihan", ok: item.box_hygiene },
                            { label: "Selang Gas", ok: item.gas_hose_safe },
                          ].map((badge) => (
                            <span
                              key={badge.label}
                              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                                badge.ok
                                  ? "bg-[#F8FAF9] text-[#1F6E43] border-[#C6DFD1]"
                                  : "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]"
                              }`}
                            >
                              {badge.ok ? "✓" : "✕"} {badge.label}
                            </span>
                          ))}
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
                              disabled={deletingK3Id === item.id}
                              onClick={() => void handleDeleteK3(item.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#DC2626] text-white text-xs font-bold cursor-pointer"
                            >
                              {deletingK3Id === item.id ? "..." : "Hapus"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteK3Id(null)}
                              className="px-2 py-1.5 rounded-lg bg-[#F3F4F6] text-[#374151] text-xs font-bold cursor-pointer"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteK3Id(item.id)}
                            aria-label="Hapus checklist K3"
                            className="p-2 rounded-xl text-[#52655A] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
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
    </div>
  );
}
