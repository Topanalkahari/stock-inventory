import type {
  Category,
  Product,
  StockTransaction,
  User,
} from "./types";

// Fase 3 · laporan HPP/invoice.
// Semua angka diturunkan dari baris transaksi, bukan diketik terpisah.

export type PeriodPreset = "7d" | "30d" | "90d" | "all" | "custom";

export interface PeriodValue {
  preset: PeriodPreset;
  /** Tanggal lokal dalam format YYYY-MM-DD. Kosong berarti tanpa batas. */
  from: string;
  to: string;
}

export interface FinanceBucket {
  key: string;
  label: string;
  start: string;
  end: string;
  revenue: number;
  cogs: number;
  count: number;
}

export interface ProductPerformanceRow {
  productId: string;
  sku: string;
  name: string;
  unit: string;
  categoryName: string;
  qty: number;
  transactions: number;
  cogs: number;
  revenue: number;
  profit: number;
  marginPct: number;
}

export interface CategoryPerformanceRow {
  key: string;
  categoryId: number | null;
  name: string;
  qty: number;
  transactions: number;
  cogs: number;
  revenue: number;
  profit: number;
  marginPct: number;
}

export const ALL_PERIOD: PeriodValue = {
  preset: "all",
  from: "",
  to: "",
};

const pad2 = (value: number) => String(value).padStart(2, "0");

const roundMoney = (value: number) => Math.round(value * 100) / 100;

export const dateInputOf = (date: Date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

const parseDateInput = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  const date = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
};

const startOfDay = (value: string) => {
  const date = parseDateInput(value);
  return date ? date.getTime() : null;
};

const endOfDay = (value: string) => {
  const date = parseDateInput(value);
  if (!date) return null;
  date.setHours(23, 59, 59, 999);
  return date.getTime();
};

const localDay = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    0,
    0,
    0,
    0,
  );
};

const dayMonth = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
});

const dayMonthYear = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const monthShort = new Intl.DateTimeFormat("id-ID", {
  month: "short",
});

const formatDateInput = (value: string) => {
  const date = parseDateInput(value);
  return date ? dayMonthYear.format(date) : value;
};

export const periodFromPreset = (
  preset: PeriodPreset,
  today = new Date(),
): PeriodValue => {
  if (preset === "all") return ALL_PERIOD;

  const days = preset === "7d" ? 7 : preset === "30d" ? 30 : 90;
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const start = new Date(end);
  start.setDate(start.getDate() - (days - 1));

  return {
    preset,
    from: dateInputOf(start),
    to: dateInputOf(end),
  };
};

export const periodLabel = (period: PeriodValue) => {
  if (!period.from && !period.to) return "Semua periode";
  if (period.from && !period.to) return `Sejak ${formatDateInput(period.from)}`;
  if (!period.from && period.to) return `Sampai ${formatDateInput(period.to)}`;

  const from = parseDateInput(period.from);
  const to = parseDateInput(period.to);
  if (!from || !to) return "Periode tidak valid";

  if (period.from === period.to) return formatDateInput(period.from);

  if (from.getFullYear() === to.getFullYear()) {
    return `${dayMonth.format(from)} – ${dayMonthYear.format(to)}`;
  }

  return `${formatDateInput(period.from)} – ${formatDateInput(period.to)}`;
};

export const periodSlug = (period: PeriodValue) => {
  if (!period.from && !period.to) return "semua";
  return `${period.from || "awal"}_${period.to || "akhir"}`;
};

export const filterByPeriod = <T extends { transactionDate: string }>(
  rows: T[],
  period: PeriodValue,
): T[] => {
  const from = period.from ? startOfDay(period.from) : null;
  const to = period.to ? endOfDay(period.to) : null;

  return rows.filter((row) => {
    const time = new Date(row.transactionDate).getTime();
    if (Number.isNaN(time)) return false;
    if (from !== null && time < from) return false;
    if (to !== null && time > to) return false;
    return true;
  });
};

const marginOf = (revenue: number, profit: number) =>
  revenue > 0 ? (profit / revenue) * 100 : 0;

