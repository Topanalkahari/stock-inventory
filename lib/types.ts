export type Role = "ADMIN" | "WAREHOUSE" | "SALES";

export type Unit =
  | "pcs"
  | "rim"
  | "box"
  | "pack"
  | "set"
  | "roll"
  | "jerigen"
  | "lembar";

export type StockStatus = "aman" | "menipis" | "habis" | "arsip";

export type TransactionType = "IN" | "OUT";

export interface Category {
  id: number;
  name: string;
  description: string;
  createdAt: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  categoryId: number;
  unit: Unit;
  stock: number;
  minStock: number;
  costPrice: number;
  sellingPrice: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  lastActive: string;
  tint: "teal" | "ochre" | "rose";
}

export interface Activity {
  id: string;
  actorId: string;
  kind: "product" | "price" | "category" | "user" | "stock";
  message: string;
  detail: string;
  at: string;
}

export interface StockTransaction {
  id: string;
  type: TransactionType;
  refNumber: string;
  productId: string;
  qty: number;
  unitCostSnapshot: number;
  totalCostAmount: number;
  unitInvoicePrice: number | null;
  totalInvoiceAmount: number | null;
  realizedProfit: number | null;
  notes: string;
  actorId: string;
  transactionDate: string;
  createdAt: string;
}

export interface StockInInput {
  productId: string;
  qty: number;
  unitCost: number;
  refNumber: string;
  notes: string;
  transactionDate: string;
  updateMasterCost: boolean;
}

export interface StockOutInput {
  productId: string;
  qty: number;
  unitInvoicePrice: number;
  refNumber: string;
  notes: string;
  transactionDate: string;
}

export interface StorageShape {
  version: number;
  products: Product[];
  categories: Category[];
  users: User[];
  activities: Activity[];
  transactions: StockTransaction[];
}

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Admin / Owner",
  WAREHOUSE: "Staff Gudang",
  SALES: "Staff Sales",
};

export const ROLE_SHORT: Record<Role, string> = {
  ADMIN: "Admin",
  WAREHOUSE: "Gudang",
  SALES: "Sales",
};

export const UNIT_LABEL: Record<Unit, string> = {
  pcs: "pcs",
  rim: "rim",
  box: "box",
  pack: "pack",
  set: "set",
  roll: "roll",
  jerigen: "jerigen",
  lembar: "lembar",
};

export const TRANSACTION_LABEL: Record<TransactionType, string> = {
  IN: "Stok masuk",
  OUT: "Stok keluar",
};

export const DEMO_PASSWORD = "stokku2026";

export const DEMO_ACCOUNTS: Record<Role, string> = {
  ADMIN: "rina@stokku.id",
  WAREHOUSE: "budi@stokku.id",
  SALES: "sari@stokku.id",
};
