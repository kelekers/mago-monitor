import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Coins,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";

import {
  ApiError,
  createCashTransaction,
  deleteCashTransaction,
  getCashTransactions,
} from "../lib/api";
import { formatDateId, formatRupiah, getTodayWibIso } from "../lib/format";
import type { CashListResponse, CashTxType } from "../types/api";

export type FinanceSubTab = "cash" | "k3";

interface FinanceK3PageProps {
  refreshSignal: number;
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

function computeSplitPreview(amountRp: number) {
  const kader = Math.round(amountRp * 0.6);
  const lembaga = Math.round(amountRp * 0.2);
  const ops = amountRp - kader - lembaga;
  return { kader, lembaga, ops };
}

export function FinanceK3Page({
  refreshSignal,
  onRefreshingChange,
}: FinanceK3PageProps) {
  const [subTab, setSubTab] = useState<FinanceSubTab>("cash");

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

  // Delete confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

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

  useEffect(() => {
    void loadCash(txFilter);
  }, [loadCash, refreshSignal, txFilter]);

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
        <section className="rounded-2xl bg-[#FFFFFF] border border-[#D6E4DC] p-6 text-center space-y-3 mt-2">
          <div className="w-12 h-12 rounded-2xl bg-[#EAF3EE] text-[#1F6E43] flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-[#EAF3EE] text-[#1F6E43]">
              Sprint 5
            </span>
            <h2 className="text-lg font-bold text-[#1A241E] pt-1">
              K3 & Ekspor Laporan
            </h2>
          </div>
          <p className="text-sm text-[#52655A] leading-relaxed max-w-md mx-auto">
            Checklist K3 Harian & Ekspor CSV Laporan Dampak akan hadir pada
            Sprint 5.
          </p>
        </section>
      )}
    </div>
  );
}
