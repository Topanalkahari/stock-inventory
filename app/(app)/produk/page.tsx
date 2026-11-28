"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useStore } from "@/components/store-provider";
import { useToast } from "@/components/toast-provider";
import {
  Button,
  EmptyState,
  PageHeader,
  Sheet,
  StatusPill,
  StockGauge,
} from "@/components/ui";
import { Icon } from "@/components/icon";
import { ProductSheet } from "@/components/product-sheet";
import { StockSheet } from "@/components/stock-sheet";
import {
  canEditProducts,
  getStockStatus,
  marginFor,
} from "@/lib/inventory";
import { idr, num, pct } from "@/lib/format";
import { ROLE_SHORT, type Product } from "@/lib/types";

type StatusFilter =
  | "semua"
  | "aman"
  | "perhatian"
  | "menipis"
  | "habis"
  | "arsip";

type SortKey = "terbaru" | "nama" | "stok" | "nilai";

const PAGE_SIZE = 10;

const statusTabs: { value: StatusFilter; label: string }[] = [
  { value: "semua", label: "Semua" },
  { value: "aman", label: "Aman" },
  { value: "perhatian", label: "Perlu restock" },
  { value: "menipis", label: "Menipis" },
  { value: "habis", label: "Habis" },
  { value: "arsip", label: "Diarsipkan" },
];

