"use client";

import { useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useStore } from "@/components/store-provider";
import { useToast } from "@/components/toast-provider";
import {
  Button,
  Field,
  PageHeader,
  Sheet,
} from "@/components/ui";
import { Icon } from "@/components/icon";
import { canEditProducts, categoryStats } from "@/lib/inventory";
import { idr, num, pct } from "@/lib/format";
import type { Category } from "@/lib/types";

export default function KategoriPage() {
  const { products, categories, createCategory, updateCategory } = useStore();
  const { user } = useAuth();
  const { notify } = useToast();
  const canEdit = canEditProducts(user?.role);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");
  const [saving, setSaving] = useState(false);

  const stats = useMemo(
    () => categoryStats(products, categories),
    [products, categories],
  );
  const totalValue = stats.reduce((sum, item) => sum + item.value, 0);
  const activeSku = stats.reduce((sum, item) => sum + item.skuCount, 0);
  const maxValue = Math.max(1, ...stats.map((item) => item.value));

  const openCreate = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setError("");
    setNameError("");
    setOpen(true);
  };

  const openEdit = (category: Category) => {
    setEditing(category);
    setName(category.name);
    setDescription(category.description);
    setError("");
    setNameError("");
    setOpen(true);
  };

  const save = async () => {
    if (!name.trim()) {
      setNameError("Nama kategori wajib diisi.");
      return;
    }
    setSaving(true);
    const result = editing
      ? await updateCategory(editing.id, name, description)
      : await createCategory(name, description);
    setSaving(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    notify(
      editing
        ? "Kategori sudah diperbarui."
        : "Kategori baru siap dipakai di master produk.",
    );
    setOpen(false);
  };

  return (
    <div className="page">
      <PageHeader
        title="Kategori"
        description={
          <>
            {categories.length} kategori menaungi {activeSku} SKU aktif. Nama
            kategori dipakai untuk membaca valuasi persediaan.
          </>
        }
        actions={
          canEdit ? (
            <Button variant="primary" icon="plus" onClick={openCreate}>
              Tambah kategori
            </Button>
          ) : (
            <span className="role-note">Akses hanya lihat</span>
          )
        }
      />

      <section className="kpi-row kpi-row-3" aria-label="Ringkasan kategori">
        <div className="kpi-cell">
          <span className="kpi-label">Kategori</span>
          <strong className="kpi-value num">{categories.length}</strong>
          <span className="kpi-note">struktur master produk</span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">SKU aktif</span>
          <strong className="kpi-value num">{activeSku}</strong>
          <span className="kpi-note">tersebar di semua kategori</span>
        </div>
        <div className="kpi-cell">
          <span className="kpi-label">Nilai modal</span>
          <strong className="kpi-value num">{idr(totalValue)}</strong>
          <span className="kpi-note">stok aktif × harga modal</span>
        </div>
      </section>

      <section className="panel category-table-panel">
        <div className="panel-head">
          <div>
            <h2>Struktur kategori</h2>
            <p>Porsi nilai modal membantu membaca konsentrasi stok.</p>
          </div>
        </div>

        <div className="category-table-wrap">
          <table className="category-table">
            <thead>
              <tr>
                <th>Kategori</th>
                <th className="num">SKU aktif</th>
                <th className="num">Unit stok</th>
                <th className="num">Nilai modal</th>
                <th>Porsi nilai</th>
                <th aria-label="Aksi" />
              </tr>
            </thead>
            <tbody>
              {stats.map((category) => (
                <tr key={category.id}>
                  <td>
                    <div className="category-identity">
                      <strong>{category.name}</strong>
                      <span>{category.description}</span>
                      <span className="category-mobile-meta">
                        {category.skuCount} SKU · {num(category.units)} unit ·{" "}
                        {idr(category.value)} ·{" "}
                        {pct(totalValue ? (category.value / totalValue) * 100 : 0)}
                      </span>
                      <span className="category-mobile-bar" aria-hidden="true">
                        <span
                          style={{
                            width: `${(category.value / maxValue) * 100}%`,
                          }}
                        />
                      </span>
                    </div>
                  </td>
                  <td className="num">{category.skuCount}</td>
                  <td className="num">{num(category.units)}</td>
                  <td className="num">{idr(category.value)}</td>
                  <td>
                    <div className="share-cell">
                      <span className="share-track" aria-hidden="true">
                        <span
                          style={{
                            width: `${(category.value / maxValue) * 100}%`,
                          }}
                        />
                      </span>
                      <span className="num share-pct">
                        {pct(totalValue ? (category.value / totalValue) * 100 : 0)}
                      </span>
                    </div>
                  </td>
                  <td className="cell-action">
                    {canEdit ? (
                      <button
                        type="button"
                        className="row-action"
                        onClick={() => openEdit(category)}
                      >
                        Ubah
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="panel-foot-note">
          <Icon name="info" size={14} />
          <span>
            Satu produk hanya memiliki satu kategori. Perubahan nama langsung
            berlaku di seluruh daftar produk.
          </span>
        </div>
      </section>

      <Sheet
        open={open}
        title={editing ? "Ubah kategori" : "Tambah kategori"}
        description={
          editing
            ? "Perbarui nama atau deskripsi kategori."
            : "Buat wadah baru untuk master produk."
        }
        onClose={() => setOpen(false)}
        width="dialog"
        footer={
          <div className="sheet-actions sheet-actions-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" onClick={save} disabled={saving}>
              {saving
                ? "Menyimpan…"
                : editing
                  ? "Simpan perubahan"
                  : "Simpan kategori"}
            </Button>
          </div>
        }
      >
        <div className="form-stack">
          <Field
            label="Nama kategori"
            htmlFor="category-name"
            error={nameError}
          >
            <input
              id="category-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setNameError("");
                setError("");
              }}
              placeholder="Contoh: Perlengkapan kebersihan"
              aria-invalid={Boolean(nameError)}
            />
          </Field>
          <Field
            label="Deskripsi"
            htmlFor="category-description"
            hint="Satu kalimat tentang isi kategori ini."
          >
            <textarea
              id="category-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              placeholder="Barang yang masuk ke kategori ini."
            />
          </Field>
          {error ? (
            <div className="form-message" role="alert">
              <Icon name="alert" size={15} />
              {error}
            </div>
          ) : null}
        </div>
      </Sheet>
    </div>
  );
}
