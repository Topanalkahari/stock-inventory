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
import {
  ApiError,
  api,
  onSessionChange,
  readSession,
  refreshSession,
} from "@/lib/api-client";
import { DEMO_ACCOUNTS, type Role, type User } from "@/lib/types";

interface AuthContextValue {
  ready: boolean;
  user: User | null;
  login: (
    email: string,
    password: string,
  ) => Promise<{ ok: true } | { ok: false; message: string }>;
  logout: () => Promise<void>;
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
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const sync = (next: User | null) => {
      if (!cancelled) setUser(next);
    };

    const unsubscribe = onSessionChange((session) => {
      sync(session?.user ?? null);
    });

    const bootstrap = async () => {
      const params = new URLSearchParams(window.location.search);
      const role = demoRole(params.get("demo"));
      const stored = readSession();

      // A demo link wins over a stored session so reviewers can switch roles.
      // Reuse an existing session for the same role instead of paying for
      // another login round-trip on every page load.
      if (role) {
        if (stored && stored.user.role === role) {
          sync(stored.user);
          setReady(true);
          return;
        }
        try {
          const session = await api.login(DEMO_ACCOUNTS[role], demoPassword());
          sync(session.user);
          setReady(true);
          return;
        } catch {
          // Jatuh ke sesi tersimpan bila API tidak menjangkau akun demo.
        }
      }

      if (!stored) {
        setReady(true);
        return;
      }

      // Render immediately from the stored session, then revalidate in the
      // background. Waiting for the network before first paint would leave the
      // shell on its loading frame for a whole round-trip.
      sync(stored.user);
      setReady(true);

      const fresh = await refreshSession();
      if (fresh) sync(fresh.user);
      else if (!readSession()) sync(null);
    };

    void bootstrap();

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    try {
      const session = await api.login(email.trim().toLowerCase(), password);
      setUser(session.user);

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
    } catch (cause) {
      return {
        ok: false as const,
        message:
          cause instanceof ApiError
            ? cause.status === 0
              ? cause.message
              : "Email atau kata sandi belum sesuai."
            : "Tidak dapat masuk. Coba lagi.",
      };
    }
  }, []);

  const logout = useCallback(async () => {
    await api.logout();
    setUser(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("demo");
    window.history.replaceState(null, "", `${url.pathname}`);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ ready, user, login, logout }),
    [ready, user, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Demo accounts share one password; it is printed on the login screen. */
const demoPassword = () => "stokku2026";

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth harus dipakai di dalam AuthProvider");
  return context;
}
