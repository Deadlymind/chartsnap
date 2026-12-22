"use client";

import { locale, t } from "@/i18n";

import {
  ChartArea,
  ChartBar,
  ChartColumn,
  ChartLine,
  ChartNoAxesCombined,
  ChartPie,
  ChartScatter,
  CircleDashed,
  CircleDot,
  Grid3x3,
  ChartColumnBig,
  type LucideIcon,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { seriesColors } from "@/lib/chart/palettes";
import { CHART_TYPES, type ChartSpec, type ChartType, type Dataset } from "@/lib/chart/types";
import { cn } from "@/lib/utils";
import { ColorWell, Field, Pick, Section, Segments, SwitchRow } from "./controls";

const ICONS: Record<ChartType, LucideIcon> = {
  column: ChartColumn,
  bar: ChartBar,
  line: ChartLine,
  area: ChartArea,
  combo: ChartNoAxesCombined,
  pie: ChartPie,
  donut: CircleDashed,
  scatter: ChartScatter,
  bubble: CircleDot,
  histogram: ChartColumnBig,
  heatmap: Grid3x3,
};

const SINGLE: ChartType[] = ["pie", "donut", "histogram"];

interface ChartPanelProps {
  spec: ChartSpec;
  ds: Dataset;
  onSpec: (patch: Partial<ChartSpec>) => void;
}

export function ChartPanel({ spec, ds, onSpec }: ChartPanelProps) {
  const type = spec.type;
  const single = SINGLE.includes(type);
  const isXY = type === "scatter" || type === "bubble";
  const numeric = ds.columns.filter((c) => c.type === "number");
  const candidates = numeric.filter((c) => c.index !== spec.x);
  const chosen = spec.series.filter((i) => candidates.some((c) => c.index === i));
  const colors = seriesColors(spec.palette, chosen.length, spec.theme);
  const colorOf = (col: number) => spec.colors[col] || colors[Math.max(0, chosen.indexOf(col))] || colors[0];
  const columnOptions = ds.columns.map((c) => ({ value: String(c.index), label: c.name, literal: true }));
  const xCol = spec.x !== null ? ds.columns[spec.x] : null;
  const lineSet = new Set(spec.lineSeries);
  const effectiveLines = type === "combo" && chosen.length > 1 && !chosen.some((i) => lineSet.has(i)) ? new Set([chosen[chosen.length - 1]]) : lineSet;

  const setType = (next: ChartType) => {
    const patch: Partial<ChartSpec> = { type: next };
    const nextXY = next === "scatter" || next === "bubble";
    let picked = chosen;
    // Leaving a scatter: go back to the name column as categories and plot the old x as a series again.
    if (isXY && !nextXY && xCol && xCol.type === "number" && spec.label !== null && ds.columns[spec.label]) {
      picked = [xCol.index, ...chosen].filter((i) => i !== spec.label).sort((a, b) => a - b);
      patch.x = spec.label;
      patch.series = picked;
    }
    // Charts that plot one column keep the first; scatter needs a numeric x.
    if (SINGLE.includes(next) && picked.length > 1) patch.series = [picked[0]];
    if ((next === "scatter" || next === "bubble") && xCol && xCol.type === "text" && numeric.length >= 2) {
      patch.x = numeric[0].index;
      patch.series = numeric.slice(1, next === "bubble" ? 2 : 4).map((c) => c.index);
      patch.label = xCol.index;
      if (next === "bubble") patch.size = numeric[2]?.index ?? null;
    }
    if (next === "bubble" && patch.size === undefined && spec.size === null) {
      const ys = patch.series ?? chosen;
      const free = numeric.find((c) => c.index !== (patch.x ?? spec.x) && !ys.includes(c.index));
      if (free) patch.size = free.index;
      else if (ys.length > 1) {
        // Every number column is already plotted: turn the last one into the bubble size.
        patch.size = ys[ys.length - 1];
        patch.series = ys.slice(0, -1);
      }
    }
    if (next === "bubble" && (patch.series ?? chosen).includes(patch.size ?? spec.size ?? -1)) patch.series = (patch.series ?? chosen).filter((i) => i !== (patch.size ?? spec.size));
    onSpec(patch);
  };

  const toggleSeries = (col: number, on: boolean) => {
    if (single) return onSpec({ series: [col] });
    const next = on ? [...chosen, col].sort((a, b) => a - b) : chosen.filter((i) => i !== col);
    onSpec({ series: next });
  };

  return (
    <div>
      <Section title="Chart type">
        <div role="radiogroup" aria-label="Chart type" className="grid grid-cols-4 gap-1.5">
          {CHART_TYPES.map((item) => {
            const Icon = ICONS[item.id];
            const active = item.id === type;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                title={item.hint}
                onClick={() => setType(item.id)}
                className={cn(
                  "flex min-w-0 flex-col items-center gap-1 rounded-lg [overflow-wrap:anywhere] border px-1 py-2 text-[11px] font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                  active ? "border-brand bg-brand-soft text-foreground" : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className={cn("size-5", active && "text-brand")} />
                <span translate="no">{t(item.id === "column" && locale() !== "en" ? "Vertical bars" : item.label)}</span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">{CHART_TYPES.find((t) => t.id === type)?.hint}.</p>
      </Section>

      <Section title="Columns">
        <Field
          label={isXY ? "X axis (numbers)" : type === "histogram" ? "Label column (not plotted)" : type === "heatmap" ? "Rows" : "Categories / X axis"}
          hint={isXY && xCol && xCol.type === "text" ? "This column is text. Pick a number column to position points." : undefined}
        >
          <Pick
            label="Category or X column"
            value={spec.x === null ? "none" : String(spec.x)}
            options={[{ value: "none", label: "Row number" }, ...columnOptions]}
            onChange={(v) => {
              const x = v === "none" ? null : Number(v);
              onSpec({ x, series: spec.series.filter((i) => i !== x) });
            }}
          />
        </Field>

        <Field
          label={single ? "Value column" : isXY ? "Y axis (one or more)" : type === "heatmap" ? "Columns" : "Series to plot"}
          hint={candidates.length === 0 ? "No number columns found. Check the column types on the Data tab." : undefined}
        >
          <ul className="space-y-1" role={single ? "radiogroup" : undefined} aria-label="Series">
            {candidates.map((col) => {
              const on = chosen.includes(col.index);
              const asLine = effectiveLines.has(col.index);
              return (
                <li key={col.index} className={cn("flex items-center gap-2 rounded-md border px-2 py-1.5", on ? "bg-background" : "border-transparent bg-muted/40")}>
                  <Checkbox id={`series-${col.index}`} checked={on} onCheckedChange={(v) => toggleSeries(col.index, v === true)} />
                  <label translate="no" htmlFor={`series-${col.index}`} className="min-w-0 flex-1 truncate text-[13px]">
                    {col.name}
                  </label>
                  {on && type === "combo" && (
                    <div className="w-24 shrink-0">
                      <Segments
                        label={t("Draw {column} as", { column: col.name })}
                        value={asLine ? "line" : "bar"}
                        options={[
                          { value: "bar", label: "Bar" },
                          { value: "line", label: "Line" },
                        ]}
                        onChange={(v) => {
                          const base = chosen.filter((i) => effectiveLines.has(i) && i !== col.index);
                          onSpec({ lineSeries: v === "line" ? [...base, col.index] : base });
                        }}
                      />
                    </div>
                  )}
                  {on && !single && type !== "heatmap" && (
                    <ColorWell label={t("Colour of {column}", { column: col.name })} value={colorOf(col.index)} onChange={(v) => onSpec({ colors: { ...spec.colors, [col.index]: v } })} />
                  )}
                  {on && type === "histogram" && (
                    <ColorWell label={t("Colour of {column}", { column: col.name })} value={colorOf(col.index)} onChange={(v) => onSpec({ colors: { ...spec.colors, [col.index]: v } })} />
                  )}
                </li>
              );
            })}
          </ul>
        </Field>

        {type === "bubble" && (
          <Field label="Bubble size" hint="Bubble area follows this column.">
            <Pick
              label="Bubble size column"
              value={spec.size === null ? "none" : String(spec.size)}
              options={[{ value: "none", label: "Same size" }, ...numeric.map((c) => ({ value: String(c.index), label: c.name, literal: true }))]}
              onChange={(v) => onSpec({ size: v === "none" ? null : Number(v) })}
            />
          </Field>
        )}
        {isXY && (
          <Field label="Point names" hint="Shown in tooltips, and beside the points when there is room.">
            <Pick
              label="Point name column"
              value={spec.label === null ? "none" : String(spec.label)}
              options={[{ value: "none", label: "None" }, ...columnOptions]}
              onChange={(v) => onSpec({ label: v === "none" ? null : Number(v) })}
            />
          </Field>
        )}
      </Section>

      <Section title="Options">
        {(type === "column" || type === "bar" || type === "area" || type === "combo") && (
          <Field label={type === "area" ? "Areas" : "Bars"}>
            <Segments
              label="Stacking"
              value={type === "combo" && spec.stack === "percent" ? "stacked" : spec.stack}
              options={[
                { value: "none", label: type === "area" ? "Overlap" : "Grouped" },
                { value: "stacked", label: "Stacked" },
                ...(type === "combo" ? [] : [{ value: "percent" as const, label: "100%" }]),
              ]}
              onChange={(stack) => onSpec({ stack })}
            />
          </Field>
        )}
        {(type === "column" || type === "bar" || type === "pie" || type === "donut" || type === "combo") && (
          <Field label={type === "pie" || type === "donut" ? "Slice order" : "Bar order"}>
            <Segments
              label="Order"
              value={spec.sort}
              options={[
                { value: "none", label: "As in data" },
                { value: "desc", label: "Largest first" },
                { value: "asc", label: "Smallest first" },
              ]}
              onChange={(sort) => onSpec({ sort })}
            />
          </Field>
        )}
        {type === "combo" && <SwitchRow label="Second axis for lines" hint="Use when bars and lines have different units, such as money and percent." checked={spec.secondAxis} onChange={(secondAxis) => onSpec({ secondAxis })} />}
        {(type === "line" || type === "area" || type === "combo") && (
          <>
            <SwitchRow label="Smooth lines" checked={spec.smooth} onChange={(smooth) => onSpec({ smooth })} />
            <SwitchRow label="Show points" checked={spec.points} onChange={(points) => onSpec({ points })} />
          </>
        )}
        {(type === "line" || type === "area") && xCol && xCol.type !== "text" && (
          <Field label="Spacing along X" hint="By value leaves gaps where dates or numbers are missing.">
            <Segments
              label="X spacing"
              value={spec.xScale}
              options={[
                { value: "auto", label: "By value" },
                { value: "even", label: "Even" },
              ]}
              onChange={(xScale) => onSpec({ xScale })}
            />
          </Field>
        )}
        {(type === "line" || isXY || type === "combo") && (
          <SwitchRow label="Start the value axis at zero" hint="Bars and areas always start at zero. Lines may zoom in on the change." checked={spec.zero} onChange={(zero) => onSpec({ zero })} />
        )}
        {type === "histogram" && (
          <Field label={`Bins: ${spec.bins === 0 ? "automatic" : `about ${spec.bins}`}`} hint="Bin edges are rounded to tidy numbers.">
            <Slider aria-label="Number of bins" min={0} max={40} step={1} value={[spec.bins]} onValueChange={([bins]) => onSpec({ bins })} />
          </Field>
        )}
        {type === "heatmap" && <p className="text-xs text-muted-foreground">Pick a sequential or diverging palette on the Style tab to change the colour scale.</p>}
        {(type === "pie" || type === "donut") && <p className="text-xs text-muted-foreground">Pies work best with up to six slices. With more than nine, the smallest are grouped as Other.</p>}
      </Section>
    </div>
  );
}