export const productPerformance = (
  transactions: StockTransaction[],
  products: Product[],
  categories: Category[],
): ProductPerformanceRow[] => {
  const productMap = new Map(products.map((product) => [product.id, product]));
  const categoryMap = new Map(
    categories.map((category) => [category.id, category.name]),
  );
  const rows = new Map<string, ProductPerformanceRow>();

  transactions
    .filter((transaction) => transaction.type === "OUT")
    .forEach((transaction) => {
      const product = productMap.get(transaction.productId);
      const existing = rows.get(transaction.productId) ?? {
        productId: transaction.productId,
        sku: product?.sku ?? "—",
        name: product?.name ?? "Produk tidak ditemukan",
        unit: product?.unit ?? "unit",
        categoryName: product
          ? categoryMap.get(product.categoryId) ?? "Tanpa kategori"
          : "Tanpa kategori",
        qty: 0,
        transactions: 0,
        cogs: 0,
        revenue: 0,
        profit: 0,
        marginPct: 0,
      };

      existing.qty += transaction.qty;
      existing.transactions += 1;
      existing.cogs = roundMoney(
        existing.cogs + transaction.totalCostAmount,
      );
      existing.revenue = roundMoney(
        existing.revenue + (transaction.totalInvoiceAmount ?? 0),
      );
      existing.profit = roundMoney(
        existing.profit +
          (transaction.realizedProfit ??
            ((transaction.totalInvoiceAmount ?? 0) -
              transaction.totalCostAmount)),
      );
      rows.set(transaction.productId, existing);
    });

  return [...rows.values()]
    .map((row) => ({
      ...row,
      marginPct: marginOf(row.revenue, row.profit),
    }))
    .sort(
      (a, b) =>
        b.revenue - a.revenue || b.qty - a.qty || a.name.localeCompare(b.name),
    );
};

export const categoryPerformance = (
  transactions: StockTransaction[],
  products: Product[],
  categories: Category[],
): CategoryPerformanceRow[] => {
  const productMap = new Map(products.map((product) => [product.id, product]));
  const rows = new Map<string, CategoryPerformanceRow>();

  categories.forEach((category) => {
    rows.set(`category-${category.id}`, {
      key: `category-${category.id}`,
      categoryId: category.id,
      name: category.name,
      qty: 0,
      transactions: 0,
      cogs: 0,
      revenue: 0,
      profit: 0,
      marginPct: 0,
    });
  });

  transactions
    .filter((transaction) => transaction.type === "OUT")
    .forEach((transaction) => {
      const product = productMap.get(transaction.productId);
      const categoryId = product?.categoryId ?? null;
      const key = categoryId === null ? "category-none" : `category-${categoryId}`;
      const existing = rows.get(key) ?? {
        key,
        categoryId,
        name: categoryId === null ? "Tanpa kategori" : "Kategori tidak ditemukan",
        qty: 0,
        transactions: 0,
        cogs: 0,
        revenue: 0,
        profit: 0,
        marginPct: 0,
      };

      existing.qty += transaction.qty;
      existing.transactions += 1;
      existing.cogs = roundMoney(
        existing.cogs + transaction.totalCostAmount,
      );
      existing.revenue = roundMoney(
        existing.revenue + (transaction.totalInvoiceAmount ?? 0),
      );
      existing.profit = roundMoney(
        existing.profit +
          (transaction.realizedProfit ??
            ((transaction.totalInvoiceAmount ?? 0) -
              transaction.totalCostAmount)),
      );
      rows.set(key, existing);
    });

  return [...rows.values()]
    .map((row) => ({
      ...row,
      marginPct: marginOf(row.revenue, row.profit),
    }))
    .sort(
      (a, b) =>
        b.revenue - a.revenue ||
        b.qty - a.qty ||
        a.name.localeCompare(b.name),
    );
};

