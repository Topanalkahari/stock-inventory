"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ApiError,
  api,
  onSessionChange,
  readSession,
  type ProductPayload,
} from "@/lib/api-client";
import type {
  Activity,
  Category,
  Product,
  Role,
  StockInInput,
  StockOutInput,
  StockTransaction,
  User,
} from "@/lib/types";

export type Result = { ok: true } | { ok: false; message: string };

interface StoreContextValue {
  ready: boolean;
  loading: boolean;
  /** True once a signed-in load has completed, so screens never flash empty. */
  initialized: boolean;
  error: string;
  products: Product[];
  categories: Category[];
  users: User[];
  activities: Activity[];
  transactions: StockTransaction[];
  refresh: () => Promise<void>;
  createProduct: (input: ProductPayload & { stock: number }) => Promise<Result>;
  updateProduct: (id: string, input: ProductPayload) => Promise<Result>;
  archiveProduct: (id: string) => Promise<Result>;
  restoreProduct: (id: string) => Promise<Result>;
  createCategory: (name: string, description: string) => Promise<Result>;
  updateCategory: (
    id: number,
    name: string,
    description: string,
  ) => Promise<Result>;
  createUser: (input: {
    name: string;
    email: string;
    role: Role;
  }) => Promise<Result>;
  updateUserRole: (id: string, role: Role) => Promise<Result>;
  toggleUserActive: (id: string, active: boolean) => Promise<Result>;
  createStockIn: (input: StockInInput) => Promise<Result>;
  createStockOut: (input: StockOutInput) => Promise<Result>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const toMessage = (error: unknown) =>
  error instanceof ApiError
    ? error.message
    : "Terjadi kesalahan tak terduga. Coba lagi.";

export function StoreProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [transactions, setTransactions] = useState<StockTransaction[]>([]);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [error, setError] = useState("");
  // Data only loads once per session; a second concurrent pass would double
  // every request and slow the first paint for no benefit.
  const loadedFor = useRef<string | null>(null);
  const loadRef = useRef<((token: string) => Promise<void>) | null>(null);

  useEffect(
    () =>
      onSessionChange((session) => {
        const token = session?.accessToken ?? null;
        if (!token) {
          loadedFor.current = null;
          setProducts([]);
          setCategories([]);
          setUsers([]);
          setTransactions([]);
          setActivities([]);
          setInitialized(false);
        } else if (loadedFor.current !== token) {
          void loadRef.current?.(token);
        }
      }),
    [],
  );

  const load = useCallback(async (token?: string) => {
    const active = token ?? readSession()?.accessToken ?? null;
    if (!active) {
      setReady(true);
      return;
    }
    if (loadedFor.current === active) {
      setReady(true);
      return;
    }
    loadedFor.current = active;

    setLoading(true);
    setError("");
    try {
      const [nextProducts, nextCategories, nextUsers, nextTransactions, nextActivities] =
        await Promise.all([
          api.products(),
          api.categories(),
          api.users(),
          api.transactions(),
          api.activities(),
        ]);
      setProducts(nextProducts);
      setCategories(nextCategories);
      setUsers(nextUsers);
      setTransactions(nextTransactions);
      setActivities(nextActivities);
      setInitialized(true);
    } catch (cause) {
      // Allow a retry to re-run the same session.
      loadedFor.current = null;
      setError(toMessage(cause));
    } finally {
      setLoading(false);
      setReady(true);
    }
  }, []);

  loadRef.current = load;

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = useCallback(async () => {
    loadedFor.current = null;
    await load();
  }, [load]);

  const guard = useCallback(
    async (action: () => Promise<void>): Promise<Result> => {
      try {
        await action();
        // A write changed server state, so the session-scoped dedupe must be
        // cleared or the screens would keep showing the pre-write data.
        loadedFor.current = null;
        await load();
        return { ok: true };
      } catch (cause) {
        return { ok: false, message: toMessage(cause) };
      }
    },
    [load],
  );

  const createProduct = useCallback(
    (input: ProductPayload & { stock: number }) =>
      guard(async () => {
        await api.createProduct(input);
      }),
    [guard],
  );

  const updateProduct = useCallback(
    (id: string, input: ProductPayload) =>
      guard(async () => {
        await api.updateProduct(id, input);
      }),
    [guard],
  );

  const archiveProduct = useCallback(
    (id: string) =>
      guard(async () => {
        await api.archiveProduct(id);
      }),
    [guard],
  );

  const restoreProduct = useCallback(
    (id: string) =>
      guard(async () => {
        await api.restoreProduct(id);
      }),
    [guard],
  );

  const createCategory = useCallback(
    (name: string, description: string) =>
      guard(async () => {
        await api.createCategory(name, description);
      }),
    [guard],
  );

  const updateCategory = useCallback(
    (id: number, name: string, description: string) =>
      guard(async () => {
        await api.updateCategory(id, name, description);
      }),
    [guard],
  );

  const createUser = useCallback(
    (input: { name: string; email: string; role: Role }) =>
      guard(async () => {
        await api.createUser(input);
      }),
    [guard],
  );

  const updateUserRole = useCallback(
    (id: string, role: Role) =>
      guard(async () => {
        await api.updateUser(id, { role });
      }),
    [guard],
  );

  const toggleUserActive = useCallback(
    (id: string, active: boolean) =>
      guard(async () => {
        await api.updateUser(id, { active });
      }),
    [guard],
  );

  const createStockIn = useCallback(
    (input: StockInInput) =>
      guard(async () => {
        await api.stockIn(input);
      }),
    [guard],
  );

  const createStockOut = useCallback(
    (input: StockOutInput) =>
      guard(async () => {
        await api.stockOut(input);
      }),
    [guard],
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      ready,
      loading,
      initialized,
      error,
      products,
      categories,
      users,
      activities,
      transactions,
      refresh,
      createProduct,
      updateProduct,
      archiveProduct,
      restoreProduct,
      createCategory,
      updateCategory,
      createUser,
      updateUserRole,
      toggleUserActive,
      createStockIn,
      createStockOut,
    }),
    [
      ready,
      loading,
      initialized,
      error,
      products,
      categories,
      users,
      activities,
      transactions,
      refresh,
      createProduct,
      updateProduct,
      archiveProduct,
      restoreProduct,
      createCategory,
      updateCategory,
      createUser,
      updateUserRole,
      toggleUserActive,
      createStockIn,
      createStockOut,
    ],
  );

  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useStore harus dipakai di dalam StoreProvider");
  return context;
}
