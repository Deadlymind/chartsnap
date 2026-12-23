import { heatStops, inkOn, rampColor } from "../palettes";
import { extent } from "../stats";
import { el, truncate, type SvgNode } from "../svg";
import { annotate } from "./annotate";
import { addHit, fmtData, fmtFull, inFocus, inFull, label, layer, printed, sharedUnit, unitOf, NO_UNIT, type Ctx, type Prepared } from "./context";
import { frame } from "./frame";
import { namedRows, r2, type Rect } from "./shapes";

/** A table whose cells are coloured by their value. */
export function drawHeatmap(c: Ctx, P: Prepared): void {
  const { spec, fs } = c;
  const n = P.categories.length;
  const k = P.series.length;
  const names = printed(P);
  const heat = heatStops(spec);
  // On dark paper the ramp turns round, so that the highest values stand out from it there as well.
  const night = heat.diverging ? heat.stops.map((s) => (s === "#eaeaea" ? "#33475a" : s)) : [...heat.stops].reverse();
  const stops = spec.theme === "dark" ? night : heat.stops;
  /** On the site's own pages a chart follows the theme of the page. A browser that cannot choose takes the light colour. */
  const both = (part: "fill" | "stop-color", day: string, dark: string) => (spec.theme === "page" ? `${part}:light-dark(${day},${dark})` : undefined);

  const all = P.series.flatMap((s) => s.values);
  const some = all.some((v) => v !== null);
  const [min, max] = some ? extent(all) : [0, 1];
  const centre = min < 0 && max > 0 ? 0 : (min + max) / 2;
  const reach = Math.max(max - centre, centre - min) || 1;
  const position = (v: number) => (heat.diverging ? 0.5 + (v - centre) / (2 * reach) : max === min ? 0.6 : (v - min) / (max - min));
  const lowT = heat.diverging ? position(min) : 0;
  const highT = heat.diverging ? position(max) : 1;

  const fr = frame(c, { items: [], pos: "none" });
  const plot: Rect = { ...fr.plot };
  const showScale = spec.legend !== "none" && some;
  const scaleH = showScale ? fs * 2.6 : 0;
  const rowW = Math.min(names.reduce((most, name) => Math.max(most, c.measure(name, fs)), 0), c.W * 0.26);
  const gridX = plot.x + rowW + fs * 0.9;
  const gridW = Math.max(20, plot.x + plot.w - gridX);
  const cellW = gridW / k;
  // Names that do not fit side by side stand upright over their columns.
  const widest = P.series.reduce((most, s) => Math.max(most, c.measure(s.name, fs, 700)), 0);
  const upright = widest > cellW - fs * 0.3 && cellW >= fs * 1.15;
  const headH = upright ? Math.min(widest, plot.h * 0.34) + fs * 1.1 : fs * 1.8;
  const cellH = Math.min((plot.h - headH - scaleH) / Math.max(1, n), c.base * 5.4);
  const gridY = plot.y + headH;
  const gap = c.hair * 2;
  const units = P.series.map((s) => unitOf(c, s.col));
  const shared = units.every((u) => u.prefix === units[0].prefix && u.suffix === units[0].suffix) ? sharedUnit(c, P.series.map((s) => s.col)) : null;
  const left = spec.axisLabels === "on";
  const radius = spec.round ? c.base * 0.2 : undefined;
  c.plot = { x: gridX, y: gridY, w: gridW, h: cellH * n };

  const marks: SvgNode[] = [];
  const axes: SvgNode[] = [];
  const words: SvgNode[] = [];
  const rings: SvgNode[] = [];
  P.series.forEach((s, j) => {
    const hot = !!c.spot && c.spot.series.includes(s.col.index);
    const weight = hot ? 700 : 500;
    const x = gridX + cellW * (j + 0.5);
    axes.push(
      upright
        ? label(c, truncate(s.name, headH - fs * 1.1, fs, weight, c.measure), x + fs * 0.35, gridY - fs * 0.6, { weight, fill: c.ink.ink, rotate: -90 })
        : label(c, truncate(s.name, cellW - fs * 0.3, fs, weight, c.measure), x, plot.y + fs * 1.1, { anchor: "middle", weight, fill: c.ink.ink }),
    );
  });
  const every = Math.max(1, Math.ceil((fs * 1.15) / cellH));
  for (const i of namedRows(n, every, (i) => !!c.spot?.keys?.has(P.ids[i]))) {
    const hot = !!c.spot?.keys?.has(P.ids[i]);
    axes.push(label(c, truncate(names[i], rowW, fs, hot ? 700 : 400, c.measure), left ? plot.x : gridX - fs * 0.8, gridY + cellH * (i + 0.5) + fs * 0.35, { anchor: left ? "start" : "end", weight: hot ? 700 : 400, fill: c.ink.ink }));
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < k; j++) {
      const s = P.series[j];
      const v = s.values[i];
      const x = gridX + cellW * j + gap / 2;
      const y = gridY + cellH * i + gap / 2;
      const w = Math.max(1, cellW - gap);
      const h = Math.max(1, cellH - gap);
      const hit = addHit(c, { title: inFull(P, i), rows: [{ label: s.name, value: fmtFull(c, v, s.col) }] });
      if (v === null) {
        marks.push(el("rect", { x, y, width: w, height: h, rx: radius, fill: c.ink.grid, "fill-opacity": 0.5, "data-h": hit }));
        continue;
      }
      const fill = rampColor(stops, position(v));
      const dark = rampColor(night, position(v));
      marks.push(el("rect", { x, y, width: w, height: h, rx: radius, fill, style: both("fill", fill, dark), "data-h": hit }));
      c.marks.push({ key: `${s.col.index}:${P.rows[i]}`, col: s.col.index, row: P.rows[i], fill, shape: { kind: "box", x, y, w, h }, tip: { x: x + w / 2, y: y + h / 2 } });
      // Colour already means the value here, so the cell in focus gets a frame.
      if (c.spot?.keys && inFocus(c, s.col.index, P.ids[i])) {
        rings.push(el("rect", { x: x - gap / 2, y: y - gap / 2, width: w + gap, height: h + gap, fill: "none", stroke: c.ink.ink, "stroke-width": c.hair * 3 }));
      }
      const text = fmtData(c, v, s.col, shared ?? unitOf(c, s.col));
      if (spec.labels !== "off" && h >= fs * 1.25 && c.measure(text, fs * 0.95, 600) <= w - fs * 0.3) {
        words.push(label(c, text, x + w / 2, y + h / 2 + fs * 0.33, { anchor: "middle", size: fs * 0.95, weight: 600, fill: inkOn(fill), style: both("fill", inkOn(fill), inkOn(dark)) }));
      }
    }
  }

  const extra: SvgNode[] = [];
  if (showScale) {
    const steps = 8;
    const along = (ramp: string[]) => Array.from({ length: steps + 1 }, (_, i) => rampColor(ramp, lowT + ((highT - lowT) * i) / steps));
    const colors = along(stops);
    const dark = along(night);
    // Several charts can stand on one page. Equal names then mean equal ramps.
    const id = `ramp-${colors[0].slice(1)}-${colors[steps / 2].slice(1)}-${colors[steps].slice(1)}`;
    const barW = Math.min(gridW * 0.4, c.base * 15);
    const y = gridY + cellH * n + fs * 1.2;
    const colOf = (v: number) => (P.series.find((s) => s.values.includes(v)) ?? P.series[0]).col;
    const lowText = fmtData(c, min, colOf(min), shared ?? NO_UNIT);
    const highText = fmtData(c, max, colOf(max), shared ?? NO_UNIT);
    const x = gridX + c.measure(lowText, fs) + fs * 0.6;
    extra.push(
      el("defs", {}, [el("linearGradient", { id, x1: 0, y1: 0, x2: 1, y2: 0 }, colors.map((color, i) => el("stop", { offset: r2(i / steps), "stop-color": color, style: both("stop-color", color, dark[i]) })))]),
      label(c, lowText, gridX, y + fs * 0.75),
      el("rect", { x, y, width: barW, height: fs * 0.8, rx: spec.round ? fs * 0.2 : undefined, fill: `url(#${id})` }),
      label(c, highText, x + barW + fs * 0.6, y + fs * 0.75),
    );
  }

  const notes = annotate(c, { plot: c.plot });
  c.out.push(layer("frame", fr.nodes), layer("grid", axes), layer("marks", marks), layer("words", [...rings, ...words, ...extra, ...notes.over]));
}