export const buildFinanceSeries = (
  transactions: StockTransaction[],
  period: PeriodValue,
): FinanceBucket[] => {
  const outbound = transactions.filter(
    (transaction) => transaction.type === "OUT",
  );

  let start = period.from ? parseDateInput(period.from) : null;
  let end = period.to ? parseDateInput(period.to) : null;

  if (!start || !end) {
    const days = outbound
      .map((transaction) => localDay(transaction.transactionDate))
      .filter((day): day is Date => day !== null);

    if (!days.length && (!start || !end)) return [];

    if (!start) {
      start = new Date(Math.min(...days.map((day) => day.getTime())));
    }
    if (!end) {
      end = new Date(Math.max(...days.map((day) => day.getTime())));
    }
  }

  if (!start || !end || start.getTime() > end.getTime()) return [];

  const dayCount =
    Math.round(
      (new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime() -
        new Date(
          start.getFullYear(),
          start.getMonth(),
          start.getDate(),
        ).getTime()) /
        86_400_000,
    ) + 1;

  const bucketDays = dayCount <= 14 ? 1 : dayCount <= 120 ? 7 : 30;
  const buckets: FinanceBucket[] = [];
  const bucketStarts: number[] = [];
  const bucketEnds: number[] = [];

  let cursor = new Date(
    start.getFullYear(),
    start.getMonth(),
    start.getDate(),
  );

  while (cursor.getTime() <= end.getTime()) {
    const bucketStart = new Date(cursor);
    const bucketEnd = new Date(cursor);
    bucketEnd.setDate(bucketEnd.getDate() + bucketDays - 1);
    if (bucketEnd.getTime() > end.getTime()) {
      bucketEnd.setTime(end.getTime());
    }
    bucketEnd.setHours(23, 59, 59, 999);

    buckets.push({
      key: dateInputOf(bucketStart),
      label:
        bucketDays === 1
          ? dayMonth.format(bucketStart)
          : bucketDays === 7
            ? dayMonth.format(bucketStart)
            : monthShort.format(bucketStart),
      start: dateInputOf(bucketStart),
      end: dateInputOf(bucketEnd),
      revenue: 0,
      cogs: 0,
      count: 0,
    });
    bucketStarts.push(bucketStart.getTime());
    bucketEnds.push(bucketEnd.getTime());

    const next = new Date(cursor);
    next.setDate(next.getDate() + bucketDays);
    cursor = next;
  }

  outbound.forEach((transaction) => {
    const day = localDay(transaction.transactionDate);
    if (!day) return;
    const time = day.getTime();
    const index = bucketStarts.findIndex(
      (bucketStart, position) =>
        time >= bucketStart && time <= bucketEnds[position],
    );
    if (index === -1) return;

    const bucket = buckets[index];
    bucket.revenue = roundMoney(
      bucket.revenue + (transaction.totalInvoiceAmount ?? 0),
    );
    bucket.cogs = roundMoney(bucket.cogs + transaction.totalCostAmount);
    bucket.count += 1;
  });

  return buckets;
};

export const niceScale = (maxValue: number) => {
  if (!Number.isFinite(maxValue) || maxValue <= 0) {
    return { max: 0, ticks: [0] };
  }

  const rawStep = maxValue / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step =
    [1, 2, 2.5, 5, 10]
      .map((multiple) => multiple * magnitude)
      .find((candidate) => candidate >= rawStep) ?? 10 * magnitude;

  let top = Math.ceil(maxValue / step) * step;
  if (top <= maxValue) top += step;

  const ticks: number[] = [];
  for (let value = 0; value <= top + step / 2; value += step) {
    ticks.push(roundMoney(value));
  }

  return { max: roundMoney(top), ticks };
};

type CsvValue = string | number | null | undefined;

