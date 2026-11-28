"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "./auth-provider";
import { useStore } from "./store-provider";
import { useToast } from "./toast-provider";
import { Button, Field, Sheet, StatusPill } from "./ui";
import { Icon } from "./icon";
import { canEditProducts, canStockIn, canStockOut, getStockStatus, marginFor } from "@/lib/inventory";
import { formatDate, idr, num, pct } from "@/lib/format";
import { UNIT_LABEL, type Product, type Unit } from "@/lib/types";

interface ProductSheetProps {
  open: boolean;
  product?: Product | null;
  initialMode?: "view" | "edit";
  onClose: () => void;
  onRequestArchive?: (product: Product) => void;
  onRequestRestore?: (product: Product) => void;
  onStockIn?: (product: Product) => void;
  onStockOut?: (product: Product) => void;
}

interface FormState {
  sku: string;
  name: string;
  categoryId: string;
  unit: Unit;
  stock: string;
  minStock: string;
  costPrice: string;
  sellingPrice: string;
}

const emptyForm: FormState = {
  sku: "",
  name: "",
  categoryId: "",
  unit: "pcs",
  stock: "0",
  minStock: "5",
  costPrice: "0",
  sellingPrice: "0",
};

type FormErrors = Partial<Record<keyof FormState, string>>;

const toForm = (product: Product): FormState => ({
  sku: product.sku,
  name: product.name,
  categoryId: String(product.categoryId),
  unit: product.unit,
  stock: String(product.stock),
  minStock: String(product.minStock),
  costPrice: String(product.costPrice),
  sellingPrice: String(product.sellingPrice),
});

