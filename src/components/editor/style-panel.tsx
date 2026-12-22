"use client";

import { t } from "@/i18n";
import { formatValue } from "@/lib/chart/format";

import { useId } from "react";
import { Check, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { PALETTES, rampColor, type Palette } from "@/lib/chart/palettes";
import { FONTS } from "@/lib/chart/render";
import { SIZE_PRESETS, type ChartSpec, type FontId, type NumberFormat, type Separators } from "@/lib/chart/types";
import { cn } from "@/lib/utils";
import { Field, Pick, Section, Segments, SwitchRow } from "./controls";

interface StylePanelProps {
  spec: ChartSpec;
  onSpec: (patch: Partial<ChartSpec>) => void;
  /** The unit found in the data, shown as the placeholder for prefix and suffix. */
  detectedUnit: { prefix: string; suffix: string };
}

function Swatches({ palette }: { palette: Palette }) {
  if (palette.kind === "categorical") {
    return (
      <span className="flex h-4 overflow-hidden rounded">
        {palette.colors.slice(0, 8).map((c) => (
          <span key={c} className="w-3.5" style={{ background: c }} />
        ))}
      </span>
    );
  }
  const stops = Array.from({ length: 9 }, (_, i) => rampColor(palette.colors, i / 8));
  return <span className="block h-4 w-28 rounded" style={{ background: `linear-gradient(to right, ${stops.join(",")})` }} />;
}

const KIND_LABEL = { categorical: "Categorical: for separate series", sequential: "Sequential: low to high", diverging: "Diverging: either side of a middle" } as const;

export function StylePanel({ spec, onSpec, detectedUnit }: StylePanelProps) {
  const id = useId();
  const exampleNumber = (value: number, compact = false) =>
    formatValue(value, { ...spec.number, decimals: "auto" }, { decimals: 0, compact });
  const setNumber = (patch: Partial<NumberFormat>) => onSpec({ number: { ...spec.number, ...patch } });
  const combo = spec.type === "combo" && spec.secondAxis;
  const hasAxes = spec.type !== "pie" && spec.type !== "donut" && spec.type !== "heatmap";

  return (
    <div>
      <Section title="Text">
        <Field label="Title" htmlFor={`${id}-title`} hint="Say what the chart shows, not just what it measures.">
          <Textarea dir="auto" id={`${id}-title`} rows={2} className="min-h-0 resize-none text-[13px]" value={spec.title} onChange={(e) => onSpec({ title: e.target.value })} />
        </Field>
        <Field label="Subtitle" htmlFor={`${id}-subtitle`}>
          <Textarea dir="auto" id={`${id}-subtitle`} rows={2} className="min-h-0 resize-none text-[13px]" value={spec.subtitle} onChange={(e) => onSpec({ subtitle: e.target.value })} />
        </Field>
        <Field label="Source note" htmlFor={`${id}-source`}>
          <Input dir="auto" id={`${id}-source`} className="h-8 text-[13px]" value={spec.source} placeholder="Source: …" onChange={(e) => onSpec({ source: e.target.value })} />
        </Field>
        {hasAxes && (
          <div className="grid grid-cols-2 gap-2">
            <Field label="X axis title" htmlFor={`${id}-x`}>
              <Input dir="auto" id={`${id}-x`} className="h-8 text-[13px]" value={spec.xTitle} onChange={(e) => onSpec({ xTitle: e.target.value })} />
            </Field>
            <Field label="Y axis title" htmlFor={`${id}-y`}>
              <Input dir="auto" id={`${id}-y`} className="h-8 text-[13px]" value={spec.yTitle} onChange={(e) => onSpec({ yTitle: e.target.value })} />
            </Field>
            {combo && (
              <Field label="Right axis title" htmlFor={`${id}-y2`} className="col-span-2">
                <Input dir="auto" id={`${id}-y2`} className="h-8 text-[13px]" value={spec.y2Title} placeholder="Defaults to the line names" onChange={(e) => onSpec({ y2Title: e.target.value })} />
              </Field>
            )}
          </div>
        )}
      </Section>

      <Section title="Canvas">
        <Field label="Size">
          <Pick
            label="Canvas size"
            value={spec.sizePreset}
            options={SIZE_PRESETS.map((p) => ({ value: p.id, label: `${p.label} (${p.hint})` }))}
            onChange={(v) => {
              const preset = SIZE_PRESETS.find((p) => p.id === v);
              if (!preset) return;
              onSpec(v === "custom" ? { sizePreset: v } : { sizePreset: v, width: preset.width, height: preset.height });
            }}
          />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Width (px)" htmlFor={`${id}-w`}>
            <Input
              id={`${id}-w`}
              type="number"
              min={200}
              max={4000}
              step={10}
              className="h-8 text-[13px]"
              value={spec.width}
              onChange={(e) => onSpec({ width: Math.max(0, Math.min(4000, Math.round(Number(e.target.value) || 0))), sizePreset: "custom" })}
            />
          </Field>
          <Field label="Height (px)" htmlFor={`${id}-h`}>
            <Input
              id={`${id}-h`}
              type="number"
              min={150}
              max={4000}
              step={10}
              className="h-8 text-[13px]"
              value={spec.height}
              onChange={(e) => onSpec({ height: Math.max(0, Math.min(4000, Math.round(Number(e.target.value) || 0))), sizePreset: "custom" })}
            />
          </Field>
        </div>
        <Field label="Chart theme">
          <Segments
            label="Chart theme"
            value={spec.theme}
            options={[
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
            onChange={(theme) => onSpec({ theme })}
          />
        </Field>
        <SwitchRow label="Transparent background" hint="For placing the chart on a coloured slide or page." checked={spec.transparent} onChange={(transparent) => onSpec({ transparent })} />
      </Section>

      <Section title="Typography">
        <Field label="Font" hint="System fonts, so the SVG looks the same when opened elsewhere.">
          <Pick label="Font" value={spec.font} options={(Object.keys(FONTS) as FontId[]).map((f) => ({ value: f, label: FONTS[f].label }))} onChange={(font) => onSpec({ font })} />
        </Field>
        <Field label={`Text size: ${Math.round(spec.textScale * 100)}%`}>
          <Slider aria-label="Text size" min={70} max={150} step={5} value={[Math.round(spec.textScale * 100)]} onValueChange={([v]) => onSpec({ textScale: v / 100 })} />
        </Field>
      </Section>

      <Section
        title="Colours"
        action={
          Object.keys(spec.colors).length > 0 ? (
            <Button size="xs" variant="ghost" onClick={() => onSpec({ colors: {} })}>
              <RotateCcw /> Reset series colours
            </Button>
          ) : undefined
        }
      >
        <div role="radiogroup" aria-label="Palette" className="space-y-3">
          {(["categorical", "sequential", "diverging"] as const).map((kind) => (
            <div key={kind} className="space-y-1">
              <p className="text-xs text-muted-foreground">{KIND_LABEL[kind]}</p>
              <div className="grid grid-cols-2 gap-1.5">
                {PALETTES.filter((p) => p.kind === kind).map((p) => {
                  const active = p.id === spec.palette;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      title={p.note}
                      onClick={() => onSpec({ palette: p.id, colors: {} })}
                      className={cn(
                        "flex flex-col gap-1 rounded-lg border px-2 py-1.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                        active ? "border-brand bg-brand-soft" : "hover:bg-muted",
                      )}
                    >
                      <span className="flex items-center justify-between text-xs font-medium">
                        {p.name}
                        {active && <Check className="size-3.5 text-brand" />}
                      </span>
                      <Swatches palette={p} />
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Set a single series colour on the Chart tab.</p>
      </Section>

      <Section title="Numbers">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Decimals">
            <Pick
              label="Decimals"
              value={String(spec.number.decimals)}
              options={[
                { value: "auto", label: "Automatic" },
                { value: "0", label: "0" },
                { value: "1", label: "1" },
                { value: "2", label: "2" },
                { value: "3", label: "3" },
              ]}
              onChange={(v) => setNumber({ decimals: v === "auto" ? "auto" : Number(v) })}
            />
          </Field>
          <Field label="Separators">
            <Pick<Separators>
              label="Thousands and decimal separators"
              value={spec.number.separators}
              options={[
                { value: "1,234.5", label: "1,234.5" },
                { value: "1.234,5", label: "1.234,5" },
                { value: "1 234,5", label: "1 234,5" },
                { value: "1234.5", label: "1234.5" },
              ]}
              onChange={(separators) => setNumber({ separators })}
            />
          </Field>
          <Field label="Prefix" htmlFor={`${id}-prefix`}>
            <Input dir="auto" id={`${id}-prefix`} className="h-8 text-[13px]" value={spec.number.prefix} placeholder={detectedUnit.prefix ? t("From data: {unit}", { unit: detectedUnit.prefix.trim() }) : "$"} onChange={(e) => setNumber({ prefix: e.target.value })} />
          </Field>
          <Field label="Suffix" htmlFor={`${id}-suffix`}>
            <Input dir="auto" id={`${id}-suffix`} className="h-8 text-[13px]" value={spec.number.suffix} placeholder={detectedUnit.suffix ? t("From data: {unit}", { unit: detectedUnit.suffix.trim() }) : "%"} onChange={(e) => setNumber({ suffix: e.target.value })} />
          </Field>
        </div>
        <Field label="Shorten large numbers" hint={t("{full} becomes {short}. Automatic shortens axis labels from {threshold} and keeps data labels in full.", {
          full: exampleNumber(1200000), short: exampleNumber(1200000, true), threshold: exampleNumber(10000),
        })}>
          <Segments
            label="Shorten large numbers"
            value={spec.number.compact}
            options={[
              { value: "auto", label: "Automatic" },
              { value: "on", label: "Always" },
              { value: "off", label: "Never" },
            ]}
            onChange={(compact) => setNumber({ compact })}
          />
        </Field>
      </Section>

      <Section title="Layout">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Gridlines">
            <Pick
              label="Gridlines"
              value={spec.grid}
              options={[
                { value: "auto", label: "Automatic" },
                { value: "horizontal", label: "Horizontal" },
                { value: "vertical", label: "Vertical" },
                { value: "both", label: "Both" },
                { value: "none", label: "None" },
              ]}
              onChange={(grid) => onSpec({ grid })}
            />
          </Field>
          <Field label="Legend">
            <Pick
              label="Legend position"
              value={spec.legend}
              options={[
                { value: "auto", label: "Automatic" },
                { value: "top", label: "Top" },
                { value: "bottom", label: "Bottom" },
                { value: "right", label: "Right" },
                { value: "none", label: "Hidden" },
              ]}
              onChange={(legend) => onSpec({ legend })}
            />
          </Field>
        </div>
        <Field label="Data labels" hint="Automatic labels values where there is room, and names lines at their ends instead of using a legend.">
          <Segments
            label="Data labels"
            value={spec.labels}
            options={[
              { value: "auto", label: "Automatic" },
              { value: "on", label: "Show" },
              { value: "off", label: "Hide" },
            ]}
            onChange={(labels) => onSpec({ labels })}
          />
        </Field>
      </Section>
    </div>
  );
}
