"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "./auth-provider";
import { useStore } from "./store-provider";
import { useToast } from "./toast-provider";
import { Button, Field, MovementPill, Sheet, StockGauge } from "./ui";
import { Icon } from "./icon";
import {
  idr,
  isoFromDateInput,
  num,
  pct,
  todayInput,
} from "@/lib/format";
import type { StockInInput, StockOutInput } from "@/lib/types";

type MovementMode = "in" | "out";

interface StockSheetProps {
  open: boolean;
  mode: MovementMode;
  initialProductId?: string | null;
  onClose: () => void;
}

interface FormState {
  productId: string;
  qty: string;
  price: string;
  refNumber: string;
  notes: string;
  date: string;
  updateMasterCost: boolean;
}

type FormErrors = Partial<
  Record<"productId" | "qty" | "price" | "refNumber" | "date", string>
>;

const emptyForm: FormState = {
  productId: "",
  qty: "1",
  price: "0",
  refNumber: "",
  notes: "",
  date: todayInput(),
  updateMasterCost: false,
};

export function StockSheet({
  open,
  mode,
  initialProductId = null,
  onClose,
}: StockSheetProps) {
  const { products, createStockIn, createStockOut } = useStore();
  const { user } = useAuth();
  const { notify } = useToast();
  const isIn = mode === "in";
  const activeProducts = useMemo(
    () =>
      products
        .filter((product) => product.active)
        .sort((a, b) => a.name.localeCompare(b.name, "id")),
    [products],
  );
  const [form, setForm] = useState<FormState>(emptyForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formMessage, setFormMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const preferred =
      activeProducts.find((product) => product.id === initialProductId) ??
      activeProducts[0] ??
      null;
    setForm({
      productId: preferred?.id ?? "",
      qty: "1",
      price: String(
        preferred
          ? isIn
            ? preferred.costPrice
            : preferred.sellingPrice
          : 0,
      ),
      refNumber: "",
      notes: "",
      date: todayInput(),
      updateMasterCost: false,
    });
    setErrors({});
    setFormMessage("");
  }, [open, isIn, initialProductId, activeProducts]);

  const selected = activeProducts.find(
    (product) => product.id === form.productId,
  );
  const unit = selected?.unit ?? "unit";
  const qty = Number(form.qty) || 0;
  const price = Number(form.price) || 0;
  const stockBefore = selected?.stock ?? 0;
  const stockAfter = isIn ? stockBefore + qty : stockBefore - qty;
  const unitCost = isIn ? price : selected?.costPrice ?? 0;
  const unitInvoice = isIn ? 0 : price;
  const totalCost = Math.round(qty * unitCost * 100) / 100;
  const totalInvoice = Math.round(qty * unitInvoice * 100) / 100;
  const profit = totalInvoice - totalCost;
  const marginPct = totalInvoice > 0 ? (profit / totalInvoice) * 100 : 0;
  const overStock = !isIn && qty > stockBefore;
  const quantityInvalid = !Number.isInteger(qty) || qty < 1;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (key !== "notes" && key !== "updateMasterCost") {
      setErrors((current) => ({ ...current, [key]: undefined }));
    }
    setFormMessage("");
  };

  const selectProduct = (productId: string) => {
    const product = activeProducts.find((item) => item.id === productId);
    setForm((current) => ({
      ...current,
      productId,
      price: String(
        product ? (isIn ? product.costPrice : product.sellingPrice) : 0,
      ),
    }));
    setErrors((current) => ({
      ...current,
      productId: undefined,
      qty: undefined,
      price: undefined,
    }));
    setFormMessage("");
  };

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (!selected) next.productId = "Pilih produk terlebih dahulu.";
    if (quantityInvalid) {
      next.qty = "Jumlah harus bilangan bulat minimal 1.";
    } else if (overStock) {
      next.qty = `Stok tersedia hanya ${num(stockBefore)} ${unit}.`;
    }
    if (!Number.isFinite(price) || price < 0) {
      next.price = isIn
        ? "Harga modal tidak boleh negatif."
        : "Harga invoice tidak boleh negatif.";
    }
    if (!form.refNumber.trim()) {
      next.refNumber = isIn
        ? "Nomor PO atau referensi wajib diisi."
        : "Nomor invoice wajib diisi.";
    }
    if (!form.date || !isoFromDateInput(form.date)) {
      next.date = "Tanggal transaksi wajib diisi.";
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

    const transactionDate = isoFromDateInput(form.date);
    setSaving(true);
    const result = isIn
      ? await createStockIn({
          productId: form.productId,
          qty,
          unitCost: price,
          refNumber: form.refNumber.trim(),
          notes: form.notes.trim(),
          transactionDate,
          updateMasterCost: form.updateMasterCost,
        } satisfies StockInInput)
      : await createStockOut({
          productId: form.productId,
          qty,
          unitInvoicePrice: price,
          refNumber: form.refNumber.trim(),
          notes: form.notes.trim(),
          transactionDate,
        } satisfies StockOutInput);
    setSaving(false);

    if (!result.ok) {
      setFormMessage(result.message);
      if (result.message.toLowerCase().includes("stok")) {
        setErrors((current) => ({ ...current, qty: result.message }));
      }
      return;
    }

    notify(
      isIn
        ? form.updateMasterCost
          ? "Stok masuk tercatat dan harga modal master diperbarui."
          : "Stok masuk tercatat dengan snapshot harga modal."
        : "Stok keluar tercatat dengan snapshot HPP.",
    );
    onClose();
  };

  return (
    <Sheet
      open={open}
      title={isIn ? "Catat stok masuk" : "Catat stok keluar"}
      description={
        isIn
          ? "Pembelian atau restock dengan harga modal aktual."
          : "Invoice penjualan dengan snapshot HPP saat transaksi."
      }
      onClose={onClose}
      footer={
        <div className="sheet-actions sheet-actions-end">
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button
            variant="primary"
            icon={isIn ? "stockIn" : "stockOut"}
            onClick={save}
            disabled={saving || !user}
          >
            {saving
              ? "Menyimpan…"
              : isIn
                ? "Simpan stok masuk"
                : "Simpan stok keluar"}
          </Button>
        </div>
      }
    >
      <div className="movement-context">
        <div>
          <span>Stok saat ini</span>
          <strong className="num">
            {num(stockBefore)} {unit}
          </strong>
        </div>
        <div>
          <span>Harga modal master</span>
          <strong className="num">{idr(selected?.costPrice ?? 0)}</strong>
        </div>
        <div>
          <span>Harga jual master</span>
          <strong className="num">{idr(selected?.sellingPrice ?? 0)}</strong>
        </div>
      </div>

      <form
        className="form-stack"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
        noValidate
      >
        <fieldset className="form-section">
          <legend>Produk &amp; dokumen</legend>
          <div className="form-grid">
            <Field
              label="Produk"
              htmlFor="movement-product"
              error={errors.productId}
              className="field-span"
            >
              <select
                id="movement-product"
                value={form.productId}
                onChange={(event) => selectProduct(event.target.value)}
                aria-invalid={Boolean(errors.productId)}
              >
                <option value="">Pilih produk</option>
                {activeProducts.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.sku} · {product.name} ({num(product.stock)}{" "}
                    {product.unit})
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={isIn ? "Jumlah masuk" : "Jumlah keluar"}
              htmlFor="movement-qty"
              error={errors.qty}
              hint={
                isIn
                  ? `Menambah stok ${unit}.`
                  : `Maksimal ${num(stockBefore)} ${unit} tersedia.`
              }
            >
              <div className="input-suffix">
                <input
                  id="movement-qty"
                  type="number"
                  min={1}
                  step={1}
                  value={form.qty}
                  onChange={(event) => set("qty", event.target.value)}
                  aria-invalid={Boolean(errors.qty) || overStock}
                />
                <span>{unit}</span>
              </div>
            </Field>
            <Field
              label={isIn ? "Nomor PO / referensi" : "Nomor invoice"}
              htmlFor="movement-ref"
              error={errors.refNumber}
            >
              <input
                id="movement-ref"
                className="mono-input"
                value={form.refNumber}
                onChange={(event) => set("refNumber", event.target.value)}
                placeholder={isIn ? "PO-2026-1190" : "INV-2026-0419"}
                aria-invalid={Boolean(errors.refNumber)}
              />
            </Field>
            <Field
              label="Tanggal transaksi"
              htmlFor="movement-date"
              error={errors.date}
            >
              <input
                id="movement-date"
                type="date"
                value={form.date}
                onChange={(event) => set("date", event.target.value)}
                aria-invalid={Boolean(errors.date)}
              />
            </Field>
          </div>
        </fieldset>

        <fieldset className="form-section">
          <legend>Nilai transaksi</legend>
          <div className="form-grid">
            <Field
              label={isIn ? "Harga modal per unit" : "Harga invoice per unit"}
              htmlFor="movement-price"
              error={errors.price}
              hint={
                isIn
                  ? "Harga beli aktual dari supplier."
                  : "Nilai kontrak invoice, dapat berbeda dari harga jual master."
              }
              className="field-span"
            >
              <div className="input-prefix">
                <span>Rp</span>
                <input
                  id="movement-price"
                  type="number"
                  min={0}
                  step={100}
                  value={form.price}
                  onChange={(event) => set("price", event.target.value)}
                  aria-invalid={Boolean(errors.price)}
                />
              </div>
            </Field>
          </div>

          {isIn ? (
            <label className="movement-check">
              <input
                type="checkbox"
                checked={form.updateMasterCost}
                onChange={(event) =>
                  set("updateMasterCost", event.target.checked)
                }
              />
              <span>
                <strong>Perbarui harga modal master</strong>
                <span>
                  Modal master {idr(selected?.costPrice ?? 0)} →{" "}
                  {idr(
                    form.updateMasterCost
                      ? price
                      : selected?.costPrice ?? 0,
                  )}
                </span>
              </span>
            </label>
          ) : (
            <div className="snapshot-note">
              <Icon name="lock" size={14} />
              <span>
                <strong>Snapshot HPP</strong> Harga modal{" "}
                {idr(selected?.costPrice ?? 0)} disalin ke transaksi saat
                disimpan. Perubahan master berikutnya tidak mengubah HPP ini.
              </span>
            </div>
          )}
        </fieldset>

        {selected ? (
          <div className={`movement-preview ${overStock ? "is-blocked" : ""}`}>
            <div className="movement-preview-head">
              <span>Pratinjau</span>
              <MovementPill type={isIn ? "IN" : "OUT"} />
            </div>
            <div className="movement-preview-flow">
              <span className="num">
                {num(stockBefore)} {unit}
              </span>
              <Icon name="chevronRight" size={13} />
              <strong className={`num ${overStock ? "is-negative" : ""}`}>
                {num(stockAfter)} {unit}
              </strong>
            </div>
            <div className="movement-preview-grid">
              <div>
                <span>{isIn ? "Total modal masuk" : "HPP snapshot"}</span>
                <strong className="num">{idr(totalCost)}</strong>
              </div>
              {isIn ? (
                <div>
                  <span>Modal master setelah simpan</span>
                  <strong className="num">
                    {idr(
                      form.updateMasterCost
                        ? price
                        : selected.costPrice,
                    )}
                  </strong>
                </div>
              ) : (
                <>
                  <div>
                    <span>Total invoice</span>
                    <strong className="num">{idr(totalInvoice)}</strong>
                  </div>
                  <div>
                    <span>Profit realisasi</span>
                    <strong
                      className={`num ${profit < 0 ? "is-negative" : ""}`}
                    >
                      {idr(profit)}
                    </strong>
                  </div>
                  <div>
                    <span>Margin</span>
                    <strong className="num">{pct(marginPct)}</strong>
                  </div>
                </>
              )}
              {isIn ? (
                <div>
                  <span>Stok akhir</span>
                  <strong className="num">
                    {num(stockAfter)} {unit}
                  </strong>
                </div>
              ) : null}
            </div>
            <div className="movement-preview-gauge">
              <StockGauge
                stock={Math.max(0, stockAfter)}
                minStock={selected.minStock}
                unit={unit}
                compact
              />
            </div>
            <p>
              {overStock
                ? "Jumlah keluar melebihi stok tersedia. Kurangi jumlah sebelum menyimpan."
                : isIn
                  ? "Stok master bertambah saat transaksi disimpan. Snapshot modal masuk tetap tersimpan di riwayat."
                  : "HPP, invoice, dan profit disimpan permanen. Perubahan harga modal master tidak mengubah transaksi ini."}
            </p>
          </div>
        ) : null}

        <fieldset className="form-section">
          <legend>Catatan</legend>
          <div className="form-grid">
            <Field
              label={isIn ? "Supplier / catatan" : "Pelanggan / catatan"}
              htmlFor="movement-notes"
              className="field-span"
            >
              <textarea
                id="movement-notes"
                value={form.notes}
                onChange={(event) => set("notes", event.target.value)}
                placeholder={
                  isIn
                    ? "Contoh: PT Sinar Kertas Nusantara"
                    : "Contoh: Toko Merdeka"
                }
              />
            </Field>
          </div>
        </fieldset>

        {formMessage ? (
          <div className="form-message" role="alert">
            <Icon name="alert" size={15} />
            {formMessage}
          </div>
        ) : null}
      </form>
    </Sheet>
  );
}
