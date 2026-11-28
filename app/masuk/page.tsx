"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { useStore } from "@/components/store-provider";
import { BrandMark, Icon } from "@/components/icon";
import { Button, Field, PasswordField, StockGauge, StatusPill } from "@/components/ui";
import { lowStockProducts, getStockStatus } from "@/lib/inventory";
import {
  DEMO_ACCOUNTS,
  DEMO_PASSWORD,
  ROLE_LABEL,
  ROLE_SHORT,
  type Role,
} from "@/lib/types";

export default function LoginPage() {
  const { ready, user, login } = useAuth();
  const { products } = useStore();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const attention = useMemo(
    () => lowStockProducts(products).slice(0, 3),
    [products],
  );

  useEffect(() => {
    if (ready && user) router.replace("/ringkasan");
  }, [ready, user, router]);

  const submit = async (nextEmail = email, nextPassword = password) => {
    setError("");
    setSubmitting(true);
    const result = await login(nextEmail, nextPassword);
    if (!result.ok) {
      setError(result.message);
      setSubmitting(false);
      return;
    }
    router.replace("/ringkasan");
  };

  const demoLogin = (role: Role) => {
    const demoEmail = DEMO_ACCOUNTS[role];
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    void submit(demoEmail, DEMO_PASSWORD);
  };

  return (
    <main className="login-page">
      <div className="login-sheet">
        <section className="login-story" aria-label="Tentang StokKu Pro">
          <div className="login-brand">
            <span className="brand-mark">
              <BrandMark size={24} />
            </span>
            <span>StokKu Pro</span>
          </div>

          <div className="login-story-copy">
            <p className="login-statement">
              Stok rapi,
              <br />
              margin terjaga.
            </p>
            <p className="login-lede">
              Satu tempat untuk master produk, harga modal, mutasi stok, dan
              akses tim gudang. Setiap transaksi menyimpan snapshot HPP yang
              bisa dipertanggungjawabkan.
            </p>
          </div>

          <div className="login-preview">
            <div className="login-preview-head">
              <span>
                <span className="signal-dot" aria-hidden="true" />
                Perlu restock
              </span>
              <span>{attention.length ? "Hari ini" : "—"}</span>
            </div>
            <div className="login-preview-list">
              {attention.map((product) => {
                const status = getStockStatus(product);
                return (
                  <div className="login-preview-row" key={product.id}>
                    <div className="login-preview-name">
                      <strong>{product.name}</strong>
                      <span className="mono-id">{product.sku}</span>
                    </div>
                    <StockGauge
                      stock={product.stock}
                      minStock={product.minStock}
                      unit={product.unit}
                      compact
                      showLabels={false}
                    />
                    <StatusPill status={status} />
                  </div>
                );
              })}
            </div>
            <div className="login-preview-foot">
              <span>Gudang Cikini</span>
              <span>Data demo master &amp; mutasi</span>
            </div>
          </div>
        </section>

        <section className="login-panel" aria-labelledby="login-title">
          <div className="login-mobile-brand">
            <span className="brand-mark">
              <BrandMark size={22} />
            </span>
            <span>StokKu Pro</span>
          </div>
          <div className="login-form-wrap">
            <div className="login-form-head">
              <h1 id="login-title">Masuk ke StokKu Pro</h1>
              <p>
                Masuk ke ruang kerja Gudang Cikini untuk mengelola master produk,
                mutasi stok, dan hak akses tim.
              </p>
            </div>

            <form
              className="login-form"
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
              noValidate
            >
              <Field label="Email" htmlFor="login-email">
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="nama@stokku.id"
                  aria-invalid={Boolean(error)}
                />
              </Field>

              <Field label="Kata sandi" htmlFor="login-password">
                <PasswordField
                  id="login-password"
                  value={password}
                  onChange={setPassword}
                  error={error}
                  placeholder="Masukkan kata sandi"
                />
              </Field>

              {error ? (
                <div className="login-error" role="alert">
                  <Icon name="alert" size={15} />
                  <span>{error}</span>
                </div>
              ) : null}

              <Button
                variant="primary"
                type="submit"
                className="login-submit"
                disabled={submitting}
              >
                {submitting ? "Memeriksa akses…" : "Masuk"}
              </Button>
            </form>

            <div className="demo-access">
              <div className="demo-access-head">
                <span>Akses demo</span>
                <span>Kata sandi: {DEMO_PASSWORD}</span>
              </div>
              <div className="demo-role-grid">
                {(["ADMIN", "WAREHOUSE", "SALES"] as Role[]).map((role) => (
                  <button
                    key={role}
                    type="button"
                    className="demo-role"
                    onClick={() => demoLogin(role)}
                    aria-label={`Masuk sebagai ${ROLE_LABEL[role]}`}
                  >
                    <span>{ROLE_SHORT[role]}</span>
                    <span>{DEMO_ACCOUNTS[role]}</span>
                  </button>
                ))}
              </div>
              <p>
                Akun demo tersambung ke API FastAPI dengan autentikasi JWT.
                Setiap mutasi stok disimpan di PostgreSQL, bukan di peramban.
              </p>
            </div>
          </div>

          <footer className="login-footer">
            <span>StokKu Pro v1.0</span>
            <span>FastAPI · PostgreSQL · JWT</span>
          </footer>
        </section>
      </div>
    </main>
  );
}
