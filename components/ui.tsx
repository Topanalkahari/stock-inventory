"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type AriaAttributes,
  type ReactNode,
} from "react";
import Link from "next/link";
import { Icon, type IconName } from "./icon";
import { STATUS_LABEL } from "@/lib/inventory";
import { stockPct } from "@/lib/format";
import type { StockStatus, TransactionType, User } from "@/lib/types";

export function StatusPill({ status }: { status: StockStatus }) {
  return (
    <span className={`status-pill status-${status}`}>
      <span className="status-dot" aria-hidden="true" />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function MovementPill({ type }: { type: TransactionType }) {
  return (
    <span className={`movement-pill movement-${type.toLowerCase()}`}>
      {type === "IN" ? "Masuk" : "Keluar"}
    </span>
  );
}

export function StockGauge({
  stock,
  minStock,
  unit,
  compact = false,
  showLabels = true,
}: {
  stock: number;
  minStock: number;
  unit: string;
  compact?: boolean;
  showLabels?: boolean;
}) {
  const pct = stockPct(stock, minStock);
  const out = stock === 0;
  return (
    <div className={`stock-gauge ${compact ? "stock-gauge-compact" : ""}`}>
      <div
        className="stock-gauge-track"
        role="img"
        aria-label={`Stok ${stock} ${unit}, batas minimum ${minStock} ${unit}`}
      >
        <span
          className={`stock-gauge-fill ${out ? "is-empty" : ""}`}
          style={{ width: `${pct}%` }}
        />
        <span
          className="stock-gauge-min"
          style={{ left: `${Math.min(98, (minStock / Math.max(minStock * 2, stock, 1)) * 100)}%` }}
        />
      </div>
      {showLabels ? (
        <div className="stock-gauge-labels">
          <span className="num">{stock} {unit}</span>
          <span className="muted">min. {minStock}</span>
        </div>
      ) : null}
    </div>
  );
}

export function Avatar({
  user,
  size = 32,
}: {
  user: Pick<User, "name" | "tint">;
  size?: number;
}) {
  const initials = user.name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return (
    <span
      className={`avatar avatar-${user.tint}`}
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.34) }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div className="page-header-copy">
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
      {actions ? <div className="page-header-actions">{actions}</div> : null}
    </header>
  );
}

export function Button({
  variant = "secondary",
  icon,
  children,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  icon?: IconName;
}) {
  return (
    <button
      type="button"
      className={`button button-${variant} ${className}`.trim()}
      {...props}
    >
      {icon ? <Icon name={icon} size={15} /> : null}
      <span>{children}</span>
    </button>
  );
}

export function LinkButton({
  href,
  variant = "secondary",
  icon,
  children,
  className = "",
  ...props
}: React.ComponentProps<typeof Link> & {
  variant?: "primary" | "secondary" | "ghost";
  icon?: IconName;
}) {
  return (
    <Link
      className={`button button-${variant} ${className}`.trim()}
      href={href}
      {...props}
    >
      {icon ? <Icon name={icon} size={15} /> : null}
      <span>{children}</span>
    </Link>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-mark" aria-hidden="true">
        <Icon name="box" size={18} />
      </span>
      <strong>{title}</strong>
      <p>{description}</p>
      {action ? <div className="empty-action">{action}</div> : null}
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className = "",
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`field ${className}`}>
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? (
        <span className="field-error" role="alert">{error}</span>
      ) : hint ? (
        <span className="field-hint">{hint}</span>
      ) : null}
    </div>
  );
}

interface SheetProps {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: "panel" | "dialog";
  role?: "dialog" | "alertdialog";
}

export function Sheet({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  width = "panel",
  role = "dialog",
}: SheetProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const timer = window.setTimeout(() => {
      const root = panelRef.current;
      if (!root) return;
      const focusable = root.querySelector<HTMLElement>(
        "input, select, textarea, button, [href]",
      );
      focusable?.focus();
    }, 30);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(timer);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={`sheet-layer ${width === "dialog" ? "sheet-layer-dialog" : ""}`}
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose();
      }}
    >
      <div
        className={`sheet ${width === "dialog" ? "sheet-dialog" : "sheet-panel"}`}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        ref={panelRef}
      >
        <header className="sheet-header">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description ? <p id={descriptionId}>{description}</p> : null}
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Tutup panel"
          >
            <Icon name="close" size={17} />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
        {footer ? <footer className="sheet-footer">{footer}</footer> : null}
      </div>
    </div>
  );
}

export function SortHeader({
  children,
  ...props
}: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return <th {...props}>{children}</th>;
}

export function MenuButton({
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  align?: AriaAttributes["aria-haspopup"];
}) {
  return (
    <button type="button" className="menu-button" {...props}>
      {children}
    </button>
  );
}

export function ToastCheck() {
  return <Icon name="check" size={14} />;
}

export function PasswordField({
  id,
  value,
  onChange,
  error,
  autoComplete = "current-password",
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  autoComplete?: string;
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={`input-with-action ${error ? "has-error" : ""}`}>
      <input
        id={id}
        type={visible ? "text" : "password"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
      />
      <button
        type="button"
        className="input-action"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
      >
        <Icon name={visible ? "eyeOff" : "eye"} size={16} />
      </button>
    </div>
  );
}