const csvCell = (value: CsvValue) => {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /[",\r\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const toCsv = (headers: string[], rows: CsvValue[][]) =>
  [headers, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");

export const downloadCsv = (
  filename: string,
  headers: string[],
  rows: CsvValue[][],
) => {
  if (typeof window === "undefined") return;

  const blob = new Blob([`\uFEFF${toCsv(headers, rows)}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const csvDateTime = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(
    date.getDate(),
  )} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
};

export const transactionCsv = (
  transactions: StockTransaction[],
  products: Product[],
  categories: Category[],
  users: User[],
) => {
  const productMap = new Map(products.map((product) => [product.id, product]));
  const categoryMap = new Map(
    categories.map((category) => [category.id, category.name]),
  );
  const userMap = new Map(users.map((user) => [user.id, user.name]));

  const headers = [
    "Tanggal",
    "Jenis",
    "Referensi",
    "SKU",
    "Produk",
    "Kategori",
    "Qty",
    "Satuan",
    "Modal satuan",
    "Total HPP",
    "Invoice satuan",
    "Total invoice",
    "Profit",
    "Margin %",
    "Petugas",
    "Catatan",
  ];

  const rows: CsvValue[][] = transactions.map((transaction) => {
    const product = productMap.get(transaction.productId);
    const revenue = transaction.totalInvoiceAmount ?? 0;
    const margin = marginOf(revenue, transaction.realizedProfit ?? 0);

    return [
      csvDateTime(transaction.transactionDate),
      transaction.type === "IN" ? "Stok masuk" : "Stok keluar",
      transaction.refNumber,
      product?.sku ?? "—",
      product?.name ?? "Produk tidak ditemukan",
      product
        ? categoryMap.get(product.categoryId) ?? "Tanpa kategori"
        : "Tanpa kategori",
      transaction.qty,
      product?.unit ?? "unit",
      transaction.unitCostSnapshot,
      transaction.totalCostAmount,
      transaction.unitInvoicePrice ?? "",
      transaction.totalInvoiceAmount ?? "",
      transaction.realizedProfit ?? "",
      transaction.type === "OUT" ? roundMoney(margin) : "",
      userMap.get(transaction.actorId) ?? "—",
      transaction.notes,
    ];
  });

  const outbound = transactions.filter(
    (transaction) => transaction.type === "OUT",
  );

  if (outbound.length) {
    const units = outbound.reduce((sum, transaction) => sum + transaction.qty, 0);
    const cogs = roundMoney(
      outbound.reduce(
        (sum, transaction) => sum + transaction.totalCostAmount,
        0,
      ),
    );
    const revenue = roundMoney(
      outbound.reduce(
        (sum, transaction) => sum + (transaction.totalInvoiceAmount ?? 0),
        0,
      ),
    );
    const profit = roundMoney(revenue - cogs);

    rows.push([]);
    rows.push([
      "",
      "",
      "",
      "",
      "TOTAL STOK KELUAR",
      "",
      units,
      "",
      "",
      cogs,
      "",
      revenue,
      profit,
      roundMoney(marginOf(revenue, profit)),
      "",
      "",
    ]);
  }

  return { headers, rows };
};

export const productCsv = (items: ProductPerformanceRow[]) => {
  const headers = [
    "SKU",
    "Produk",
    "Kategori",
    "Unit terjual",
    "Transaksi",
    "HPP",
    "Invoice",
    "Profit",
    "Margin %",
  ];

  const rows: CsvValue[][] = items.map((row) => [
    row.sku,
    row.name,
    row.categoryName,
    row.qty,
    row.transactions,
    row.cogs,
    row.revenue,
    row.profit,
    roundMoney(row.marginPct),
  ]);

  if (items.length) {
    const units = items.reduce((sum, row) => sum + row.qty, 0);
    const transactions = items.reduce(
      (sum, row) => sum + row.transactions,
      0,
    );
    const cogs = roundMoney(items.reduce((sum, row) => sum + row.cogs, 0));
    const revenue = roundMoney(
      items.reduce((sum, row) => sum + row.revenue, 0),
    );
    const profit = roundMoney(revenue - cogs);

    rows.push([]);
    rows.push([
      "",
      "TOTAL",
      "",
      units,
      transactions,
      cogs,
      revenue,
      profit,
      roundMoney(marginOf(revenue, profit)),
    ]);
  }

  return { headers, rows };
};