export default function ProdukPage() {
  const {
    ready,
    products,
    categories,
    archiveProduct,
    restoreProduct,
  } = useStore();
  const { user } = useAuth();
  const { notify } = useToast();
  const canEdit = canEditProducts(user?.role);
  const canArchive = user?.role === "ADMIN";

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("semua");
  const [categoryFilter, setCategoryFilter] = useState("semua");
  const [sort, setSort] = useState<SortKey>("terbaru");
  const [page, setPage] = useState(1);
  const [initialized, setInitialized] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState<"view" | "edit">("view");
  const [creating, setCreating] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    type: "archive" | "restore";
    product: Product;
  } | null>(null);
  const [pendingBusy, setPendingBusy] = useState(false);
  const [stockSheet, setStockSheet] = useState<{
    mode: "in" | "out";
    productId?: string;
  } | null>(null);

  useEffect(() => {
    if (!ready || initialized) return;
    const params = new URLSearchParams(window.location.search);
    const initialStatus = params.get("status");
    const initialQuery = params.get("q") ?? "";
    const openSku = params.get("open");
    if (
      initialStatus === "perhatian" ||
      initialStatus === "aman" ||
      initialStatus === "menipis" ||
      initialStatus === "habis" ||
      initialStatus === "arsip"
    ) {
      setStatus(initialStatus);
    }
    if (initialQuery) setQuery(initialQuery);
    if (openSku) {
      const product = products.find(
        (item) => item.sku.toLowerCase() === openSku.toLowerCase(),
      );
      if (product) {
        setSelectedId(product.id);
        setSheetMode(
          canEditProducts(user?.role) && product.active ? "edit" : "view",
        );
        setSheetOpen(true);
      }
    }
    setInitialized(true);
  }, [ready, initialized, products, user?.role]);

  useEffect(() => {
    setPage(1);
  }, [query, status, categoryFilter, sort]);

  const categoryNames = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories],
  );

  const baseRows = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return products.filter((product) => {
      if (
        categoryFilter !== "semua" &&
        product.categoryId !== Number(categoryFilter)
      ) {
        return false;
      }
      if (!normalized) return true;
      return (
        product.name.toLowerCase().includes(normalized) ||
        product.sku.toLowerCase().includes(normalized)
      );
    });
  }, [products, query, categoryFilter]);

  const counts = useMemo(() => {
    const active = baseRows.filter((product) => product.active);
    return {
      semua: active.length,
      aman: active.filter((product) => getStockStatus(product) === "aman")
        .length,
      perhatian: active.filter(
        (product) => product.stock <= product.minStock,
      ).length,
      menipis: active.filter(
        (product) => getStockStatus(product) === "menipis",
      ).length,
      habis: active.filter((product) => getStockStatus(product) === "habis")
        .length,
      arsip: baseRows.filter((product) => !product.active).length,
    } satisfies Record<StatusFilter, number>;
  }, [baseRows]);

  const filtered = useMemo(() => {
    const matching = baseRows.filter((product) => {
      if (status === "arsip") return !product.active;
      if (!product.active) return false;
      if (status === "semua") return true;
      if (status === "perhatian") return product.stock <= product.minStock;
      return getStockStatus(product) === status;
    });

    return [...matching].sort((a, b) => {
      if (sort === "nama") return a.name.localeCompare(b.name, "id");
      if (sort === "stok") return a.stock - b.stock;
      if (sort === "nilai") {
        return b.stock * b.costPrice - a.stock * a.costPrice;
      }
      return (
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
    });
  }, [baseRows, status, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );
  const selected = selectedId
    ? products.find((product) => product.id === selectedId) ?? null
    : null;

  const openDetail = (product: Product, mode: "view" | "edit") => {
    setSelectedId(product.id);
    setCreating(false);
    setSheetMode(
      mode === "edit" && canEdit && product.active ? "edit" : "view",
    );
    setSheetOpen(true);
  };

  const openCreate = () => {
    setSelectedId(null);
    setCreating(true);
    setSheetMode("edit");
    setSheetOpen(true);
  };

  const closeSheet = () => {
    setSheetOpen(false);
    setCreating(false);
    setSelectedId(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has("open")) {
      url.searchParams.delete("open");
      window.history.replaceState(
        null,
        "",
        `${url.pathname}${url.search ? url.search : ""}`,
      );
    }
  };

  const confirmPending = async () => {
    if (!pendingAction) return;
    setPendingBusy(true);
    const result =
      pendingAction.type === "archive"
        ? await archiveProduct(pendingAction.product.id)
        : await restoreProduct(pendingAction.product.id);
    setPendingBusy(false);
    if (!result.ok) {
      notify(result.message, "error");
      return;
    }
    notify(
      pendingAction.type === "archive"
        ? "Produk dipindahkan ke arsip."
        : "Produk aktif kembali di master data.",
    );
    setPendingAction(null);
    setSelectedId(null);
    setSheetOpen(false);
  };

  const activeCount = products.filter((product) => product.active).length;
  const attentionCount = products.filter(
    (product) => product.active && product.stock <= product.minStock,
  ).length;

  return (
    <div className="page">
      <PageHeader
        title="Produk"
        description={
          <>
            {activeCount} SKU aktif · <strong>{attentionCount} perlu restock</strong>.
            Harga dan batas minimum tersimpan di master.
          </>
        }
        actions={
          canEdit ? (
            <Button variant="primary" icon="plus" onClick={openCreate}>
              Tambah produk
            </Button>
          ) : (
            <span className="role-note">
              Akses {ROLE_SHORT[user?.role ?? "SALES"]} · hanya lihat
            </span>
          )
        }
      />

      <div className="list-top">
        <div className="tabs" role="tablist" aria-label="Filter status stok">
          {statusTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={status === tab.value}
              className={`tab ${status === tab.value ? "is-active" : ""}`}
              onClick={() => setStatus(tab.value)}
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
              placeholder="Cari nama atau SKU"
              aria-label="Cari produk"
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
          <div className="toolbar-controls">
            <label className="select-control">
              <span className="sr-only">Filter kategori</span>
              <select
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
              >
                <option value="semua">Semua kategori</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              <Icon name="chevronDown" size={14} />
            </label>
            <label className="select-control">
              <span className="sr-only">Urutkan produk</span>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as SortKey)}
              >
                <option value="terbaru">Terbaru diperbarui</option>
                <option value="nama">Nama A–Z</option>
                <option value="stok">Stok terendah</option>
                <option value="nilai">Nilai modal terbesar</option>
              </select>
              <Icon name="sort" size={14} />
            </label>
          </div>
        </div>

        <div className="list-meta">
          <span>
            {status === "arsip"
              ? `${filtered.length} produk diarsipkan`
              : `${filtered.length} produk`}
            {query ? ` untuk “${query.trim()}”` : ""}
          </span>
          {status === "arsip" ? (
            <span className="list-meta-note">
              Arsip tidak dihitung dalam stok aktif.
            </span>
          ) : null}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="panel empty-table-panel">
          <EmptyState
            title={
              query
                ? "Tidak ada produk yang cocok"
                : status === "arsip"
                  ? "Belum ada produk diarsipkan"
                  : "Belum ada produk di tampilan ini"
            }
            description={
              query
                ? "Coba kata kunci lain, atau hapus filter kategori."
                : status === "arsip"
                  ? "Produk yang dinonaktifkan akan muncul di sini."
                  : "Ubah filter status atau tambahkan produk baru."
            }
            action={
              query ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    setCategoryFilter("semua");
                  }}
                >
                  Hapus filter
                </Button>
              ) : canEdit ? (
                <Button variant="primary" icon="plus" onClick={openCreate}>
                  Tambah produk
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          <div className="product-table-wrap">
            <table className="product-table">
              <thead>
                <tr>
                  <th>Produk</th>
                  <th className="col-category">Kategori</th>
                  <th className="num col-stock">Stok</th>
                  <th className="num col-money">Harga modal</th>
                  <th className="num col-money">Harga jual</th>
                  <th className="num col-margin">Margin / unit</th>
                  <th className="num col-value">Nilai modal</th>
                  <th>Status</th>
                  <th aria-label="Aksi" />
                </tr>
              </thead>
              <tbody>
                {visible.map((product) => {
                  const productStatus = getStockStatus(product);
                  const margin = marginFor(product);
                  return (
                    <tr key={product.id}>
                      <td>
                        <button
                          type="button"
                          className="row-identity"
                          onClick={() => openDetail(product, "view")}
                        >
                          <strong>{product.name}</strong>
                          <span>
                            <span className="mono-id">{product.sku}</span>
                            <span className="dot-sep">·</span>
                            {product.unit}
                            <span className="inline-category">
                              {" "}
                              · {categoryNames.get(product.categoryId)}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className="col-category">
                        {categoryNames.get(product.categoryId) ?? "—"}
                      </td>
                      <td className="num col-stock">
                        <span className="cell-number">
                          {num(product.stock)}
                          <span className="unit-suffix"> {product.unit}</span>
                        </span>
                        <span className="mini-gauge">
                          <StockGauge
                            stock={product.stock}
                            minStock={product.minStock}
                            unit={product.unit}
                            compact
                            showLabels={false}
                          />
                        </span>
                        <span className="cell-sub">
                          min. {num(product.minStock)}
                        </span>
                      </td>
                      <td className="num col-money">
                        {idr(product.costPrice)}
                      </td>
                      <td className="num col-money">
                        {idr(product.sellingPrice)}
                      </td>
                      <td className="num col-margin">
                        <span
                          className={`cell-number ${margin.margin < 0 ? "is-negative" : ""}`}
                        >
                          {idr(margin.margin)}
                        </span>
                        <span className="cell-sub">{pct(margin.percent)}</span>
                      </td>
                      <td className="num col-value">
                        {idr(product.stock * product.costPrice)}
                      </td>
                      <td>
                        <StatusPill status={productStatus} />
                      </td>
                      <td className="cell-action">
                        {product.active && canEdit ? (
                          <button
                            type="button"
                            className="row-action"
                            onClick={() => openDetail(product, "edit")}
                          >
                            Ubah
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="row-action"
                            onClick={() => openDetail(product, "view")}
                          >
                            Lihat
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="product-mobile-list">
            {visible.map((product) => {
              const productStatus = getStockStatus(product);
              const margin = marginFor(product);
              return (
                <article className="product-mobile-row" key={product.id}>
                  <button
                    type="button"
                    className="product-mobile-main"
                    onClick={() => openDetail(product, "view")}
                  >
                    <span className="product-mobile-head">
                      <strong>{product.name}</strong>
                      <span className="num product-mobile-stock">
                        {num(product.stock)}
                        <span className="unit-suffix"> {product.unit}</span>
                      </span>
                    </span>
                    <span className="product-mobile-sub">
                      <span className="mono-id">{product.sku}</span>
                      <span className="dot-sep">·</span>
                      {categoryNames.get(product.categoryId)}
                      <span className="dot-sep">·</span>
                      min. {num(product.minStock)}
                    </span>
                    <span className="product-mobile-figures">
                      <span>
                        Modal <strong className="num">{idr(product.costPrice)}</strong>
                      </span>
                      <span>
                        Jual <strong className="num">{idr(product.sellingPrice)}</strong>
                      </span>
                      <span>
                        Margin{" "}
                        <strong className={`num ${margin.margin < 0 ? "is-negative" : ""}`}>
                          {pct(margin.percent)}
                        </strong>
                      </span>
                    </span>
                  </button>
                  <div className="product-mobile-side">
                    <StatusPill status={productStatus} />
                    {product.active && canEdit ? (
                      <button
                        type="button"
                        className="row-action"
                        onClick={() => openDetail(product, "edit")}
                      >
                        Ubah
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="row-action"
                        onClick={() => openDetail(product, "view")}
                      >
                        Lihat
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="pagination">
            <span>
              {filtered.length ? (
                <>
                  {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, filtered.length)} dari{" "}
                  {filtered.length} produk
                </>
              ) : (
                "0 produk"
              )}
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

      <ProductSheet
        open={sheetOpen}
        product={creating ? null : selected}
        initialMode={sheetMode}
        onClose={closeSheet}
        onRequestArchive={
          canArchive
            ? (product) => {
                setSheetOpen(false);
                setPendingAction({ type: "archive", product });
              }
            : undefined
        }
        onRequestRestore={(product) => {
          setSheetOpen(false);
          setPendingAction({ type: "restore", product });
        }}
        onStockIn={(product) => {
          setSheetOpen(false);
          setSelectedId(null);
          setStockSheet({ mode: "in", productId: product.id });
        }}
        onStockOut={(product) => {
          setSheetOpen(false);
          setSelectedId(null);
          setStockSheet({ mode: "out", productId: product.id });
        }}
      />

      <Sheet
        open={Boolean(pendingAction)}
        title={
          pendingAction?.type === "archive"
            ? "Arsipkan produk?"
            : "Aktifkan kembali produk?"
        }
        description={
          pendingAction?.product
            ? `${pendingAction.product.name} · ${pendingAction.product.sku}`
            : undefined
        }
        onClose={() => setPendingAction(null)}
        width="dialog"
        role="alertdialog"
        footer={
          <div className="sheet-actions sheet-actions-end">
            <Button variant="ghost" onClick={() => setPendingAction(null)}>
              Batal
            </Button>
            <Button
              variant={pendingAction?.type === "archive" ? "danger" : "primary"}
              onClick={confirmPending}
              disabled={pendingBusy}
            >
              {pendingBusy
                ? "Memproses…"
                : pendingAction?.type === "archive"
                  ? "Arsipkan produk"
                  : "Aktifkan kembali"}
            </Button>
          </div>
        }
      >
        <p className="dialog-copy">
          {pendingAction?.type === "archive"
            ? "Produk berhenti dihitung dalam stok aktif, tetapi riwayat dan datanya tetap tersimpan. Kamu bisa mengaktifkannya kembali dari tab Diarsipkan."
            : "Produk akan kembali muncul di daftar aktif dan dihitung dalam ringkasan stok."}
        </p>
      </Sheet>

      <StockSheet
        open={Boolean(stockSheet)}
        mode={stockSheet?.mode ?? "in"}
        initialProductId={stockSheet?.productId ?? null}
        onClose={() => setStockSheet(null)}
      />
    </div>
  );
}
