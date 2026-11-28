import type {
  Category,
  Product,
  Role,
  StockStatus,
  StockTransaction,
} from "./types";

export const getStockStatus = (product: Product): StockStatus => {
  if (!product.active) return "arsip";
  if (product.stock === 0) return "habis";
  if (product.stock <= product.minStock) return "menipis";
  return "aman";
};

export const STATUS_LABEL: Record<StockStatus, string> = {
  aman: "Aman",
  menipis: "Menipis",
  habis: "Habis",
  arsip: "Diarsipkan",
};

export const canEditProducts = (role: Role | undefined) =>
  role === "ADMIN" || role === "WAREHOUSE";

export const canArchiveProducts = (role: Role | undefined) => role === "ADMIN";

export const canManageUsers = (role: Role | undefined) => role === "ADMIN";

export const canStockIn = (role: Role | undefined) =>
  role === "ADMIN" || role === "WAREHOUSE";

export const canStockOut = (role: Role | undefined) =>
  role === "ADMIN" || role === "SALES";

export const canExportReports = (role: Role | undefined) =>
  role === "ADMIN" || role === "SALES";

export const categoryMap = (categories: Category[]) =>
  new Map(categories.map((category) => [category.id, category]));

export const activeProducts = (products: Product[]) =>
  products.filter((product) => product.active);

export const inventorySummary = (products: Product[]) => {
  const active = activeProducts(products);
  const totalUnits = active.reduce((sum, product) => sum + product.stock, 0);
  const stockValue = active.reduce(
    (sum, product) => sum + product.stock * product.costPrice,
    0,
  );
  const potentialValue = active.reduce(
    (sum, product) => sum + product.stock * product.sellingPrice,
    0,
  );
  const lowCount = active.filter(
    (product) => product.stock > 0 && product.stock <= product.minStock,
  ).length;
  const outCount = active.filter((product) => product.stock === 0).length;

  return {
    skuCount: active.length,
    totalUnits,
    stockValue,
    potentialValue,
    grossMargin: potentialValue - stockValue,
    grossMarginPct:
      potentialValue > 0
        ? ((potentialValue - stockValue) / potentialValue) * 100
        : 0,
    lowCount,
    outCount,
    attentionCount: lowCount + outCount,
  };
};

export const lowStockProducts = (products: Product[]) =>
  activeProducts(products)
    .filter((product) => product.stock <= product.minStock)
    .sort((a, b) => {
      if (a.stock === 0 && b.stock !== 0) return -1;
      if (b.stock === 0 && a.stock !== 0) return 1;
      const aRatio = a.minStock > 0 ? a.stock / a.minStock : 1;
      const bRatio = b.minStock > 0 ? b.stock / b.minStock : 1;
      return aRatio - bRatio;
    });

export const categoryStats = (
  products: Product[],
  categories: Category[],
) => {
  const active = activeProducts(products);
  return categories
    .map((category) => {
      const items = active.filter(
        (product) => product.categoryId === category.id,
      );
      return {
        ...category,
        skuCount: items.length,
        units: items.reduce((sum, product) => sum + product.stock, 0),
        value: items.reduce(
          (sum, product) => sum + product.stock * product.costPrice,
          0,
        ),
        attention: items.filter(
          (product) => product.stock <= product.minStock,
        ).length,
      };
    })
    .sort((a, b) => b.value - a.value);
};

export const marginFor = (product: Product) => {
  const margin = product.sellingPrice - product.costPrice;
  const percent =
    product.sellingPrice > 0 ? (margin / product.sellingPrice) * 100 : 0;
  return { margin, percent };
};

export const newestTransactions = (transactions: StockTransaction[]) =>
  [...transactions].sort(
    (a, b) =>
      new Date(b.transactionDate).getTime() -
        new Date(a.transactionDate).getTime() ||
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

export const transactionSummary = (transactions: StockTransaction[]) => {
  const inbound = transactions.filter((transaction) => transaction.type === "IN");
  const outbound = transactions.filter(
    (transaction) => transaction.type === "OUT",
  );

  const unitsIn = inbound.reduce(
    (sum, transaction) => sum + transaction.qty,
    0,
  );
  const purchaseValue = inbound.reduce(
    (sum, transaction) => sum + transaction.totalCostAmount,
    0,
  );
  const unitsOut = outbound.reduce(
    (sum, transaction) => sum + transaction.qty,
    0,
  );
  const cogs = outbound.reduce(
    (sum, transaction) => sum + transaction.totalCostAmount,
    0,
  );
  const revenue = outbound.reduce(
    (sum, transaction) => sum + (transaction.totalInvoiceAmount ?? 0),
    0,
  );
  const profit = revenue - cogs;

  return {
    inCount: inbound.length,
    outCount: outbound.length,
    unitsIn,
    purchaseValue,
    unitsOut,
    cogs,
    revenue,
    profit,
    marginPct: revenue > 0 ? (profit / revenue) * 100 : 0,
  };
};
