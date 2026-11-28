"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useStore } from "@/components/store-provider";
import {
  Button,
  EmptyState,
  MovementPill,
  PageHeader,
  Sheet,
} from "@/components/ui";
import { Icon } from "@/components/icon";
import { StockSheet } from "@/components/stock-sheet";
import { PeriodFilter } from "@/components/period-filter";
import {
  canExportReports,
  canStockIn,
  canStockOut,
  newestTransactions,
  transactionSummary,
} from "@/lib/inventory";
import {
  ALL_PERIOD,
  downloadCsv,
  filterByPeriod,
  periodLabel,
  periodSlug,
  transactionCsv,
  type PeriodValue,
} from "@/lib/reporting";
import { formatDate, formatDateTime, formatTime, idr, num, pct } from "@/lib/format";
import type { StockTransaction, TransactionType } from "@/lib/types";

type TypeFilter = "semua" | TransactionType;

const PAGE_SIZE = 10;

const typeTabs: { value: TypeFilter; label: string }[] = [
  { value: "semua", label: "Semua" },
  { value: "IN", label: "Stok masuk" },
  { value: "OUT", label: "Stok keluar" },
];

export default function MutasiPage() {
  const { transactions, products, categories, users } = useStore();
  const { user } = useAuth();
  const canIn = canStockIn(user?.role);
  const canOut = canStockOut(user?.role);
  const canExport = canExportReports(user?.role);

  const [typeFilter, setTypeFilter] = useState<TypeFilter>("semua");
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState<PeriodValue>(ALL_PERIOD);
  const [page, setPage] = useState(1);
  const [stockSheet, setStockSheet] = useState<{
    mode: "in" | "out";
    productId?: string;
  } | null>(null);
  const [detail, setDetail] = useState<StockTransaction | null>(null);

  useEffect(() => {
    setPage(1);
  }, [typeFilter, query, period]);

  const productMap = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );
  const userMap = useMemo(
    () => new Map(users.map((member) => [member.id, member])),
    [users],
  );
  const sorted = useMemo(
    () => newestTransactions(transactions),
    [transactions],
  );

  const periodRows = useMemo(
    () => filterByPeriod(sorted, period),
    [sorted, period],
  );

  const baseRows = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return periodRows;
    return periodRows.filter((transaction) => {
      const product = productMap.get(transaction.productId);
      return (
        transaction.refNumber.toLowerCase().includes(normalized) ||
        transaction.notes.toLowerCase().includes(normalized) ||
        product?.name.toLowerCase().includes(normalized) ||
        product?.sku.toLowerCase().includes(normalized)
      );
    });
  }, [periodRows, query, productMap]);

  const counts = useMemo(
    () => ({
      semua: baseRows.length,
      IN: baseRows.filter((transaction) => transaction.type === "IN").length,
      OUT: baseRows.filter((transaction) => transaction.type === "OUT").length,
    }),
    [baseRows],
  );

  const filtered = useMemo(
    () =>
      typeFilter === "semua"
        ? baseRows
        : baseRows.filter((transaction) => transaction.type === typeFilter),
    [baseRows, typeFilter],
  );
  const summary = useMemo(
    () => transactionSummary(filtered),
    [filtered],
  );

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const detailProduct = detail ? productMap.get(detail.productId) : null;
  const detailOfficer = detail ? userMap.get(detail.actorId) : null;
  const detailMargin =
    detail && detail.totalInvoiceAmount
      ? ((detail.realizedProfit ?? 0) / detail.totalInvoiceAmount) * 100
      : 0;
  const canRepeatDetail =
    detail &&
    ((detail.type === "IN" && canIn) || (detail.type === "OUT" && canOut));

  const openStock = (mode: "in" | "out", productId?: string) => {
    setDetail(null);
    setStockSheet({ mode, productId });
  };

  const exportRows = () => {
    const { headers, rows } = transactionCsv(
      filtered,
      products,
      categories,
      users,
    );
    const typeSuffix =
      typeFilter === "semua" ? "" : `-${typeFilter.toLowerCase()}`;
    downloadCsv(
      `stokku-mutasi-${periodSlug(period)}${typeSuffix}.csv`,
      headers,
      rows,
    );
  };

  const hasPeriod = Boolean(period.from || period.to);

  return (
    <div className="page">
      <PageHeader
        title="Mutasi stok"
        description={
          <>
            <strong>{num(transactions.length)} transaksi</strong> tercatat.
            Setiap stok keluar menyimpan snapshot harga modal saat transaksi,
            bukan harga master terkini.
          </>
        }
        actions={
          <>
            {canExport ? (
              <Button
                variant="secondary"
                icon="download"
                onClick={exportRows}
                disabled={!filtered.length}
                title="Unduh CSV kompatibel Excel"
              >
                Ekspor CSV
              </Button>
            ) : null}
            {canIn ? (
              <Button
                variant={canOut ? "secondary" : "primary"}
                icon="stockIn"
                onClick={() => openStock("in")}
              >
                Stok masuk
              </Button>
            ) : null}
            {canOut ? (
              <Button
                variant="primary"
                icon="stockOut"
                onClick={() => openStock("out")}
              >
                Stok keluar
              </Button>
            ) : null}
            {!canIn && !canOut ? (
              <span className="role-note">Akses baca · mutasi dibatasi</span>
            ) : null}
          </>
        }
      />

      <div className="list-top">
        <div className="tabs" role="tablist" aria-label="Filter jenis mutasi">
          {typeTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={typeFilter === tab.value}
              className={`tab ${typeFilter === tab.value ? "is-active" : ""}`}
              onClick={() => setTypeFilter(tab.value)}
            >
              {tab.label}
              <span className="tab-count">{counts[tab.value]}</span>
            </button>
          ))}
        </div>

        <div className="toolbar">
          <div className="toolbar-search">
            <Icon name="search" size={15} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari referensi, produk, atau catatan"
              aria-label="Cari mutasi stok"
            />
            {query ? (
              <button
                type="button"
                className="input-clear"
                onClick={() => setQuery("")}
                aria-label="Hapus pencarian"
              >
                <Icon name="close" size={13} />
              </button>
            ) : null}
          </div>
          <PeriodFilter value={period} onChange={setPeriod} />
        </div>

        <div className="list-meta">
          <span>
            {filtered.length} transaksi
            {query ? ` untuk “${query.trim()}”` : ""}
          </span>
          <span className="list-meta-note">
            {hasPeriod ? `${periodLabel(period)} · ` : ""}
            Snapshot modal dan invoice tersimpan per transaksi.
          </span>
        </div>
      </div>

      <section className="filter-summary" aria-label="Rekap filter aktif">
        <div>
          <span>Unit keluar</span>
          <strong className="num">{num(summary.unitsOut)}</strong>
          <span>{summary.outCount} transaksi keluar</span>
        </div>
        <div>
          <span>HPP terjual</span>
          <strong className="num">{idr(summary.cogs)}</strong>
          <span>dari snapshot modal</span>
        </div>
        <div>
          <span>Nilai invoice</span>
          <strong className="num">{idr(summary.revenue)}</strong>
          <span>harga invoice tercatat</span>
        </div>
        <div>
          <span>Profit realisasi</span>
          <strong
            className={`num ${summary.profit < 0 ? "is-negative" : ""}`}
          >
            {idr(summary.profit)}
          </strong>
          <span>margin {pct(summary.marginPct)}</span>
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="panel empty-table-panel">
          <EmptyState
            title={
              query
                ? "Tidak ada mutasi yang cocok"
                : typeFilter === "IN"
                  ? "Belum ada stok masuk"
                  : typeFilter === "OUT"
                    ? "Belum ada stok keluar"
                    : "Belum ada mutasi stok"
            }
            description={
              query
                ? "Coba nomor referensi, nama produk, atau catatan lain."
                : "Catat stok masuk atau stok keluar agar pergerakan barang dan HPP tercatat."
            }
            action={
              query ? (
                <Button variant="secondary" onClick={() => setQuery("")}>
                  Hapus pencarian
                </Button>
              ) : canIn ? (
                <Button
                  variant="primary"
                  icon="stockIn"
                  onClick={() => openStock("in")}
                >
                  Catat stok masuk
                </Button>
              ) : canOut ? (
                <Button
                  variant="primary"
                  icon="stockOut"
                  onClick={() => openStock("out")}
                >
                  Catat stok keluar
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          <div className="trx-table-wrap">
            <table className="trx-table">
              <thead>
                <tr>
                  <th className="col-time">Waktu</th>
                  <th className="col-type">Jenis</th>
                  <th className="col-ref">Referensi</th>
                  <th>Produk</th>
                  <th className="num col-qty">Qty</th>
                  <th className="num col-unit">Modal satuan</th>
                  <th className="num">Total modal</th>
                  <th className="num col-unit">Invoice satuan</th>
                  <th className="num">Total invoice</th>
                  <th className="num col-profit">Profit</th>
                  <th className="col-officer">Petugas</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((transaction) => {
                  const product = productMap.get(transaction.productId);
                  const officer = userMap.get(transaction.actorId);
                  return (
                    <tr key={transaction.id}>
                      <td className="col-time">
                        <span className="trx-date">
                          {formatDate(transaction.transactionDate)}
                        </span>
                        <span className="cell-sub">
                          {formatTime(transaction.transactionDate)}
                        </span>
                      </td>
                      <td className="col-type">
                        <MovementPill type={transaction.type} />
                      </td>
                      <td className="col-ref">
                        <button
                          type="button"
                          className="trx-ref"
                          onClick={() => setDetail(transaction)}
                        >
                          {transaction.refNumber}
                        </button>
                        {transaction.notes ? (
                          <span className="cell-sub trx-note">
                            {transaction.notes}
                          </span>
                        ) : null}
                      </td>
                      <td>
                        <span className="trx-product">
                          <strong>{product?.name ?? "Produk tidak ditemukan"}</strong>
                          <span>
                            <span className="mono-id">
                              {product?.sku ?? "—"}
                            </span>
                            <span className="dot-sep">·</span>
                            {product?.unit ?? "unit"}
                          </span>
                        </span>
                      </td>
                      <td className="num col-qty">
                        <span className="cell-number">{num(transaction.qty)}</span>
                        <span className="unit-suffix">
                          {" "}
                          {product?.unit}
                        </span>
                      </td>
                      <td className="num col-unit">
                        {idr(transaction.unitCostSnapshot)}
                      </td>
                      <td className="num">
                        {idr(transaction.totalCostAmount)}
                      </td>
                      <td className="num col-unit">
                        {transaction.unitInvoicePrice !== null
                          ? idr(transaction.unitInvoicePrice)
                          : "—"}
                      </td>
                      <td className="num">
                        {transaction.totalInvoiceAmount !== null
                          ? idr(transaction.totalInvoiceAmount)
                          : "—"}
                      </td>
                      <td className="num col-profit">
                        {transaction.realizedProfit !== null ? (
                          <span
                            className={
                              transaction.realizedProfit < 0
                                ? "is-negative"
                                : ""
                            }
                          >
                            {idr(transaction.realizedProfit)}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="col-officer">
                        <span className="trx-officer">
                          {officer?.name ?? "—"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="trx-mobile-list">
            {visible.map((transaction) => {
              const product = productMap.get(transaction.productId);
              const officer = userMap.get(transaction.actorId);
              return (
                <article className="trx-mobile-row" key={transaction.id}>
                  <div className="trx-mobile-head">
                    <span className="trx-mobile-ref">
                      <MovementPill type={transaction.type} />
                      <strong>{transaction.refNumber}</strong>
                    </span>
                    <span className="trx-mobile-date">
                      {formatDate(transaction.transactionDate)} ·{" "}
                      {formatTime(transaction.transactionDate)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="trx-mobile-main"
                    onClick={() => setDetail(transaction)}
                  >
                    <span className="trx-mobile-product">
                      {product?.name ?? "Produk tidak ditemukan"}
                    </span>
                    <span className="trx-mobile-sub">
                      <span className="mono-id">{product?.sku ?? "—"}</span>
                      <span className="dot-sep">·</span>
                      {num(transaction.qty)} {product?.unit ?? "unit"}
                      <span className="dot-sep">·</span>
                      {officer?.name ?? "—"}
                    </span>
                    <span className="trx-mobile-figures">
                      <span>
                        Modal{" "}
                        <strong className="num">
                          {idr(transaction.totalCostAmount)}
                        </strong>
                      </span>
                      {transaction.totalInvoiceAmount !== null ? (
                        <span>
                          Invoice{" "}
                          <strong className="num">
                            {idr(transaction.totalInvoiceAmount)}
                          </strong>
                        </span>
                      ) : null}
                      {transaction.realizedProfit !== null ? (
                        <span>
                          Profit{" "}
                          <strong
                            className={`num ${
                              transaction.realizedProfit < 0
                                ? "is-negative"
                                : ""
                            }`}
                          >
                            {idr(transaction.realizedProfit)}
                          </strong>
                        </span>
                      ) : null}
                    </span>
                  </button>
                </article>
              );
            })}
          </div>

          <div className="pagination">
            <span>
              {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filtered.length)} dari{" "}
              {filtered.length} transaksi
            </span>
            <div className="pagination-controls">
              <button
                type="button"
                className="icon-button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={safePage === 1}
                aria-label="Halaman sebelumnya"
              >
                <Icon name="chevronLeft" size={16} />
              </button>
              <span className="pagination-page">
                {safePage} / {pageCount}
              </span>
              <button
                type="button"
                className="icon-button"
                onClick={() =>
                  setPage((current) => Math.min(pageCount, current + 1))
                }
                disabled={safePage === pageCount}
                aria-label="Halaman berikutnya"
              >
                <Icon name="chevronRight" size={16} />
              </button>
            </div>
          </div>
        </>
      )}

      <StockSheet
        open={Boolean(stockSheet)}
        mode={stockSheet?.mode ?? "in"}
        initialProductId={stockSheet?.productId ?? null}
        onClose={() => setStockSheet(null)}
      />

      <Sheet
        open={Boolean(detail)}
        title="Detail mutasi"
        description={
          detail
            ? `${detail.refNumber} · ${detail.type === "IN" ? "Stok masuk" : "Stok keluar"}`
            : undefined
        }
        onClose={() => setDetail(null)}
        footer={
          <div className="sheet-actions sheet-actions-end">
            {canRepeatDetail && detail ? (
              <Button
                variant="secondary"
                icon={detail.type === "IN" ? "stockIn" : "stockOut"}
                onClick={() =>
                  openStock(
                    detail.type === "IN" ? "in" : "out",
                    detail.productId,
                  )
                }
              >
                Catat lagi
              </Button>
            ) : null}
            <Button variant="ghost" onClick={() => setDetail(null)}>
              Tutup
            </Button>
          </div>
        }
      >
        {detail ? (
          <>
            <div className="detail-lead">
              <div>
                <span>
                  {detail.type === "OUT"
                    ? "Total invoice"
                    : "Total modal masuk"}
                </span>
                <strong className="num">
                  {idr(
                    detail.type === "OUT"
                      ? detail.totalInvoiceAmount ?? 0
                      : detail.totalCostAmount,
                  )}
                </strong>
              </div>
              <MovementPill type={detail.type} />
            </div>

            <div className="detail-grid">
              <div>
                <span>Waktu transaksi</span>
                <strong>{formatDateTime(detail.transactionDate)}</strong>
              </div>
              <div>
                <span>Petugas pencatat</span>
                <strong>{detailOfficer?.name ?? "—"}</strong>
              </div>
              <div>
                <span>Produk</span>
                <strong>
                  {detailProduct?.name ?? "Produk tidak ditemukan"}
                </strong>
              </div>
              <div>
                <span>SKU / jumlah</span>
                <strong>
                  <span className="mono">
                    {detailProduct?.sku ?? "—"}
                  </span>{" "}
                  · {num(detail.qty)} {detailProduct?.unit ?? "unit"}
                </strong>
              </div>
              <div>
                <span>Harga modal snapshot</span>
                <strong className="num">
                  {idr(detail.unitCostSnapshot)}
                </strong>
              </div>
              <div>
                <span>Total modal / HPP</span>
                <strong className="num">
                  {idr(detail.totalCostAmount)}
                </strong>
              </div>
              {detail.type === "OUT" ? (
                <>
                  <div>
                    <span>Harga invoice satuan</span>
                    <strong className="num">
                      {idr(detail.unitInvoicePrice ?? 0)}
                    </strong>
                  </div>
                  <div>
                    <span>Profit realisasi</span>
                    <strong
                      className={`num ${
                        (detail.realizedProfit ?? 0) < 0
                          ? "is-negative"
                          : ""
                      }`}
                    >
                      {idr(detail.realizedProfit ?? 0)} ·{" "}
                      {pct(detailMargin)}
                    </strong>
                  </div>
                </>
              ) : null}
              <div className="detail-span">
                <span>Catatan</span>
                <strong>{detail.notes || "—"}</strong>
              </div>
            </div>

            {detail.type === "OUT" && detailProduct ? (
              <div className="snapshot-compare">
                <div>
                  <span>Modal master saat ini</span>
                  <strong className="num">
                    {idr(detailProduct.costPrice)}
                  </strong>
                </div>
                <div>
                  <span>Modal snapshot transaksi</span>
                  <strong className="num">
                    {idr(detail.unitCostSnapshot)}
                  </strong>
                </div>
                <p>
                  HPP transaksi ini tetap {idr(detail.totalCostAmount)}{" "}
                  meskipun harga modal master diperbarui.
                </p>
              </div>
            ) : null}

            <div className="detail-audit">
              <Icon name="lock" size={14} />
              <span>
                Transaksi tidak dapat diubah dari layar ini. Snapshot modal dan
                invoice dipertahankan untuk audit HPP.
              </span>
            </div>
          </>
        ) : null}
      </Sheet>
    </div>
  );
}
