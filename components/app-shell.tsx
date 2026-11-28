"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "./auth-provider";
import { useStore } from "./store-provider";
import { Avatar } from "./ui";
import { BrandMark, Icon, type IconName } from "./icon";
import { inventorySummary, getStockStatus } from "@/lib/inventory";
import { ROLE_SHORT } from "@/lib/types";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  adminOnly?: boolean;
}

const navItems: NavItem[] = [
  { href: "/ringkasan", label: "Ringkasan", icon: "ringkasan" },
  { href: "/produk", label: "Produk", icon: "produk" },
  { href: "/mutasi", label: "Mutasi stok", icon: "mutasi" },
  { href: "/laporan", label: "Laporan", icon: "laporan" },
  { href: "/kategori", label: "Kategori", icon: "kategori" },
  { href: "/pengguna", label: "Tim & akses", icon: "tim", adminOnly: true },
];

function GlobalSearch() {
  const { products, categories } = useStore();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    const onPointerDown = (event: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, []);

  const categoryNames = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories],
  );

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return [];
    return products
      .filter((product) => product.active)
      .filter(
        (product) =>
          product.name.toLowerCase().includes(normalized) ||
          product.sku.toLowerCase().includes(normalized),
      )
      .slice(0, 5);
  }, [products, query]);

  const submit = () => {
    const normalized = query.trim();
    setOpen(false);
    router.push(
      normalized ? `/produk?q=${encodeURIComponent(normalized)}` : "/produk",
    );
  };

  return (
    <div className="global-search" ref={wrapperRef}>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Icon name="search" size={15} />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Cari produk atau SKU"
          aria-label="Cari produk atau SKU"
          autoComplete="off"
        />
        <kbd>Ctrl K</kbd>
      </form>
      {open && query.trim() ? (
        <div className="search-popover">
          <div className="search-popover-label">Produk</div>
          {results.length ? (
            results.map((product) => {
              const status = getStockStatus(product);
              return (
                <button
                  key={product.id}
                  type="button"
                  className="search-result"
                  onClick={() => {
                    setOpen(false);
                    router.push(
                      `/produk?open=${encodeURIComponent(product.sku)}`,
                    );
                  }}
                >
                  <span className={`status-dot status-dot-${status}`} aria-hidden="true" />
                  <span className="search-result-copy">
                    <strong>{product.name}</strong>
                    <span>
                      {product.sku} · {categoryNames.get(product.categoryId)}
                    </span>
                  </span>
                  <span className="num search-result-stock">
                    {product.stock} {product.unit}
                  </span>
                </button>
              );
            })
          ) : (
            <p className="search-no-result">
              Tidak ada produk yang cocok dengan “{query.trim()}”.
            </p>
          )}
          <button type="button" className="search-all" onClick={submit}>
            Lihat semua hasil
            <Icon name="chevronRight" size={14} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { products } = useStore();
  const router = useRouter();
  const summary = inventorySummary(products);

  if (!user) return null;

  return (
    <>
      <div className="brand">
        <span className="brand-mark">
          <BrandMark size={23} />
        </span>
        <span className="brand-name">StokKu Pro</span>
      </div>

      <div className="workspace">
        <span className="workspace-label">Ruang kerja</span>
        <strong>Gudang Cikini</strong>
        <span>Distribusi &amp; perlengkapan</span>
      </div>

      <nav className="sidebar-nav" aria-label="Navigasi utama">
        <div className="nav-group">
          <span className="nav-group-label">Operasional</span>
          {navItems
            .filter((item) => !item.adminOnly || user.role === "ADMIN")
            .map((item) => {
              const active =
                pathname === item.href ||
                (item.href === "/produk" && pathname.startsWith("/produk/")) ||
                (item.href === "/mutasi" && pathname.startsWith("/mutasi/")) ||
                (item.href === "/laporan" && pathname.startsWith("/laporan/"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`nav-item ${active ? "is-active" : ""}`}
                  aria-current={active ? "page" : undefined}
                  onClick={onNavigate}
                >
                  <Icon name={item.icon} size={16} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
        </div>
      </nav>

      <div className="sidebar-spacer" />

      {summary.attentionCount > 0 ? (
        <div className="sidebar-attention">
          <div className="sidebar-attention-top">
            <span className="signal-dot" aria-hidden="true" />
            <span>Perlu restock</span>
          </div>
          <strong>
            {summary.attentionCount} produk
            <span>
              {summary.outCount} habis · {summary.lowCount} menipis
            </span>
          </strong>
          <Link
            href="/produk?status=perhatian"
            className="text-link"
            onClick={onNavigate}
          >
            Tinjau antrean
            <Icon name="chevronRight" size={14} />
          </Link>
        </div>
      ) : null}

      <div className="sidebar-footer">
        <div className="sidebar-user">
          <Avatar user={user} size={32} />
          <div className="sidebar-user-copy">
            <strong>{user.name}</strong>
            <span>{ROLE_SHORT[user.role]}</span>
          </div>
          <button
            type="button"
            className="icon-button icon-button-sm"
            aria-label="Keluar dari akun"
            title="Keluar"
            onClick={async () => {
              await logout();
              router.replace("/masuk");
            }}
          >
            <Icon name="logout" size={16} />
          </button>
        </div>
        <span className="fase-label">FastAPI · PostgreSQL · JWT</span>
      </div>
    </>
  );
}

const skeletonTitles: Record<string, string> = {
  "/masuk": "Masuk ke StokKu Pro",
  "/ringkasan": "Ringkasan",
  "/produk": "Produk",
  "/mutasi": "Mutasi stok",
  "/laporan": "Laporan HPP & invoice",
  "/kategori": "Kategori",
  "/pengguna": "Tim & akses",
};

function usePageTitle() {
  const pathname = usePathname();
  const match = Object.keys(skeletonTitles).find((route) =>
    pathname.startsWith(route),
  );
  return match ? skeletonTitles[match] : "StokKu Pro";
}

function AppLoading() {
  // The very first paint (before sign-in resolves) still uses the real frame and
  // names the screen, so a cold load never shows an untitled, collapsed frame.
  const title = usePageTitle();
  return (
    <div className="app-frame app-frame-loading" aria-busy="true">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">
            <BrandMark size={23} />
          </span>
          <span className="brand-name">StokKu Pro</span>
        </div>
        <div className="loading-nav">
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
      </aside>
      <header className="topbar">
        <span />
      </header>
      <main className="sheet">
        <div className="page">
          <header className="page-header">
            <div className="page-header-copy">
              <h1>{title}</h1>
              <p>Memuat ruang kerja…</p>
            </div>
          </header>
          <div className="sheet-skeleton" aria-hidden="true">
            <div className="sheet-skeleton-kpis">
              <span />
              <span />
              <span />
              <span />
            </div>
            <span className="sheet-skeleton-block" />
          </div>
        </div>
      </main>
    </div>
  );
}

function SheetSkeleton() {
  // Keeps the frame and a real h1 while the first API load lands, so the screen
  // never prints zeroes it has not verified yet (§11 loading state).
  const title = usePageTitle();

  return (
    <div className="page" aria-busy="true">
      <header className="page-header">
        <div className="page-header-copy">
          <h1>{title}</h1>
          <p>Memuat data dari server…</p>
        </div>
      </header>
      <div className="sheet-skeleton" aria-hidden="true">
        <div className="sheet-skeleton-kpis">
          <span />
          <span />
          <span />
          <span />
        </div>
        <span className="sheet-skeleton-block" />
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { ready, user } = useAuth();
  const { loading, initialized, error, refresh } = useStore();
  const router = useRouter();
  const [mobileNav, setMobileNav] = useState(false);

  useEffect(() => {
    if (ready && !user) router.replace("/masuk");
  }, [ready, user, router]);

  useEffect(() => {
    setMobileNav(false);
  }, []);

  if (!ready || !user) return <AppLoading />;

  const showSkeleton = !initialized && !error;

  return (
    <div className="app-frame">
      <aside className={`sidebar ${mobileNav ? "is-open" : ""}`}>
        <SidebarContent onNavigate={() => setMobileNav(false)} />
      </aside>

      {mobileNav ? (
        <button
          type="button"
          className="nav-scrim"
          aria-label="Tutup navigasi"
          onClick={() => setMobileNav(false)}
        />
      ) : null}

      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="icon-button mobile-menu"
            onClick={() => setMobileNav(true)}
            aria-label="Buka navigasi"
            aria-expanded={mobileNav}
          >
            <Icon name="menu" size={18} />
          </button>
          <span className="mobile-brand">
            <BrandMark size={19} />
            <span>StokKu Pro</span>
          </span>
        </div>

        <GlobalSearch />

        <div className="topbar-right">
          <span className="today-label">
            {new Intl.DateTimeFormat("id-ID", {
              day: "numeric",
              month: "short",
              year: "numeric",
            }).format(new Date())}
          </span>
          <Avatar user={user} size={28} />
        </div>
      </header>

      <main className="sheet">
        {error ? (
          <div className="sync-banner" role="alert">
            <span className="sync-signal" aria-hidden="true" />
            <span>
              <strong>Data belum tersinkron.</strong> {error}
            </span>
            <button
              type="button"
              className="sync-retry"
              onClick={() => void refresh()}
              disabled={loading}
            >
              {loading ? "Memuat…" : "Coba lagi"}
            </button>
          </div>
        ) : null}
        {showSkeleton ? <SheetSkeleton /> : children}
      </main>
    </div>
  );
}
