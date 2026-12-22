"use client";

import { t } from "@/i18n";
import { rowCount } from "@/lib/chart/presentation";

import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Info } from "lucide-react";
import { svgInteractive } from "@/lib/chart/export";
import type { Scene } from "@/lib/chart/render";
import { cn } from "@/lib/utils";

interface Tip {
  hit: number;
  x: number;
  y: number;
  /** Width of the preview when the tooltip was placed, for scaling chart pixels to screen pixels. */
  width: number;
}

/** The chart exactly as it will be exported, with hover and keyboard tooltips on top. */
export function ChartPreview({ scene, transparent }: { scene: Scene; transparent: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const html = useMemo(() => ({ __html: svgInteractive(scene) }), [scene]);
  const hit = tip && tip.hit < scene.hits.length ? scene.hits[tip.hit] : null;

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const host = hostRef.current;
    const target = (e.target as Element).closest?.("[data-h]");
    if (!host || !target) return setTip(null);
    const box = host.getBoundingClientRect();
    setTip({ hit: Number(target.getAttribute("data-h")), x: e.clientX - box.left, y: e.clientY - box.top, width: box.width });
  };

  /** Arrow keys step through the values, so the tooltips are reachable without a mouse. */
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const count = scene.hits.length;
    if (e.key === "Escape") return setTip(null);
    if (count === 0 || !["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const current = tip ? tip.hit : -1;
    const forward = e.key === "ArrowRight" || e.key === "ArrowDown";
    const next = e.key === "Home" ? 0 : e.key === "End" ? count - 1 : current < 0 ? (forward ? 0 : count - 1) : (current + (forward ? 1 : -1) + count) % count;
    const host = hostRef.current;
    const el = host?.querySelector(`[data-h="${next}"]`);
    if (!host || !el) return;
    const box = host.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    setTip({ hit: next, x: r.left + r.width / 2 - box.left, y: r.top + Math.min(r.height / 2, 60) - box.top, width: box.width });
  };

  const hostWidth = tip?.width ?? 0;
  const scale = hostWidth / scene.width;
  const flip = tip !== null && tip.x > hostWidth * 0.6;

  return (
    <div
      translate="no"
      ref={hostRef}
      tabIndex={0}
      role="group"
      aria-label={`${scene.summary} ${t("Use the arrow keys to read each value, or open the data table.")}`}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setTip(null)}
      onKeyDown={onKeyDown}
      onBlur={() => setTip(null)}
      className={cn(
        "chart-host relative overflow-hidden rounded-lg shadow-sm ring-1 ring-foreground/10 outline-none focus-visible:ring-3 focus-visible:ring-brand",
        transparent && "bg-checker",
      )}
    >
      <div dangerouslySetInnerHTML={html} />
      {hit?.guide && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute"
          style={
            hit.guide.w > 0
              ? { left: hit.guide.x * scale, top: hit.guide.y * scale, width: hit.guide.w * scale, height: hit.guide.h * scale, background: "rgba(128,128,128,0.13)" }
              : { left: hit.guide.x * scale, top: hit.guide.y * scale, width: 1, height: hit.guide.h * scale, background: "rgba(128,128,128,0.75)" }
          }
        />
      )}
      {hit && tip && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-10 max-w-64 min-w-28 rounded-md bg-neutral-900 px-2.5 py-2 text-xs text-white shadow-lg ring-1 ring-white/10"
          style={{ left: flip ? undefined : tip.x + 14, right: flip ? hostWidth - tip.x + 14 : undefined, top: Math.max(4, tip.y + 12) }}
        >
          <div translate="no" dir="auto" className="mb-0.5 font-semibold">{hit.title}</div>
          {hit.rows.map((row, i) => (
            <div key={i} className="flex items-center justify-between gap-4">
              <span className="flex min-w-0 items-center gap-1.5 text-white/80">
                {row.color && <span className="size-2 shrink-0 rounded-[2px]" style={{ background: row.color }} />}
                <span translate="no" dir="auto" className="truncate">{row.label}</span>
              </span>
              <span translate="no" dir="auto" className="font-medium tabular">{row.value}</span>
            </div>
          ))}
        </div>
      )}
      <div className="sr-only" aria-live="polite">
        {hit ? `${hit.title}: ${hit.rows.map((r) => `${r.label} ${r.value}`).join(", ")}` : ""}
      </div>
    </div>
  );
}

/** The plotted values as a real table: the accessible alternative to the picture. */
export function DataTable({ scene }: { scene: Scene }) {
  const { head, rows } = scene.table;
  return (
    <div className="max-h-[70dvh] overflow-auto rounded-lg border bg-background">
      <table className="w-full border-collapse text-sm">
        <caption translate="no" className="border-b bg-muted/40 px-3 py-2 text-start text-xs text-muted-foreground">{scene.summary}</caption>
        <thead className="sticky top-0 bg-muted">
          <tr>
            {head.map((h, i) => (
              <th translate="no" key={i} scope="col" className={cn("border-b px-3 py-2 font-semibold whitespace-nowrap", i === 0 ? "text-left" : "text-right")}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, 1000).map((row, r) => (
            <tr key={r} className="odd:bg-muted/25">
              {row.map((cell, i) =>
                i === 0 ? (
                  <th key={i} scope="row" className="border-b px-3 py-1.5 text-left font-medium">
                    <bdi translate="no">{cell}</bdi>
                  </th>
                ) : (
                  <td key={i} className="border-b px-3 py-1.5 text-right tabular">
                    <bdi translate="no">{cell}</bdi>
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > 1000 && <p className="px-3 py-2 text-xs text-muted-foreground">{t("Showing the first 1,000 of {rows}. Download the CSV for all of them.", { rows: rowCount(rows.length) })}</p>}
    </div>
  );
}

export function Warnings({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="space-y-1.5" aria-label="Notes about this chart">
      {items.map((w) => (
        <li translate="no" key={w} className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
          <Info className="mt-px size-3.5 shrink-0" />
          {w}
        </li>
      ))}
    </ul>
  );
}
