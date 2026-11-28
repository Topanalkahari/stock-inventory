"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { DEMO_PASSWORD, type Role, type User } from "@/lib/types";
import { useStore } from "./store-provider";

const AUTH_KEY = "stokku-pro:session:v1";

interface AuthContextValue {
  ready: boolean;
  user: User | null;
  login: (email: string, password: string) => { ok: true } | { ok: false; message: string };
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const demoRole = (value: string | null): Role | null => {
  if (!value) return null;
  const normalized = value.toLowerCase();
  if (normalized === "admin") return "ADMIN";
  if (normalized === "gudang" || normalized === "warehouse") return "WAREHOUSE";
  if (normalized === "sales") return "SALES";
  return null;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const { users, ready: storeReady } = useStore();
  const [userId, setUserId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!storeReady) return;
    try {
      // A demo link wins over a stored session so reviewers can switch roles
      // without clearing storage first.
      const params = new URLSearchParams(window.location.search);
      const role = demoRole(params.get("demo"));
      if (role) {
        const demoUser = users.find(
          (user) => user.role === role && user.active,
        );
        if (demoUser) {
          setUserId(demoUser.id);
          window.localStorage.setItem(AUTH_KEY, demoUser.id);
          setReady(true);
          return;
        }
      }

      const stored = window.localStorage.getItem(AUTH_KEY);
      if (stored && users.some((user) => user.id === stored && user.active)) {
        setUserId(stored);
        setReady(true);
        return;
      }
    } catch {
      // Tanpa penyimpanan lokal, pengguna tetap bisa masuk untuk sesi ini.
    }
    setReady(true);
  }, [storeReady, users]);

  const login = useCallback(
    (email: string, password: string) => {
      const normalized = email.trim().toLowerCase();
      const found = users.find(
        (user) => user.email.toLowerCase() === normalized,
      );
      if (!found || !found.active) {
        return {
          ok: false as const,
          message: "Email tidak terdaftar atau aksesnya sudah dinonaktifkan.",
        };
      }
      if (password !== DEMO_PASSWORD) {
        return {
          ok: false as const,
          message: "Kata sandi belum sesuai. Gunakan kata sandi demo yang tertera.",
        };
      }
      setUserId(found.id);
      try {
        window.localStorage.setItem(AUTH_KEY, found.id);
      } catch {
        // Sesi di memori tetap berjalan.
      }
      const params = new URLSearchParams(window.location.search);
      if (params.has("demo")) {
        params.delete("demo");
        const query = params.toString();
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${query ? `?${query}` : ""}`,
        );
      }
      return { ok: true as const };
    },
    [users],
  );

  const logout = useCallback(() => {
    setUserId(null);
    try {
      window.localStorage.removeItem(AUTH_KEY);
    } catch {
      // Abaikan.
    }
    const url = new URL(window.location.href);
    url.searchParams.delete("demo");
    window.history.replaceState(null, "", `${url.pathname}`);
  }, []);

  const user = useMemo(
    () => users.find((item) => item.id === userId && item.active) ?? null,
    [users, userId],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ ready, user, login, logout }),
    [ready, user, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth harus dipakai di dalam AuthProvider");
  return context;
}
