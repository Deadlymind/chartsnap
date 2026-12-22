"use client";
import { ChartNoAxesCombined, Minus, RectangleHorizontal, StickyNote, Target, Trash2, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { t } from "@/i18n";
import { keyOf } from "@/lib/chart/findings/speak";
import { freeSpot } from "@/lib/chart/pick";
import { annotationLabel } from "@/lib/chart/presentation";
import { NUMERIC_X, uid, type Annotation, type ChartType } from "@/lib/chart/types";
import { Choice, Select, Text, type Option } from "../../ui/fields";
import { Slider } from "../../ui/Slider";
import { useWork } from "../work";

type Kind = Annotation["kind"];
const KINDS: { kind: Kind; name: string; add: string; icon: LucideIcon }[] = [
  { kind: "line", name: "Reference line", add: "Line", icon: Minus },
  { kind: "range", name: "Highlighted range", add: "Range", icon: RectangleHorizontal },
  { kind: "point", name: "Highlighted point", add: "Point", icon: Target },
  { kind: "mean", name: "Average", add: "Average", icon: ChartNoAxesCombined },
  { kind: "note", name: "Text note", add: "Text", icon: StickyNote },
];
const ALL: Kind[] = KINDS.map((one) => one.kind);
/** What each kind of chart can carry. */
const TAKES: Record<ChartType, Kind[]> = {
  column: ALL,
  bar: ALL,
  line: ALL,
  area: ALL,
  combo: ALL,
  scatter: ["line", "range", "point", "note"],
  bubble: ["line", "range", "point", "note"],
  waterfall: ["line", "range", "point", "note"],
  histogram: ["line", "range", "note"],
  slope: ["line", "note"],
  pie: ["note"],
  donut: ["note"],
  heatmap: ["note"],
  multiples: ["note"],
};
/** Categories offered in a list. More than this and nobody finds theirs. */
const MOST = 400;

/** Lines, ranges, points and words on the chart. */
export function NotesPanel({ open }: { open: { id: string } | null }) {
  const { ds, spec, scene, set } = useWork();
  const { type, annotations } = spec;
  const list = useRef<HTMLUListElement>(null);
  const takes = TAKES[type];
  const numericX = NUMERIC_X.includes(type) && (spec.x === null || ds.columns[spec.x]?.type !== "text");
  const column = numericX ? spec.label : spec.x;
  const names = column === null ? null : (ds.columns[column] ?? null);
  const choices = useMemo(() => {
    const seen = new Map<string, string>();
    for (let row = 0; row < ds.rowCount && seen.size < MOST; row++) {
      const key = keyOf(names, row);
      if (key.trim() && !seen.has(key)) seen.set(key, names?.raw[row] ?? key);
    }
    return [...seen].map(([value, label]): Option<string> => ({ value, label, own: true }));
  }, [ds, names]);
  const series = spec.series.flatMap((i) => (ds.columns[i] ? [{ value: String(i), label: ds.columns[i].name, own: true }] : []));
  const first = spec.series[0] ?? 0;

  // A note that was pressed on the chart is ready to be written here.
  useEffect(() => {
    if (!open) return;
    const field = list.current?.querySelector<HTMLElement>(`[data-note="${open.id}"] :is(textarea, input:not([type="radio"]))`);
    field?.focus();
    field?.scrollIntoView({ block: "nearest" });
  }, [open]);

  const add = (kind: Kind) => {
    const id = uid();
    const [from, to] = [choices[0]?.value ?? "", choices.at(-1)?.value ?? ""];
    const made: Record<Kind, () => Annotation> = {
      line: () => ({ id, kind, axis: "value", value: "", label: "Target", seeded: true }) as Annotation,
      range: () => ({ id, kind, axis: numericX ? "value" : "x", from: "", to: "", label: "" }) as Annotation,
      point: () => ({ id, kind, category: "", series: first, label: "" }) as Annotation,
      mean: () => ({ id, kind, from, to, series: first, label: "Average", seeded: true }) as Annotation,
      note: () => ({ id, kind, text: "Note", seeded: true, ...freeSpot(scene) }) as Annotation,
    };
    set({ annotations: [...annotations, made[kind]()] });
  };
  const change = (target: Annotation, patch: Record<string, string | number | boolean>, label?: string) => set({ annotations: annotations.map((a) => (a.id === target.id ? ({ ...a, ...patch } as Annotation) : a)) }, label);

  /** A place along the x axis: a name from the list, or a number where the axis has numbers. */
  const place = (label: string, a: Annotation, field: "value" | "from" | "to", value: string) =>
    numericX ? (
      <Text label={label} numeric placeholder="Number" value={value} onChange={(text) => change(a, { [field]: text }, `${field}-${a.id}`)} />
    ) : (
      <Select label={label} value={choices.some((one) => one.value === value) ? value : ""} options={[{ value: "", label: "Choose…" }, ...choices]} onChange={(next) => change(a, { [field]: next })} />
    );

  const fields = (a: Annotation) => {
    switch (a.kind) {
      case "line":
      case "range":
        return (
          <>
            {type === "slope" ? null : (
              <Choice
                label="Along"
                hideLabel
                value={a.axis}
                options={[
                  { value: "value", label: "On the value axis" },
                  { value: "x", label: numericX ? "On the X axis" : "At a category" },
                ]}
                onChange={(axis) => change(a, a.kind === "line" ? { axis, value: "" } : { axis, from: "", to: "" })}
              />
            )}
            {a.kind === "line" ? (
              a.axis === "value" ? (
                <Text label="At value" numeric placeholder="For example 100" value={a.value} onChange={(value) => change(a, { value }, `value-${a.id}`)} />
              ) : (
                place("At", a, "value", a.value)
              )
            ) : a.axis === "value" ? (
              <>
                <Text label="From" numeric value={a.from} onChange={(from) => change(a, { from }, `from-${a.id}`)} />
                <Text label="To" numeric value={a.to} onChange={(to) => change(a, { to }, `to-${a.id}`)} />
              </>
            ) : (
              <>
                {place("From", a, "from", a.from)}
                {place("To", a, "to", a.to)}
              </>
            )}
          </>
        );
      case "point":
        return (
          <Select
            label={numericX ? "Point" : "Category"}
            value={choices.some((one) => one.value === a.category) ? a.category : ""}
            options={[{ value: "", label: choices.length > 0 ? "Choose…" : "Set point names first" }, ...choices]}
            onChange={(category) => change(a, { category })}
          />
        );
      case "mean":
        return (
          <>
            {place("From", a, "from", a.from)}
            {place("To", a, "to", a.to)}
          </>
        );
      case "note":
        return (
          <>
            <Text wide rows={2} label="Text" value={annotationLabel(a)} onChange={(text) => change(a, { text, seeded: false }, `text-${a.id}`)} />
            <Slider label="From the left" min={0} max={100} step={0.5} unit="%" value={a.x} onChange={(x) => change(a, { x }, `x-${a.id}`)} />
            <Slider label="From the top" min={0} max={100} step={0.5} unit="%" value={a.y} onChange={(y) => change(a, { y }, `y-${a.id}`)} />
          </>
        );
    }
  };

  return (
    <>
      <div className="group">
        <div className="add-note" data-wide="" role="group" aria-label="Add to the chart">
          {KINDS.map(({ kind, add: word, icon: Icon }) => (
            <button key={kind} type="button" className="btn small" disabled={!takes.includes(kind)} onClick={() => add(kind)}>
              <Icon size={18} strokeWidth={2} aria-hidden="true" />
              {word}
            </button>
          ))}
        </div>
        <p className="hint">{takes.length === 1 ? "This chart type takes text notes. Lines, ranges and points need a chart with axes." : "One or two notes that explain the story beat a dozen that compete."}</p>
      </div>
      {annotations.length === 0 ? (
        <p className="nothing">Nothing yet. Add a target line, shade a period, or call out one value.</p>
      ) : (
        <ul ref={list} className="notes">
          {annotations.map((a) => {
            const known = KINDS.find((one) => one.kind === a.kind);
            const Icon = known?.icon ?? StickyNote;
            return (
              <li key={a.id} className="group" data-note={a.id}>
                <header>
                  <h3>
                    <Icon size={18} strokeWidth={2} aria-hidden="true" />
                    {known?.name}
                  </h3>
                  <button type="button" className="icon" aria-label={t("Remove: {name}", { name: annotationLabel(a) || t(known?.name ?? "Note") })} title="Remove" onClick={() => set({ annotations: annotations.filter((one) => one.id !== a.id) })}>
                    <Trash2 size={18} strokeWidth={2} aria-hidden="true" />
                  </button>
                </header>
                {fields(a)}
                {a.kind === "point" || a.kind === "mean" ? <Select label="Series" value={String(a.series)} options={series.length > 0 ? series : [{ value: String(a.series), label: "None" }]} onChange={(value) => change(a, { series: Number(value) })} /> : null}
                {a.kind === "note" ? null : <Text wide={a.kind !== "mean" && a.kind !== "line"} label="Label" placeholder="Optional" value={annotationLabel(a)} onChange={(label) => change(a, { label, seeded: false }, `label-${a.id}`)} />}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
