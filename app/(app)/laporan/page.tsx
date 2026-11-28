"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useStore } from "@/components/store-provider";
import { Button, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { Icon } from "@/components/icon";
import { FinanceChart } from "@/components/finance-chart";
import { PeriodFilter } from "@/components/period-filter";
import {
  canExportReports,
  inventorySummary,
  transactionSummary,
} from "@/lib/inventory";
import {
  buildFinanceSeries,
  categoryPerformance,
  downloadCsv,
  filterByPeriod,
  periodFromPreset,
  periodLabel,
  periodSlug,
  productCsv,
  productPerformance,
  transactionCsv,
  type PeriodValue,
} from "@/lib/reporting";
import { idr, num, pct } from "@/lib/format";

export default function LaporanPage() {
  const { transactions, products, categories, users } = useStore();
  const { user } = useAuth();
  const [period, setPeriod] = useState<PeriodValue>(() =>
    periodFromPreset("30d"),
  );
  const canExport = canExportReports(user?.role);

  const inventory = useMemo(() => inventorySummary(products), [products]);
  const periodRows = useMemo(
    () => filterByPeriod(transactions, period),
    [transactions, period],
  );
  const summary = useMemo(
    () => transactionSummary(periodRows),
    [periodRows],
  );
  const series = useMemo(
    () => buildFinanceSeries(transactions, period),
    [transactions, period],
  );
  const productRows = useMemo(
    () => productPerformance(periodRows, products, categories),
    [periodRows, products, categories],
  );
  const categoryRows = useMemo(
    () =>
      categoryPerformance(periodRows, products, categories).filter(
        (row) => row.transactions > 0,
      ),
    [periodRows, products, categories],
  );

  const activeCategoryCount = useMemo(
    () =>
      new Set(
        products
          .filter((product) => product.active)
          .map((product) => product.categoryId),
      ).size,
    [products],
  );

  const exportTransactions = () => {
    const { headers, rows } = transactionCsv(
      periodRows,
      products,
      categories,
      users,
    );
    downloadCsv(
      `stokku-mutasi-${periodSlug(period)}.csv`,
      headers,
      rows,
    );
  };

  const exportProducts = () => {
    const { headers, rows } = productCsv(productRows);
    downloadCsv(
      `stokku-produk-${periodSlug(period)}.csv`,
      headers,
      rows,
    );
  };

  return (
    <div className="page">
      <PageHeader
        title="Laporan HPP & invoice"
        description={
          <>
            <strong>{num(summary.outCount)} transaksi keluar</strong> pada{" "}
            {periodLabel(period)}. HPP memakai snapshot modal saat transaksi;
            profit dihitung dari invoice dikurangi HPP.
          </>
        }
        actions={
          <>
            <LinkButton
              href="/mutasi"
              variant="secondary"
              icon="mutasi"
              className="header-secondary"
            >
              Buka mutasi
            </LinkButton>
            {canExport ? (
              <Button
                variant="primary"
                icon="download"
                onClick={exportTransactions}
                disabled={!periodRows.length}
                title="Unduh CSV kompatibel Excel"
              >
                Ekspor CSV
              </Button>
            ) : (
              <span className="role-note">
                Akses baca · ekspor khusus Admin &amp; Sales
              </span>
            )}
          </>
        }
      />

      <section className="report-filter" aria-label="Filter periode laporan">
        <div className="report-filter-copy">
          <span>Periode laporan</span>
          <strong>{periodLabel(period)}</strong>
        </div>
        <PeriodFilter value={period} onChange={setPeriod} />
      </section>

      <section
        className="kpi-row kpi-row-5 report-kpis"
        aria-label="KPI finansial dan persediaan"
      >
        <div className="kpi-cell kpi-cell-lead">
          <span className="kpi-label">Profit realisasi</span>
          <strong
            className={`kpi-value num ${
              summary.profit < 0 ? "is-negative" : ""
            }`}
          >
            {idr(summary.profit)}
          </strong>
          <span className="kpi-note">
            margin {pct(summary.marginPct)} dari invoice
          </span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Pendapatan invoice</span>
          <strong className="kpi-value num">{idr(summary.revenue)}</strong>
          <span className="kpi-note">
            {summary.outCount} transaksi keluar
          </span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Total HPP</span>
          <strong className="kpi-value num">{idr(summary.cogs)}</strong>
          <span className="kpi-note">
            {num(summary.unitsOut)} unit terjual
          </span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Stok aktif</span>
          <strong className="kpi-value num">{num(inventory.skuCount)}</strong>
          <span className="kpi-note">
            di {activeCategoryCount} kategori · posisi saat ini
          </span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Nilai modal tersedia</span>
          <strong className="kpi-value num">{idr(inventory.stockValue)}</strong>
          <span className="kpi-note">
            {num(inventory.totalUnits)} unit · posisi saat ini
          </span>
        </div>
      </section>

      <div className="report-grid">
        <section className="panel report-panel report-chart-panel">
          <div className="panel-head report-panel-head">
            <div>
              <h2>Pendapatan vs HPP</h2>
              <p>Nilai invoice dan HPP pada tiap titik periode.</p>
            </div>
          </div>
          <FinanceChart buckets={series} />
        </section>

        <section className="panel report-panel report-category-panel">
          <div className="panel-head report-panel-head">
            <div>
              <h2>Kontribusi kategori</h2>
              <p>Pendapatan invoice dan HPP per kategori.</p>
            </div>
          </div>

          {categoryRows.length ? (
            <div className="report-category-list">
              {categoryRows.map((row, index) => {
                const share =
                  summary.revenue > 0
                    ? (row.revenue / summary.revenue) * 100
                    : 0;
                return (
                  <div className="report-category-row" key={row.key}>
                    <div className="report-category-head">
                      <span>{row.name}</span>
                      <strong className="num">{idr(row.revenue)}</strong>
                    </div>
                    <div className="report-category-track" aria-hidden="true">
                      <span
                        className={index === 0 ? "is-lead" : ""}
                        style={{ width: `${Math.max(0, share)}%` }}
                      />
                    </div>
                    <div className="report-category-meta">
                      <span>HPP {idr(row.cogs)}</span>
                      <span>
                        {num(row.qty)} unit · margin {pct(row.marginPct)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title="Belum ada penjualan"
              description="Kontribusi kategori muncul setelah ada stok keluar pada periode ini."
            />
          )}
        </section>
      </div>

      <section className="panel report-panel report-products">
        <div className="panel-head report-panel-head">
          <div>
            <h2>Kinerja produk</h2>
            <p>Diurutkan dari pendapatan invoice terbesar.</p>
          </div>
          {canExport ? (
            <Button
              variant="secondary"
              icon="download"
              onClick={exportProducts}
              disabled={!productRows.length}
              title="Unduh CSV kompatibel Excel"
            >
              Ekspor produk
            </Button>
          ) : null}
        </div>

        {productRows.length ? (
          <>
            <div className="report-table-wrap">
              <table className="report-table">
                <thead>
                  <tr>
                    <th scope="col">Produk</th>
                    <th scope="col" className="num">
                      Unit
                    </th>
                    <th scope="col" className="num">
                      Transaksi
                    </th>
                    <th scope="col" className="num">
                      HPP
                    </th>
                    <th scope="col" className="num">
                      Invoice
                    </th>
                    <th scope="col" className="num">
                      Profit
                    </th>
                    <th scope="col" className="num">
                      Margin
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {productRows.map((row) => (
                    <tr key={row.productId}>
                      <td>
                        <span className="report-product-cell">
                          <Link
                            href={`/produk?open=${encodeURIComponent(row.sku)}`}
                          >
                            {row.name}
                          </Link>
                          <span>
                            <span className="mono-id">{row.sku}</span>
                            <span className="dot-sep">·</span>
                            {row.categoryName}
                          </span>
                        </span>
                      </td>
                      <td className="num">{num(row.qty)}</td>
                      <td className="num">{row.transactions}</td>
                      <td className="num">{idr(row.cogs)}</td>
                      <td className="num">{idr(row.revenue)}</td>
                      <td className="num">
                        <span
                          className={row.profit < 0 ? "is-negative" : undefined}
                        >
                          {idr(row.profit)}
                        </span>
                      </td>
                      <td className="num">
                        <span
                          className={
                            row.marginPct < 0 ? "is-negative" : undefined
                          }
                        >
                          {pct(row.marginPct)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Total periode</td>
                    <td className="num">{num(summary.unitsOut)}</td>
                    <td className="num">{summary.outCount}</td>
                    <td className="num">{idr(summary.cogs)}</td>
                    <td className="num">{idr(summary.revenue)}</td>
                    <td className="num">
                      <span
                        className={
                          summary.profit < 0 ? "is-negative" : undefined
                        }
                      >
                        {idr(summary.profit)}
                      </span>
                    </td>
                    <td className="num">{pct(summary.marginPct)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="report-mobile-list">
              {productRows.map((row) => (
                <article className="report-mobile-row" key={row.productId}>
                  <div className="report-mobile-head">
                    <Link
                      href={`/produk?open=${encodeURIComponent(row.sku)}`}
                    >
                      {row.name}
                    </Link>
                    <strong className="num">{idr(row.revenue)}</strong>
                  </div>
                  <div className="report-mobile-sub">
                    <span className="mono-id">{row.sku}</span>
                    <span className="dot-sep">·</span>
                    {row.categoryName}
                  </div>
                  <div className="report-mobile-figures">
                    <span>
                      {num(row.qty)} unit · {row.transactions} transaksi
                    </span>
                    <span>
                      HPP <strong className="num">{idr(row.cogs)}</strong>
                    </span>
                    <span>
                      Profit{" "}
                      <strong
                        className={`num ${
                          row.profit < 0 ? "is-negative" : ""
                        }`}
                      >
                        {idr(row.profit)}
                      </strong>{" "}
                      · {pct(row.marginPct)}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : (
          <EmptyState
            title="Belum ada stok keluar"
            description="Kinerja produk muncul setelah ada transaksi keluar pada periode ini."
            action={
              <LinkButton href="/mutasi" variant="secondary" icon="mutasi">
                Buka mutasi
              </LinkButton>
            }
          />
        )}
      </section>

      <div className="report-export-note">
        <Icon name="info" size={14} />
        <span>
          Ekspor CSV memakai pemisah koma, encoding UTF-8, dan nilai angka asli
          agar langsung terbaca di Excel.
        </span>
      </div>
    </div>
  );
}