export function ProductSheet({
  open,
  product = null,
  initialMode = "edit",
  onClose,
  onRequestArchive,
  onRequestRestore,
  onStockIn,
  onStockOut,
}: ProductSheetProps) {
  const { categories, createProduct, updateProduct } = useStore();
  const { user } = useAuth();
  const { notify } = useToast();
  const canEdit = canEditProducts(user?.role) && (product?.active ?? true);
  const canIn = canStockIn(user?.role);
  const canOut = canStockOut(user?.role);
  const [mode, setMode] = useState<"view" | "edit">(
    product && canEdit ? initialMode : "view",
  );
  const [form, setForm] = useState<FormState>(emptyForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formMessage, setFormMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (product) {
      setForm(toForm(product));
      setMode(canEdit ? initialMode : "view");
    } else {
      setForm({
        ...emptyForm,
        categoryId: categories[0] ? String(categories[0].id) : "",
      });
      setMode("edit");
    }
    setErrors({});
    setFormMessage("");
  }, [open, product, categories, initialMode, canEdit]);

  const readOnly = mode === "view" || !canEdit;
  const creating = !product;
  const categoryName = useMemo(
    () =>
      categories.find((category) => category.id === Number(form.categoryId))
        ?.name ?? "—",
    [categories, form.categoryId],
  );
  const cost = Number(form.costPrice) || 0;
  const selling = Number(form.sellingPrice) || 0;
  const previewMargin = selling - cost;
  const previewMarginPct = selling > 0 ? (previewMargin / selling) * 100 : 0;
  const status = product ? getStockStatus(product) : null;

  const set = (key: keyof FormState, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setFormMessage("");
  };

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (!form.name.trim()) next.name = "Nama produk wajib diisi.";
    if (!form.sku.trim()) {
      next.sku = "Kode SKU wajib diisi.";
    } else if (!/^[A-Za-z0-9-]+$/.test(form.sku.trim())) {
      next.sku = "Gunakan huruf, angka, atau tanda hubung.";
    }
    if (!form.categoryId) next.categoryId = "Pilih kategori produk.";
    if (!Number.isInteger(Number(form.stock)) || Number(form.stock) < 0) {
      next.stock = "Stok harus bilangan bulat 0 atau lebih.";
    }
    if (!Number.isInteger(Number(form.minStock)) || Number(form.minStock) < 0) {
      next.minStock = "Batas minimum harus 0 atau lebih.";
    }
    if (!Number.isFinite(Number(form.costPrice)) || Number(form.costPrice) < 0) {
      next.costPrice = "Harga modal tidak boleh negatif.";
    }
    if (
      !Number.isFinite(Number(form.sellingPrice)) ||
      Number(form.sellingPrice) < 0
    ) {
      next.sellingPrice = "Harga jual tidak boleh negatif.";
    }
    return next;
  };

  const save = async () => {
    if (saving) return;
    const nextErrors = validate();
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      setFormMessage("Periksa kembali kolom yang ditandai.");
      return;
    }

    const base = {
      sku: form.sku.trim().toUpperCase(),
      name: form.name.trim(),
      categoryId: Number(form.categoryId),
      unit: form.unit,
      minStock: Number(form.minStock),
      costPrice: Number(form.costPrice),
      sellingPrice: Number(form.sellingPrice),
    };

    setSaving(true);
    const result = product
      ? await updateProduct(product.id, base)
      : await createProduct({ ...base, stock: Number(form.stock) });
    setSaving(false);

    if (!result.ok) {
      setFormMessage(result.message);
      if (result.message.toLowerCase().includes("sku")) {
        setErrors((current) => ({ ...current, sku: result.message }));
      }
      return;
    }

    notify(
      product
        ? "Perubahan produk sudah disimpan."
        : "Produk baru ditambahkan ke master data.",
    );
    onClose();
  };

  const unit = form.unit || "pcs";

  return (
    <Sheet
      open={open}
      title={
        creating
          ? "Tambah produk"
          : mode === "view"
            ? "Detail produk"
            : "Ubah produk"
      }
      description={
        creating
          ? "Lengkapi identitas, stok awal, dan harga dasar produk."
          : product?.name
      }
      onClose={onClose}
      footer={
        <div className="sheet-actions">
          <div className="sheet-actions-left">
            {product &&
            product.active &&
            canEdit &&
            mode === "edit" &&
            onRequestArchive ? (
              <button
                type="button"
                className="text-button text-danger"
                onClick={() => onRequestArchive(product)}
              >
                <Icon name="archive" size={14} />
                Arsipkan
              </button>
            ) : null}
            {product && !product.active && onRequestRestore ? (
              <button
                type="button"
                className="text-button"
                onClick={() => onRequestRestore(product)}
              >
                <Icon name="restore" size={14} />
                Aktifkan kembali
              </button>
            ) : null}
          </div>
          <div className="sheet-actions-right">
            <Button variant="ghost" onClick={onClose}>
              {readOnly ? "Tutup" : "Batal"}
            </Button>
            {readOnly && canEdit && product?.active && mode === "view" ? (
              <Button
                variant="primary"
                onClick={() => setMode("edit")}
                icon="edit"
              >
                Ubah produk
              </Button>
            ) : null}
            {!readOnly ? (
              <Button
                variant="primary"
                onClick={save}
                disabled={saving}
                icon={creating ? "plus" : "check"}
              >
                {saving
                  ? "Menyimpan…"
                  : creating
                    ? "Simpan produk"
                    : "Simpan perubahan"}
              </Button>
            ) : null}
          </div>
        </div>
      }
    >
      <div className="product-sheet-summary">
        <div>
          <span className="summary-label">Status stok</span>
          {status ? (
            <StatusPill status={status} />
          ) : (
            <span className="summary-value">Belum tersimpan</span>
          )}
        </div>
        <div>
          <span className="summary-label">Nilai modal</span>
          <span className="summary-value num">
            {product ? idr(product.stock * product.costPrice) : "—"}
          </span>
        </div>
        <div>
          <span className="summary-label">Margin per unit</span>
          <span
            className={`summary-value num ${
              product && marginFor(product).margin < 0 ? "is-negative" : ""
            }`}
          >
            {product
              ? `${idr(marginFor(product).margin)} · ${pct(marginFor(product).percent)}`
              : "—"}
          </span>
        </div>
      </div>

      {product &&
      product.active &&
      mode === "view" &&
      ((canIn && onStockIn) || (canOut && onStockOut)) ? (
        <div className="stock-action-bar">
          <div>
            <strong>Mutasi stok</strong>
            <span>
              Stok berubah lewat transaksi masuk atau keluar, bukan dari form
              master.
            </span>
          </div>
          <div className="stock-action-buttons">
            {canIn && onStockIn ? (
              <Button
                variant="secondary"
                icon="stockIn"
                onClick={() => onStockIn(product)}
              >
                Stok masuk
              </Button>
            ) : null}
            {canOut && onStockOut ? (
              <Button
                variant="secondary"
                icon="stockOut"
                onClick={() => onStockOut(product)}
              >
                Stok keluar
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      <form
        id="product-form"
        className="form-stack"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
        noValidate
      >
        <fieldset className="form-section" disabled={readOnly}>
          <legend>Identitas produk</legend>
          <div className="form-grid">
            <Field label="Kode SKU" htmlFor="product-sku" error={errors.sku} hint="Huruf, angka, atau tanda hubung.">
              <input
                id="product-sku"
                className="mono-input"
                value={form.sku}
                onChange={(event) => set("sku", event.target.value.toUpperCase())}
                placeholder="ATK-019"
                aria-invalid={Boolean(errors.sku)}
              />
            </Field>
            <Field label="Satuan" htmlFor="product-unit">
              <select
                id="product-unit"
                value={form.unit}
                onChange={(event) => set("unit", event.target.value)}
              >
                {(Object.keys(UNIT_LABEL) as Unit[]).map((unitOption) => (
                  <option key={unitOption} value={unitOption}>
                    {UNIT_LABEL[unitOption]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Nama produk" htmlFor="product-name" error={errors.name} className="field-span">
              <input
                id="product-name"
                value={form.name}
                onChange={(event) => set("name", event.target.value)}
                placeholder="Contoh: Lakban cokelat 2 inci"
                aria-invalid={Boolean(errors.name)}
              />
            </Field>
            <Field label="Kategori" htmlFor="product-category" error={errors.categoryId} className="field-span">
              <select
                id="product-category"
                value={form.categoryId}
                onChange={(event) => set("categoryId", event.target.value)}
                aria-invalid={Boolean(errors.categoryId)}
              >
                <option value="">Pilih kategori</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </fieldset>

        <fieldset className="form-section" disabled={readOnly}>
          <legend>Persediaan</legend>
          <div className="form-grid">
            <Field
              label={creating ? "Stok awal" : "Stok saat ini"}
              htmlFor="product-stock"
              error={errors.stock}
              hint={
                creating
                  ? `Jumlah ${unit} yang tercatat saat produk dibuat.`
                  : "Stok hanya berubah melalui mutasi masuk atau keluar."
              }
            >
              <div className="input-suffix">
                <input
                  id="product-stock"
                  type="number"
                  min={0}
                  step={1}
                  value={form.stock}
                  onChange={(event) => set("stock", event.target.value)}
                  aria-invalid={Boolean(errors.stock)}
                  disabled={!creating}
                />
                <span>{unit}</span>
              </div>
            </Field>
            <Field label="Batas minimum" htmlFor="product-min-stock" error={errors.minStock} hint="Produk ditandai menipis saat stok mencapai angka ini.">
              <div className="input-suffix">
                <input
                  id="product-min-stock"
                  type="number"
                  min={0}
                  step={1}
                  value={form.minStock}
                  onChange={(event) => set("minStock", event.target.value)}
                  aria-invalid={Boolean(errors.minStock)}
                />
                <span>{unit}</span>
              </div>
            </Field>
          </div>
        </fieldset>

        <fieldset className="form-section" disabled={readOnly}>
          <legend>Harga dasar</legend>
          <div className="form-grid">
            <Field label="Harga modal per unit" htmlFor="product-cost" error={errors.costPrice}>
              <div className="input-prefix">
                <span>Rp</span>
                <input
                  id="product-cost"
                  type="number"
                  min={0}
                  step={100}
                  value={form.costPrice}
                  onChange={(event) => set("costPrice", event.target.value)}
                  aria-invalid={Boolean(errors.costPrice)}
                />
              </div>
            </Field>
            <Field label="Harga jual per unit" htmlFor="product-selling" error={errors.sellingPrice}>
              <div className="input-prefix">
                <span>Rp</span>
                <input
                  id="product-selling"
                  type="number"
                  min={0}
                  step={100}
                  value={form.sellingPrice}
                  onChange={(event) => set("sellingPrice", event.target.value)}
                  aria-invalid={Boolean(errors.sellingPrice)}
                />
              </div>
            </Field>
          </div>
          <div className={`margin-preview ${previewMargin < 0 ? "is-negative" : ""}`}>
            <div>
              <span>Margin per unit</span>
              <strong className="num">{idr(previewMargin)}</strong>
            </div>
            <div>
              <span>Margin dari harga jual</span>
              <strong className="num">{pct(previewMarginPct)}</strong>
            </div>
            <p>
              Estimasi ini memakai harga master saat ini, bukan snapshot HPP
              transaksi.
            </p>
          </div>
        </fieldset>
      </form>

      {formMessage ? (
        <div className="form-message" role="alert">
          <Icon name="alert" size={15} />
          {formMessage}
        </div>
      ) : null}

      {product ? (
        <div className="product-meta">
          <span>
            Kategori <strong>{categoryName}</strong>
          </span>
          <span>
            Diperbarui <strong>{formatDate(product.updatedAt)}</strong>
          </span>
          <span>
            SKU <strong className="mono">{product.sku}</strong>
          </span>
          <span>
            Stok tercatat{" "}
            <strong className="num">
              {num(product.stock)} {product.unit}
            </strong>
          </span>
        </div>
      ) : null}
    </Sheet>
  );
}
