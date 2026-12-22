import { t } from "@/i18n";
import { formatValue, honestShare } from "../format";
import { seriesColors } from "../palettes";
import { el, truncate, type SvgNode } from "../svg";
import { annotate } from "./annotate";
import { addHit, fmtData, fmtFull, label, layer, type Ctx, type Prepared } from "./context";
import { SIDE_LEGEND, emptyState, frame, type LegendItem } from "./frame";
import { r2 } from "./shapes";

function percentText(c: Ctx, share: number): string {
  const { pct, decimals } = honestShare(share, share >= 10 || Math.abs(share - Math.round(share)) < 0.05 ? 0 : 1);
  return formatValue(pct, { ...c.spec.number, decimals: "auto" }, { decimals, compact: false, suffix: "%" });
}

interface Slice {
  name: string;
  /** Place of the row in the data, or -1 for the slice that collects the small ones. */
  row: number;
  value: number;
}

/** Pie and donut: the parts of one whole, clockwise from the top. */
export function drawPie(c: Ctx, P: Prepared): void {
  const { spec, fs } = c;
  const series = P.series[0];
  const donut = spec.type === "donut";
  const { col } = series;

  let slices: Slice[] = P.categories.map((name, i) => ({ name, row: P.rows[i], value: series.values[i] ?? 0 })).filter((s) => s.value > 0);
  if (slices.length === 0) {
    emptyState(c, t('A pie needs positive numbers, and "{name}" has none.', { name: series.name }));
    return;
  }
  if (slices.length < P.categories.length) c.warnings.push(t("Pie charts only show positive values: empty, zero and negative rows were left out."));
  // Colours follow the rows of the data, so sorting the slices does not repaint them.
  const known = slices.map((s) => s.row).sort((a, b) => a - b);
  if (slices.length > 9) {
    const keep = new Set([...slices].sort((a, b) => b.value - a.value).slice(0, 8));
    const rest = slices.filter((s) => !keep.has(s));
    slices = [...slices.filter((s) => keep.has(s)), { name: t("Other"), row: -1, value: rest.reduce((sum, s) => sum + s.value, 0) }];
    c.warnings.push(t('The {count} smallest slices were combined into "Other". A bar chart shows many categories more clearly.', { count: rest.length }));
  }
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const few = slices.length <= 8 ? known : slices.filter((s) => s.row >= 0).map((s) => s.row).sort((a, b) => a - b);
  const palette = seriesColors(spec, Math.max(1, few.length));
  const keys = c.spot?.keys ?? null;
  const colors = slices.map((s, i) => {
    if (keys) return keys.has(s.name) ? c.accent : c.quiet;
    return s.row < 0 ? c.quiet : palette[spec.steady ? few.indexOf(s.row) : i];
  });
  const pcts = slices.map((s) => (s.value / total) * 100);

  const pctTexts = pcts.map((p) => percentText(c, p));
  const lay = (labelsOn: boolean) => {
    const items: LegendItem[] = slices.map((s, i) => ({ label: labelsOn ? s.name : `${s.name}  ${pctTexts[i]}`, color: colors[i], shape: "square", strong: !!keys?.has(s.name) }));
    // Beside the circle only when no name has to be cut for it.
    const fits = c.W > c.H * 1.15 && items.every((item) => c.measure(item.label, fs, item.strong ? 700 : 400) <= (c.W - c.pad * 2) * SIDE_LEGEND);
    const pos = spec.legend === "auto" ? (labelsOn ? "none" : fits ? "right" : "bottom") : spec.legend;
    const fr = frame(c, { items, pos });
    const { plot } = fr;
    const widths = slices.map((s, i) => Math.min(c.measure(s.name, fs, 600), plot.w * 0.26) + c.measure(` ${pctTexts[i]}`, fs));
    const radius = labelsOn ? Math.min(plot.w / 2 - Math.max(...widths) - fs * 2, plot.h / 2 - fs * 1.6) : Math.min(plot.w, plot.h) / 2 - fs * 0.3;
    return { labelsOn, fr, plot, radius, roomy: radius > Math.min(plot.w, plot.h) * 0.3 };
  };
  // Where the names would squeeze the circle, they move into a legend with the shares behind them.
  const beside = lay(spec.labels !== "off");
  const { labelsOn, fr, plot, radius } = beside.roomy || spec.labels !== "auto" ? beside : lay(false);
  const R = Math.max(radius, Math.min(plot.w, plot.h) * 0.2);
  const inner = donut ? R * 0.6 : 0;
  const cx = plot.x + plot.w / 2;
  const cy = plot.y + plot.h / 2;
  c.plot = plot;

  const marks: SvgNode[] = [];
  const words: SvgNode[] = [];
  const padAngle = slices.length > 1 ? (c.hair * 1.4) / R : 0;
  const at = (angle: number, radius: number) => ({ x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius });
  let angle = -Math.PI / 2;
  const mids: number[] = [];
  slices.forEach((s, i) => {
    const sweep = (s.value / total) * Math.PI * 2;
    const a0 = angle + Math.min(padAngle, sweep / 4);
    const a1 = angle + sweep - Math.min(padAngle, sweep / 4);
    mids.push(angle + sweep / 2);
    angle += sweep;
    const hit = addHit(c, {
      title: s.name,
      rows: [
        { label: series.name, value: fmtFull(c, s.value, col), color: colors[i] },
        { label: t("Share"), value: pctTexts[i] },
      ],
    });
    c.marks.push({ key: `${col.index}:${s.row}`, col: col.index, row: s.row, fill: colors[i], shape: { kind: "slice", x: cx, y: cy, r0: inner, r1: R, a0, a1 }, tip: at((a0 + a1) / 2, R) });
    if (slices.length === 1) {
      marks.push(
        donut
          ? el("circle", { cx, cy, r: (R + inner) / 2, fill: "none", stroke: colors[i], "stroke-width": R - inner, "data-h": hit })
          : el("circle", { cx, cy, r: R, fill: colors[i], "data-h": hit }),
      );
      return;
    }
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p0 = at(a0, R);
    const p1 = at(a1, R);
    let d = `M${r2(p0.x)} ${r2(p0.y)}A${r2(R)} ${r2(R)} 0 ${large} 1 ${r2(p1.x)} ${r2(p1.y)}`;
    if (donut) {
      const q1 = at(a1, inner);
      const q0 = at(a0, inner);
      d += `L${r2(q1.x)} ${r2(q1.y)}A${r2(inner)} ${r2(inner)} 0 ${large} 0 ${r2(q0.x)} ${r2(q0.y)}Z`;
    } else d += `L${r2(cx)} ${r2(cy)}Z`;
    marks.push(el("path", { d, fill: colors[i], "data-h": hit }));
  });

  if (labelsOn) {
    const shown = slices.map((_, i) => i).filter((i) => spec.labels === "on" || pcts[i] >= 2.5 || slices.length <= 6);
    for (const side of [1, -1]) {
      const group = shown.filter((i) => (Math.cos(mids[i]) >= 0 ? 1 : -1) === side).sort((a, b) => Math.sin(mids[a]) - Math.sin(mids[b]));
      const ys = group.map((i) => cy + Math.sin(mids[i]) * (R + fs * 1.1));
      const gap = fs * 1.3;
      for (let k = 1; k < ys.length; k++) ys[k] = Math.max(ys[k], ys[k - 1] + gap);
      const floor = plot.y + plot.h - fs * 0.4;
      for (let k = ys.length - 1; k >= 0; k--) ys[k] = Math.min(ys[k], floor - (ys.length - 1 - k) * gap);
      group.forEach((i, k) => {
        const y = ys[k];
        const edge = at(mids[i], R + fs * 0.25);
        const clear = Math.sqrt(Math.max(0, Math.pow(R + fs * 0.9, 2) - Math.pow(y - cy, 2)));
        const x = cx + side * Math.max(Math.abs(Math.cos(mids[i])) * (R + fs * 1.1), clear);
        words.push(el("path", { d: `M${r2(edge.x)} ${r2(edge.y)}L${r2(x)} ${r2(y)}`, fill: "none", stroke: c.ink.axis, "stroke-width": c.hair }));
        const tx = x + side * fs * 0.35;
        const near = !keys || keys.has(slices[i].name);
        const weight = near ? 600 : 400;
        const pctW = c.measure(pctTexts[i], fs, weight);
        const space = c.measure(" ", fs) + fs * 0.15;
        const room = (side === 1 ? c.W - c.pad * 0.5 - tx : tx - c.pad * 0.5) - pctW - space;
        const name = truncate(slices[i].name, room, fs, weight, c.measure);
        const nameW = c.measure(name, fs, weight);
        const ink = { weight, fill: near ? c.ink.ink : c.ink.ink2 };
        if (side === 1) {
          words.push(label(c, name, tx, y + fs * 0.35, ink));
          words.push(label(c, pctTexts[i], tx + nameW + space, y + fs * 0.35, near && keys ? ink : {}));
        } else {
          words.push(label(c, pctTexts[i], tx, y + fs * 0.35, { anchor: "end", ...(near && keys ? ink : {}) }));
          words.push(label(c, name, tx - pctW - space, y + fs * 0.35, { anchor: "end", ...ink }));
        }
      });
    }
  }

  if (donut) {
    const text = fmtData(c, total, col);
    const weight = Math.max(700, spec.titleWeight);
    let size = c.base * 1.9;
    const w = c.measure(text, size, weight);
    if (w > inner * 1.55) size *= (inner * 1.55) / w;
    words.push(label(c, text, cx, cy + size * 0.2, { anchor: "middle", size, weight, fill: c.ink.ink }));
    words.push(label(c, t("Total"), cx, cy + size * 0.2 + fs * 1.35, { anchor: "middle" }));
  }

  const notes = annotate(c, { plot });
  c.out.push(layer("frame", fr.nodes), layer("marks", marks), layer("words", [...words, ...notes.over]));
}
