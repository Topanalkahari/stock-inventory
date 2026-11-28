"use client";

import type {
  Activity,
  Category,
  Product,
  Role,
  StockInInput,
  StockOutInput,
  StockTransaction,
  User,
} from "./types";

// Same-origin by default: next.config.ts rewrites /api/v1/* to the FastAPI
// server, which avoids a CORS preflight on every authenticated request.
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "/api/v1";

const SESSION_KEY = "stokku-pro:session:v2";

export interface Session {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/* ---------- session storage ---------- */

export const readSession = (): Session | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Session>;
    if (!parsed.accessToken || !parsed.refreshToken || !parsed.user) return null;
    return parsed as Session;
  } catch {
    return null;
  }
};

export const writeSession = (session: Session) => {
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Sesi tetap berjalan di memori bila penyimpanan tidak tersedia.
  }
};

export const clearSession = () => {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Abaikan.
  }
};

/* ---------- transport ---------- */

const messageFrom = (body: unknown, fallback: string) => {
  if (body && typeof body === "object") {
    const detail = (body as { detail?: unknown }).detail;
    if (typeof detail === "string" && detail.trim()) return detail;
    if (Array.isArray(detail) && detail.length) {
      const first = detail[0] as { msg?: string; loc?: string[] };
      if (first?.msg) {
        const field = first.loc?.filter((part) => part !== "body").join(".");
        return field ? `${field}: ${first.msg}` : first.msg;
      }
    }
  }
  return fallback;
};

const rawRequest = async (
  path: string,
  init: RequestInit = {},
  token?: string | null,
): Promise<Response> => {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);

  try {
    return await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(
      "Tidak dapat menghubungi server API. Pastikan backend berjalan.",
      0,
    );
  }
};

let refreshInFlight: Promise<Session | null> | null = null;

type SessionListener = (session: Session | null) => void;
const sessionListeners = new Set<SessionListener>();

export const onSessionChange = (listener: SessionListener) => {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
};

const persist = (session: Session | null) => {
  if (session) writeSession(session);
  else clearSession();
  sessionListeners.forEach((listener) => listener(session));
};

