"use client";

import {
  niceScale,
  type FinanceBucket,
} from "@/lib/reporting";
import { idr, shortIdr } from "@/lib/format";

const parseDay = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

const spanOf = (buckets: FinanceBucket[]) => {
  if (!buckets.length) return 1;
  const start = parseDay(buckets[0].start);
  const end = parseDay(buckets[0].end);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
  return Math.max(
    1,
    Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1,
  );
};

export function FinanceChart({
  buckets,
  compact = false,
  className = "",
}: {
  buckets: FinanceBucket[];
  compact?: boolean;
  className?: string;
}) {
  const maxValue = Math.max(
    0,
    ...buckets.flatMap((bucket) => [bucket.revenue, bucket.cogs]),
  );
  const scale = niceScale(maxValue);
  const ticks = scale.max > 0 ? scale.ticks : [0];
  const span = spanOf(buckets);
  const unit = span <= 1 ? "Per hari" : span >= 28 ? "Per bulan" : "Per minggu";
  const labelStep = Math.max(1, Math.ceil(buckets.length / 7));
  const totalRevenue = buckets.reduce((sum, bucket) => sum + bucket.revenue, 0);
  const totalCogs = buckets.reduce((sum, bucket) => sum + bucket.cogs, 0);
  const isEmpty =
    !buckets.length ||
    buckets.every((bucket) => bucket.revenue === 0 && bucket.cogs === 0);

  const heightOf = (value: number) => {
    if (value <= 0 || scale.max <= 0) return 0;
    return Math.max(1, (value / scale.max) * 100);
  };

  return (
    <figure
      className={`finance-chart ${compact ? "is-compact" : ""} ${className}`.trim()}
    >
      <figcaption className="sr-only">
        Pendapatan invoice dan HPP dari {buckets.length} periode. Total
        pendapatan {idr(totalRevenue)} dan total HPP {idr(totalCogs)}.
      </figcaption>

      <div className="finance-chart-head">
        <div className="finance-legend" aria-label="Legenda grafik">
          <span className="finance-legend-item">
            <span
              className="finance-swatch finance-swatch-revenue"
              aria-hidden="true"
            />
            Pendapatan invoice
          </span>
          <span className="finance-legend-item">
            <span
              className="finance-swatch finance-swatch-cogs"
              aria-hidden="true"
            />
            HPP
          </span>
        </div>
        <span className="finance-chart-meta">{unit}</span>
      </div>

      <div className="finance-plot">
        <div className="finance-y-axis" aria-hidden="true">
          {ticks.map((tick) => (
            <span
              className="finance-y-tick"
              key={`tick-${tick}`}
              style={{ bottom: `${scale.max > 0 ? (tick / scale.max) * 100 : 0}%` }}
            >
              {shortIdr(tick)}
            </span>
          ))}
        </div>

        <div className="finance-canvas" aria-hidden="true">
          <div className="finance-grid">
            {ticks
              .filter((tick) => tick > 0)
              .map((tick) => (
                <span
                  className="finance-gridline"
                  key={`grid-${tick}`}
                  style={{ bottom: `${(tick / scale.max) * 100}%` }}
                />
              ))}
            <span className="finance-baseline" />
          </div>

          <div className="finance-groups">
            {buckets.map((bucket) => (
              <div className="finance-group" key={bucket.key}>
                <div className="finance-bars">
                  <span
                    className="finance-bar finance-bar-revenue"
                    style={{ height: `${heightOf(bucket.revenue)}%` }}
                    title={`${bucket.label}: pendapatan ${idr(bucket.revenue)}`}
                  />
                  <span
                    className="finance-bar finance-bar-cogs"
                    style={{ height: `${heightOf(bucket.cogs)}%` }}
                    title={`${bucket.label}: HPP ${idr(bucket.cogs)}`}
                  />
                </div>
              </div>
            ))}
          </div>

          {isEmpty ? (
            <p className="finance-empty">
              Belum ada stok keluar pada periode ini.
            </p>
          ) : null}
        </div>

        <div className="finance-x-axis" aria-hidden="true">
          {buckets.map((bucket, index) => {
            const hidden = index % labelStep !== 0;
            return (
              <span className="finance-x-label" key={`label-${bucket.key}`}>
                {hidden ? "" : bucket.label}
              </span>
            );
          })}
        </div>
      </div>
    </figure>
  );
}
