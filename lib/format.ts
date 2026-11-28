export const idr = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  })
    .format(value)
    .replace(/\u00A0/g, " ");

export const num = (value: number) =>
  new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(value);

export const pct = (value: number, digits = 1) =>
  `${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number.isFinite(value) ? value : 0)}%`;

export const marginPerUnit = (costPrice: number, sellingPrice: number) =>
  sellingPrice - costPrice;

export const marginPct = (costPrice: number, sellingPrice: number) =>
  sellingPrice > 0 ? ((sellingPrice - costPrice) / sellingPrice) * 100 : 0;

export const shortIdr = (value: number) => {
  if (value >= 1_000_000_000) {
    return `Rp ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(value / 1_000_000_000)} M`;
  }
  if (value >= 1_000_000) {
    return `Rp ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(value / 1_000_000)} jt`;
  }
  if (value >= 1_000) {
    return `Rp ${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(value / 1_000)} rb`;
  }
  return idr(value);
};

const timeFormat = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const dayMonth = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
});

export const formatActivityTime = (iso: string) => {
  const date = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfDate = new Date(date);
  startOfDate.setHours(0, 0, 0, 0);
  const diff = Math.round(
    (startOfToday.getTime() - startOfDate.getTime()) / 86_400_000,
  );
  const time = timeFormat.format(date).replace(":", ".");
  if (diff <= 0) return `Hari ini · ${time}`;
  if (diff === 1) return `Kemarin · ${time}`;
  return `${dayMonth.format(date)} · ${time}`;
};

export const formatDate = (iso: string) => {
  const date = new Date(iso);
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
};

export const formatTime = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return timeFormat.format(date).replace(":", ".");
};

export const formatDateTime = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return `${formatDate(iso)} · ${formatTime(iso)}`;
};

const pad2 = (value: number) => String(value).padStart(2, "0");

export const dateInputFromIso = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(
    date.getDate(),
  )}`;
};

export const todayInput = () => dateInputFromIso(new Date().toISOString());

export const isoFromDateInput = (value: string) => {
  const parts = value.split("-").map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) {
    return "";
  }
  const [year, month, day] = parts;
  const now = new Date();
  const date = new Date(
    year,
    month - 1,
    day,
    now.getHours(),
    now.getMinutes(),
    now.getSeconds(),
    0,
  );
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return "";
  }
  return date.toISOString();
};

export const stockPct = (stock: number, minStock: number) => {
  const scale = Math.max(minStock * 2, stock, 1);
  return Math.min(100, Math.max(0, (stock / scale) * 100));
};

export const reorderSuggestion = (stock: number, minStock: number) =>
  Math.max(0, minStock * 2 - stock);