export const refreshSession = async (): Promise<Session | null> => {
  if (refreshInFlight) return refreshInFlight;

  const current = readSession();
  if (!current) return null;

  refreshInFlight = (async () => {
    try {
      const response = await rawRequest("/auth/refresh", {
        method: "POST",
        body: JSON.stringify({ refresh_token: current.refreshToken }),
      });
      if (!response.ok) {
        persist(null);
        return null;
      }
      const body = (await response.json()) as {
        access_token: string;
        refresh_token: string;
        user: User;
      };
      const next: Session = {
        accessToken: body.access_token,
        refreshToken: body.refresh_token,
        user: body.user,
      };
      persist(next);
      return next;
    } catch {
      persist(null);
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
};

const request = async <T>(
  path: string,
  init: RequestInit = {},
  options: { auth?: boolean; retry?: boolean } = {},
): Promise<T> => {
  const { auth = true, retry = true } = options;
  const session = auth ? readSession() : null;
  const response = await rawRequest(path, init, session?.accessToken);

  if (response.status === 401 && auth && retry) {
    const next = await refreshSession();
    if (next) {
      const retried = await rawRequest(path, init, next.accessToken);
      if (retried.ok) return parse<T>(retried, path);
      throw new ApiError(
        messageFrom(await safeJson(retried), "Permintaan ditolak."),
        retried.status,
      );
    }
  }

  if (!response.ok) {
    throw new ApiError(
      messageFrom(await safeJson(response), `Permintaan gagal (${response.status}).`),
      response.status,
    );
  }
  return parse<T>(response, path);
};

const safeJson = async (response: Response): Promise<unknown> => {
  try {
    return await response.json();
  } catch {
    return null;
  }
};

const parse = async <T>(response: Response, path: string): Promise<T> => {
  if (response.status === 204) return undefined as T;
  const body = await safeJson(response);
  if (body === null) {
    throw new ApiError(`Respons tidak terbaca dari ${path}.`, response.status);
  }
  return body as T;
};

/* ---------- payload types ---------- */

export interface ProductPayload {
  sku: string;
  name: string;
  categoryId: number;
  unit: string;
  minStock: number;
  costPrice: number;
  sellingPrice: number;
}

export interface TransactionListResponse {
  items: StockTransaction[];
  total: number;
  summary: {
    inCount: number;
    outCount: number;
    unitsIn: number;
    purchaseValue: number;
    unitsOut: number;
    cogs: number;
    revenue: number;
    profit: number;
    marginPct: number;
  };
}

/* Raw shapes straight from FastAPI, before normalising numbers. */

interface RawProduct {
  id: string;
  sku: string;
  name: string;
  categoryId: number | null;
  unit: string;
  stock: number;
  minStock: number;
  costPrice: string | number;
  sellingPrice: string | number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

interface RawTransaction {
  id: string;
  type: "IN" | "OUT";
  refNumber: string;
  productId: string;
  qty: number;
  unitCostSnapshot: string | number;
  totalCostAmount: string | number;
  unitInvoicePrice: string | number | null;
  totalInvoiceAmount: string | number | null;
  realizedProfit: string | number | null;
  notes: string;
  actorId: string | null;
  transactionDate: string;
  createdAt: string;
}

const num = (value: string | number | null): number | null => {
  if (value === null) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const normaliseProduct = (raw: RawProduct): Product => ({
  id: raw.id,
  sku: raw.sku,
  name: raw.name,
  // A product always has a category in practice: the API rejects creation
  // without one and refuses to delete a category that is still in use.
  categoryId: raw.categoryId ?? 0,
  unit: raw.unit as Product["unit"],
  stock: raw.stock,
  minStock: raw.minStock,
  costPrice: num(raw.costPrice) ?? 0,
  sellingPrice: num(raw.sellingPrice) ?? 0,
  active: raw.active,
  createdAt: raw.createdAt,
  updatedAt: raw.updatedAt,
});

const normaliseTransaction = (raw: RawTransaction): StockTransaction => ({
  id: raw.id,
  type: raw.type,
  refNumber: raw.refNumber,
  productId: raw.productId,
  qty: raw.qty,
  unitCostSnapshot: num(raw.unitCostSnapshot) ?? 0,
  totalCostAmount: num(raw.totalCostAmount) ?? 0,
  unitInvoicePrice: num(raw.unitInvoicePrice),
  totalInvoiceAmount: num(raw.totalInvoiceAmount),
  realizedProfit: num(raw.realizedProfit),
  notes: raw.notes,
  actorId: raw.actorId ?? "",
  transactionDate: raw.transactionDate,
  createdAt: raw.createdAt,
});

/* ---------- endpoints ---------- */

let loginInFlight: Promise<Session> | null = null;

export const api = {
  async login(email: string, password: string): Promise<Session> {
    // React Strict Mode runs effects twice in development; sharing the pending
    // request keeps it to one login (and one bcrypt verify) per page load.
    if (loginInFlight) return loginInFlight;

    loginInFlight = (async () => {
      const body = await request<{
        access_token: string;
        refresh_token: string;
        user: User;
      }>(
        "/auth/login",
        { method: "POST", body: JSON.stringify({ email, password }) },
        { auth: false },
      );
      const session: Session = {
        accessToken: body.access_token,
        refreshToken: body.refresh_token,
        user: body.user,
      };
      persist(session);
      return session;
    })();

    try {
      return await loginInFlight;
    } finally {
      loginInFlight = null;
    }
  },

  async logout(): Promise<void> {
    const current = readSession();
    if (current) {
      try {
        await rawRequest(
          "/auth/logout",
          {
            method: "POST",
            body: JSON.stringify({ refresh_token: current.refreshToken }),
          },
          current.accessToken,
        );
      } catch {
        // Token tetap dihapus di klien meskipun server tidak terjangkau.
      }
    }
    persist(null);
  },

  async me(): Promise<User> {
    return request<User>("/auth/me");
  },

  async products(): Promise<Product[]> {
    const rows = await request<RawProduct[]>("/products");
    return rows.map(normaliseProduct);
  },

  async createProduct(payload: ProductPayload & { stock: number }): Promise<Product> {
    const row = await request<RawProduct>("/products", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return normaliseProduct(row);
  },

  async updateProduct(id: string, payload: ProductPayload): Promise<Product> {
    const row = await request<RawProduct>(`/products/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return normaliseProduct(row);
  },

  async archiveProduct(id: string): Promise<Product> {
    const row = await request<RawProduct>(`/products/${id}`, {
      method: "DELETE",
    });
    return normaliseProduct(row);
  },

  async restoreProduct(id: string): Promise<Product> {
    const row = await request<RawProduct>(`/products/${id}/restore`, {
      method: "POST",
    });
    return normaliseProduct(row);
  },

  async categories(): Promise<Category[]> {
    const rows = await request<Category[]>("/categories");
    return rows.map((row) => ({ ...row, id: Number(row.id) }));
  },

  async createCategory(name: string, description: string): Promise<Category> {
    return request<Category>("/categories", {
      method: "POST",
      body: JSON.stringify({ name, description }),
    });
  },

  async updateCategory(
    id: number,
    name: string,
    description: string,
  ): Promise<Category> {
    return request<Category>(`/categories/${id}`, {
      method: "PUT",
      body: JSON.stringify({ name, description }),
    });
  },

  async users(): Promise<User[]> {
    return request<User[]>("/users");
  },

  async createUser(input: {
    name: string;
    email: string;
    role: Role;
  }): Promise<User> {
    return request<User>("/users", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async updateUser(
    id: string,
    patch: { role?: Role; active?: boolean },
  ): Promise<User> {
    return request<User>(`/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  },

  async activities(): Promise<Activity[]> {
    return request<Activity[]>("/activities?limit=40");
  },

  async transactions(limit = 500): Promise<StockTransaction[]> {
    const body = await request<{
      items: RawTransaction[];
      total: number;
    }>(`/transactions?limit=${limit}`);
    return body.items.map(normaliseTransaction);
  },

  async stockIn(input: StockInInput): Promise<StockTransaction> {
    const row = await request<RawTransaction>("/transactions/stock-in", {
      method: "POST",
      body: JSON.stringify({
        productId: input.productId,
        qty: input.qty,
        unitCost: input.unitCost,
        refNumber: input.refNumber,
        notes: input.notes,
        transactionDate: input.transactionDate,
        updateMasterCost: input.updateMasterCost,
      }),
    });
    return normaliseTransaction(row);
  },

  async stockOut(input: StockOutInput): Promise<StockTransaction> {
    const row = await request<RawTransaction>("/transactions/stock-out", {
      method: "POST",
      body: JSON.stringify({
        productId: input.productId,
        qty: input.qty,
        unitInvoicePrice: input.unitInvoicePrice,
        refNumber: input.refNumber,
        notes: input.notes,
        transactionDate: input.transactionDate,
      }),
    });
    return normaliseTransaction(row);
  },
};

export const apiBaseUrl = API_BASE;
