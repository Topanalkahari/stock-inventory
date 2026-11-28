"use client";

import {
  periodFromPreset,
  type PeriodPreset,
  type PeriodValue,
} from "@/lib/reporting";

const presets: { value: PeriodPreset; label: string }[] = [
  { value: "7d", label: "7 hari" },
  { value: "30d", label: "30 hari" },
  { value: "90d", label: "90 hari" },
  { value: "all", label: "Semua" },
];

export function PeriodFilter({
  value,
  onChange,
  className = "",
  compact = false,
}: {
  value: PeriodValue;
  onChange: (next: PeriodValue) => void;
  className?: string;
  compact?: boolean;
}) {
  const pickPreset = (preset: PeriodPreset) => {
    onChange(periodFromPreset(preset));
  };

  const changeFrom = (from: string) => {
    const to = value.to && from > value.to ? from : value.to;
    onChange({ preset: "custom", from, to });
  };

  const changeTo = (to: string) => {
    const from = value.from && to < value.from ? to : value.from;
    onChange({ preset: "custom", from, to });
  };

  return (
    <div
      className={`period-bar ${compact ? "period-bar-compact" : ""} ${className}`.trim()}
    >
      <div className="period-presets" role="group" aria-label="Rentang cepat">
        {presets.map((preset) => (
          <button
            key={preset.value}
            type="button"
            className={`period-preset ${
              value.preset === preset.value ? "is-active" : ""
            }`}
            aria-pressed={value.preset === preset.value}
            onClick={() => pickPreset(preset.value)}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {compact ? null : (
        <div className="period-dates">
          <label className="period-date">
            <span>Dari</span>
            <input
              type="date"
              value={value.from}
              max={value.to || undefined}
              onChange={(event) => changeFrom(event.target.value)}
              aria-label="Tanggal mulai laporan"
            />
          </label>
          <span className="period-dash" aria-hidden="true">
            –
          </span>
          <label className="period-date">
            <span>Sampai</span>
            <input
              type="date"
              value={value.to}
              min={value.from || undefined}
              onChange={(event) => changeTo(event.target.value)}
              aria-label="Tanggal akhir laporan"
            />
          </label>
        </div>
      )}
    </div>
  );
}
