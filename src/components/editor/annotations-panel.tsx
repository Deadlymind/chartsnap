"use client";

import { t } from "@/i18n";
import { annotationLabel } from "@/lib/chart/presentation";

import { useId } from "react";
import { Highlighter, Minus, RectangleHorizontal, StickyNote, Target, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { uid, type Annotation, type ChartSpec, type Dataset } from "@/lib/chart/types";
import { Field, Pick, Section, Segments } from "./controls";

interface AnnotationsPanelProps {
  spec: ChartSpec;
  ds: Dataset;
  onSpec: (patch: Partial<ChartSpec>) => void;
}

const TITLES: Record<Annotation["kind"], string> = { line: "Reference line", range: "Highlighted range", point: "Highlighted point", note: "Text note" };

export function AnnotationsPanel({ spec, ds, onSpec }: AnnotationsPanelProps) {
  const id = useId();
  const type = spec.type;
  const plain = type === "pie" || type === "donut" || type === "heatmap";
  const numericX = type === "scatter" || type === "bubble" || type === "histogram";
  const xCol = spec.x !== null ? ds.columns[spec.x] : null;
  const nameCol = numericX ? (spec.label !== null ? ds.columns[spec.label] : null) : xCol;
  const keys = nameCol?.keys ?? nameCol?.raw ?? Array.from({ length: ds.rowCount }, (_, i) => String(i + 1));
  const categories = [...new Set(keys.filter((v) => v.trim() !== ""))].slice(0, 300);
  const choices = categories.map((c) => ({ value: c, label: nameCol?.raw[keys.indexOf(c)] ?? c, literal: true }));
  const series = spec.series.map((i) => ds.columns[i]).filter(Boolean);
  const horizontal = type === "bar";
  const valueAxis = horizontal ? "Value (horizontal)" : "Value (vertical)";
  const xAxis = numericX ? "X axis (number)" : horizontal ? "Category (row)" : "Category";

  const add = (a: Annotation) => onSpec({ annotations: [...spec.annotations, a] });
  const set = (target: Annotation, patch: Partial<Annotation>) => onSpec({ annotations: spec.annotations.map((a) => (a.id === target.id ? ({ ...a, ...patch } as Annotation) : a)) });
  const remove = (target: Annotation) => onSpec({ annotations: spec.annotations.filter((a) => a.id !== target.id) });

  /** A category picker, or a number box when the x axis is numeric. */
  const position = (label: string, value: string, onChange: (v: string) => void, key: string) =>
    numericX ? (
      <Field label={label} htmlFor={key}>
        <Input id={key} className="h-8 text-[13px]" inputMode="decimal" value={value} placeholder="Number" onChange={(e) => onChange(e.target.value)} />
      </Field>
    ) : (
      <Field label={label}>
        <Pick label={label} value={categories.includes(value) ? value : "__none"} options={[{ value: "__none", label: "Choose…" }, ...choices]} onChange={(v) => onChange(v === "__none" ? "" : v)} />
      </Field>
    );

  return (
    <div>
      <Section title="Add an annotation">
        <div className="grid grid-cols-2 gap-2 [&>button]:h-auto [&>button]:min-h-8 [&>button]:whitespace-normal [&>button]:[overflow-wrap:anywhere]">
          <Button size="sm" variant="outline" disabled={plain} onClick={() => add({ id: uid(), kind: "line", axis: "value", value: "", label: "Target", seeded: true })}>
            <Minus /> Reference line
          </Button>
          <Button size="sm" variant="outline" disabled={plain} onClick={() => add({ id: uid(), kind: "range", axis: numericX ? "value" : "x", from: "", to: "", label: "" })}>
            <RectangleHorizontal /> Range
          </Button>
          <Button size="sm" variant="outline" disabled={plain || type === "histogram"} onClick={() => add({ id: uid(), kind: "point", category: "", series: series[0]?.index ?? 0, label: "" })}>
            <Target /> Highlight point
          </Button>
          <Button size="sm" variant="outline" onClick={() => add({ id: uid(), kind: "note", text: "Note", seeded: true, x: 5, y: 5 })}>
            <StickyNote /> Text note
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {plain ? "This chart type takes text notes. Lines, ranges and points need a chart with axes." : "Use annotations sparingly: one or two that explain the story beat a dozen that compete."}
        </p>
      </Section>

      {spec.annotations.length === 0 && (
        <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground">
          <Highlighter className="size-6" />
          Nothing yet. Add a target line, shade a period, or call out one value.
        </div>
      )}

      {spec.annotations.map((a, i) => {
        const key = `${id}-${a.id}`;
        return (
          <Section
            key={a.id}
            title={`${i + 1}. ${t(TITLES[a.kind])}`}
            action={
              <Button size="icon-xs" variant="ghost" aria-label={t(`Remove ${TITLES[a.kind].toLowerCase()} {n}`, { n: i + 1 })} onClick={() => remove(a)}>
                <Trash2 />
              </Button>
            }
          >
            {(a.kind === "line" || a.kind === "range") && (
              <Field label="Along">
                <Segments
                  label="Axis"
                  value={a.axis}
                  options={[
                    { value: "value", label: valueAxis },
                    { value: "x", label: xAxis },
                  ]}
                  onChange={(axis) => set(a, a.kind === "line" ? { axis, value: "" } : { axis, from: "", to: "" })}
                />
              </Field>
            )}
            {a.kind === "line" &&
              (a.axis === "value" ? (
                <Field label="At value" htmlFor={`${key}-v`}>
                  <Input id={`${key}-v`} className="h-8 text-[13px]" inputMode="decimal" value={a.value} placeholder="For example 100" onChange={(e) => set(a, { value: e.target.value })} />
                </Field>
              ) : (
                position("At", a.value, (value) => set(a, { value }), `${key}-v`)
              ))}
            {a.kind === "range" && (
              <div className="grid grid-cols-2 gap-2 [&>button]:h-auto [&>button]:min-h-8 [&>button]:whitespace-normal [&>button]:[overflow-wrap:anywhere]">
                {a.axis === "value" ? (
                  <>
                    <Field label="From" htmlFor={`${key}-f`}>
                      <Input id={`${key}-f`} className="h-8 text-[13px]" inputMode="decimal" value={a.from} onChange={(e) => set(a, { from: e.target.value })} />
                    </Field>
                    <Field label="To" htmlFor={`${key}-t`}>
                      <Input id={`${key}-t`} className="h-8 text-[13px]" inputMode="decimal" value={a.to} onChange={(e) => set(a, { to: e.target.value })} />
                    </Field>
                  </>
                ) : (
                  <>
                    {position("From", a.from, (from) => set(a, { from }), `${key}-f`)}
                    {position("To", a.to, (to) => set(a, { to }), `${key}-t`)}
                  </>
                )}
              </div>
            )}
            {a.kind === "point" && (
              <div className="grid grid-cols-2 gap-2 [&>button]:h-auto [&>button]:min-h-8 [&>button]:whitespace-normal [&>button]:[overflow-wrap:anywhere]">
                <Field label={numericX ? "Point" : "Category"}>
                  <Pick
                    label="Point to highlight"
                    value={categories.includes(a.category) ? a.category : "__none"}
                    options={[{ value: "__none", label: categories.length ? "Choose…" : "Set point names first" }, ...choices]}
                    onChange={(v) => set(a, { category: v === "__none" ? "" : v })}
                  />
                </Field>
                <Field label="Series">
                  <Pick label="Series" value={String(a.series)} options={series.length ? series.map((s) => ({ value: String(s.index), label: s.name, literal: true })) : [{ value: String(a.series), label: "None" }]} onChange={(v) => set(a, { series: Number(v) })} />
                </Field>
              </div>
            )}
            {a.kind !== "note" && (
              <Field label="Label" htmlFor={`${key}-l`}>
                <Input id={`${key}-l`} className="h-8 text-[13px]" dir="auto" value={annotationLabel(a)} placeholder="Optional" onChange={(e) => set(a, { label: e.target.value, seeded: false })} />
              </Field>
            )}
            {a.kind === "note" && (
              <>
                <Field label="Text" htmlFor={`${key}-x`}>
                  <Textarea id={`${key}-x`} rows={2} className="min-h-0 resize-none text-[13px]" dir="auto" value={annotationLabel(a)} onChange={(e) => set(a, { text: e.target.value, seeded: false })} />
                </Field>
                <Field label={`From the left: ${a.x}%`}>
                  <Slider aria-label="Horizontal position" min={0} max={100} step={1} value={[a.x]} onValueChange={([x]) => set(a, { x })} />
                </Field>
                <Field label={`From the top: ${a.y}%`}>
                  <Slider aria-label="Vertical position" min={0} max={100} step={1} value={[a.y]} onValueChange={([y]) => set(a, { y })} />
                </Field>
              </>
            )}
          </Section>
        );
      })}
    </div>
  );
}
