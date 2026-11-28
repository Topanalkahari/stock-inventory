"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useStore } from "@/components/store-provider";
import {
  Avatar,
  Button,
  EmptyState,
  LinkButton,
  PageHeader,
  StatusPill,
  StockGauge,
} from "@/components/ui";
import { Icon } from "@/components/icon";
import { ProductSheet } from "@/components/product-sheet";
import { PeriodFilter } from "@/components/period-filter";
import { FinanceChart } from "@/components/finance-chart";
import {
  canEditProducts,
  categoryStats,
  getStockStatus,
  inventorySummary,
  lowStockProducts,
  transactionSummary,
} from "@/lib/inventory";
import {
  buildFinanceSeries,
  filterByPeriod,
  periodFromPreset,
  periodLabel,
  type PeriodValue,
} from "@/lib/reporting";
import { formatActivityTime, idr, num, pct } from "@/lib/format";

export default function RingkasanPage() {
  const { products, categories, users, activities, transactions } = useStore();
  const { user } = useAuth();
  const [productSheet, setProductSheet] = useState(false);
  const [salesPeriod, setSalesPeriod] = useState<PeriodValue>(() =>
    periodFromPreset("7d"),
  );
  const canAdd = canEditProducts(user?.role);

  const summary = useMemo(() => inventorySummary(products), [products]);
  const salesRows = useMemo(
    () => filterByPeriod(transactions, salesPeriod),
    [transactions, salesPeriod],
  );
  const salesSummary = useMemo(
    () => transactionSummary(salesRows),
    [salesRows],
  );
  const salesSeries = useMemo(
    () => buildFinanceSeries(transactions, salesPeriod),
    [transactions, salesPeriod],
  );
  const lowStock = useMemo(
    () => lowStockProducts(products).slice(0, 5),
    [products],
  );
  const categoriesWithData = useMemo(
    () => categoryStats(products, categories).filter((item) => item.skuCount > 0),
    [products, categories],
  );
  const maxCategoryValue = Math.max(
    1,
    ...categoriesWithData.map((item) => item.value),
  );
  const recentActivity = activities.slice(0, 4);
  const userMap = useMemo(
    () => new Map(users.map((item) => [item.id, item])),
    [users],
  );

  return (
    <div className="page">
      <PageHeader
        title="Ringkasan"
        description={
          <>
            <strong>{summary.attentionCount} produk</strong> perlu perhatian hari
            ini. Nilai modal dihitung dari stok aktif dan harga master; HPP
            realisasi ada di Mutasi stok.
          </>
        }
        actions={
          <>
            <LinkButton
              href="/produk"
              variant="secondary"
              icon="produk"
              className="header-secondary"
            >
              Lihat produk
            </LinkButton>
            {canAdd ? (
              <Button
                variant="primary"
                icon="plus"
                onClick={() => setProductSheet(true)}
              >
                Tambah produk
              </Button>
            ) : null}
          </>
        }
      />

      {summary.attentionCount > 0 ? (
        <Link
          href="/produk?status=perhatian"
          className="attention-banner"
          aria-label={`${summary.attentionCount} produk perlu restock. Buka antrean.`}
        >
          <span className="attention-signal" aria-hidden="true" />
          <span>
            <strong>{summary.outCount} stok habis</strong>
            <span className="attention-sep">·</span>
            {summary.lowCount} produk di bawah batas minimum
          </span>
          <span className="attention-action">
            Tinjau antrean
            <Icon name="chevronRight" size={14} />
          </span>
        </Link>
      ) : null}

      <section className="kpi-row" aria-label="Ringkasan kondisi stok">
        <div className="kpi-cell">
          <span className="kpi-label">SKU aktif</span>
          <strong className="kpi-value num">{num(summary.skuCount)}</strong>
          <span className="kpi-note">
            di {categoriesWithData.length} kategori
          </span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Unit tersedia</span>
          <strong className="kpi-value num">{num(summary.totalUnits)}</strong>
          <span className="kpi-note">akumulasi stok fisik</span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Nilai modal</span>
          <strong className="kpi-value num">{idr(summary.stockValue)}</strong>
          <span className="kpi-note">stok aktif × harga modal</span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Perlu restock</span>
          <strong className="kpi-value num">{summary.attentionCount}</strong>
          <span className="kpi-note">
            {summary.lowCount} menipis · {summary.outCount} habis
          </span>
        </div>
      </section>

      <section className="panel sales-panel" aria-label="Kinerja penjualan">
        <div className="panel-head">
          <div>
            <h2>Kinerja penjualan</h2>
            <p>HPP, invoice, dan profit dari stok keluar pada periode terpilih.</p>
          </div>
          <Link href="/laporan" className="text-link">
            Laporan lengkap
            <Icon name="chevronRight" size={14} />
          </Link>
        </div>

        <div className="sales-toolbar">
          <PeriodFilter
            value={salesPeriod}
            onChange={setSalesPeriod}
            compact
          />
          <span className="sales-period">{periodLabel(salesPeriod)}</span>
        </div>

        <div className="sales-body">
          <div className="sales-kpis">
            <div className="sales-kpi">
              <span className="sales-kpi-label">Profit realisasi</span>
              <strong
                className={`sales-kpi-value sales-kpi-value-lead num ${
                  salesSummary.profit < 0 ? "is-negative" : ""
                }`}
              >
                {idr(salesSummary.profit)}
              </strong>
              <span className="sales-kpi-note">
                margin {pct(salesSummary.marginPct)} ·{" "}
                {salesSummary.outCount} transaksi keluar
              </span>
            </div>
            <div className="sales-kpi">
              <span className="sales-kpi-label">Pendapatan invoice</span>
              <strong className="sales-kpi-value num">
                {idr(salesSummary.revenue)}
              </strong>
              <span className="sales-kpi-note">
                {num(salesSummary.unitsOut)} unit terjual
              </span>
            </div>
            <div className="sales-kpi">
              <span className="sales-kpi-label">Total HPP</span>
              <strong className="sales-kpi-value num">
                {idr(salesSummary.cogs)}
              </strong>
              <span className="sales-kpi-note">
                snapshot modal per transaksi
              </span>
            </div>
          </div>

          <div className="sales-chart">
            <FinanceChart buckets={salesSeries} compact />
          </div>
        </div>
      </section>

      <div className="dashboard-main">
        <section className="panel restock-panel">
          <div className="panel-head">
            <div>
              <h2>Antrean restock</h2>
              <p>Diurutkan dari stok paling kritis.</p>
            </div>
            <Link href="/produk?status=perhatian" className="text-link">
              Lihat semua
              <Icon name="chevronRight" size={14} />
            </Link>
          </div>

          {lowStock.length ? (
            <div className="restock-list">
              {lowStock.map((product) => (
                <Link
                  key={product.id}
                  className="restock-row"
                  href={`/produk?open=${encodeURIComponent(product.sku)}`}
                >
                  <div className="restock-identity">
                    <strong>{product.name}</strong>
                    <span>
                      <span className="mono-id">{product.sku}</span>
                      <span className="dot-sep">·</span>
                      {
                        categories.find(
                          (category) => category.id === product.categoryId,
                        )?.name
                      }
                    </span>
                  </div>
                  <div className="restock-gauge">
                    <StockGauge
                      stock={product.stock}
                      minStock={product.minStock}
                      unit={product.unit}
                    />
                  </div>
                  <StatusPill status={getStockStatus(product)} />
                  <span className="restock-open" aria-hidden="true">
                    <Icon name="chevronRight" size={15} />
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              title="Tidak ada antrean restock"
              description="Semua produk aktif berada di atas batas minimum."
            />
          )}

          <div className="panel-foot-note">
            <Icon name="info" size={14} />
            <span>
              Batas minimum bisa diubah dari detail tiap produk.
            </span>
          </div>
        </section>

        <div className="dashboard-side">
          <section className="panel valuation-panel">
            <div className="panel-head compact">
              <div>
                <h2>Valuasi persediaan</h2>
                <p>Nilai aset barang yang masih di gudang.</p>
              </div>
            </div>
            <div className="valuation-lead">
              <span>Nilai modal tersedia</span>
              <strong className="num">{idr(summary.stockValue)}</strong>
              <span className="valuation-base">
                Dari {num(summary.totalUnits)} unit di {summary.skuCount} SKU
              </span>
            </div>
            <div className="valuation-split">
              <div>
                <span>Potensi nilai jual</span>
                <strong className="num">{idr(summary.potentialValue)}</strong>
              </div>
              <div>
                <span>Margin kotor</span>
                <strong className="num">{idr(summary.grossMargin)}</strong>
                <span className="valuation-pct num">
                  {pct(summary.grossMarginPct)}
                </span>
              </div>
            </div>
          </section>

          <section className="panel category-panel">
            <div className="panel-head compact">
              <div>
                <h2>Nilai modal per kategori</h2>
              </div>
              <Link href="/kategori" className="text-link">
                Kategori
                <Icon name="chevronRight" size={14} />
              </Link>
            </div>
            <div className="category-bars">
              {categoriesWithData.map((category, index) => (
                <div className="category-bar-row" key={category.id}>
                  <div className="category-bar-label">
                    <span>{category.name}</span>
                    <span className="num">{idr(category.value)}</span>
                  </div>
                  <div className="thin-bar" aria-hidden="true">
                    <span
                      className={index === 0 ? "is-ink" : ""}
                      style={{
                        width: `${(category.value / maxCategoryValue) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      <section className="panel activity-panel">
        <div className="panel-head">
          <div>
            <h2>Aktivitas terbaru</h2>
            <p>Perubahan produk, kategori, akses, dan mutasi stok.</p>
          </div>
          {user?.role === "ADMIN" ? (
            <Link href="/pengguna" className="text-link">
              Tim &amp; akses
              <Icon name="chevronRight" size={14} />
            </Link>
          ) : null}
        </div>
        <div className="activity-list">
          {recentActivity.map((entry) => {
            const actor = userMap.get(entry.actorId);
            return (
              <div className="activity-row" key={entry.id}>
                {actor ? <Avatar user={actor} size={28} /> : <span className="avatar avatar-neutral" />}
                <div className="activity-copy">
                  <strong>{entry.message}</strong>
                  <span>{entry.detail}</span>
                </div>
                <span className="activity-time">
                  {formatActivityTime(entry.at)}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <ProductSheet
        open={productSheet}
        onClose={() => setProductSheet(false)}
      />
    </div>
  );
}
