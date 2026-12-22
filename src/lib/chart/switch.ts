import { sameThingTwice } from "./calendar";
import { comparable } from "./shape";
import { SINGLE_SERIES, type ChartSpec, type ChartType, type Column, type Dataset } from "./types";

const isXY = (type: ChartType) => type === "scatter" || type === "bubble";

/** The settings another kind of chart needs, so that switching always leads to something sensible. */
export function switchType(spec: ChartSpec, ds: Dataset, next: ChartType): Partial<ChartSpec> {
  const numeric = ds.columns.filter((c) => c.type === "number");
  const xCol = spec.x !== null ? (ds.columns[spec.x] ?? null) : null;
  const chosen = spec.series.filter((i) => ds.columns[i]?.type === "number" && i !== spec.x);
  const patch: Partial<ChartSpec> = { type: next };
  let picked = chosen;
  const nextXY = isXY(next);
  // Leaving a scatter: go back to the name column as categories and plot the old x as a series again.
  if (isXY(spec.type) && !nextXY && xCol?.type === "number" && spec.label !== null && ds.columns[spec.label]) {
    picked = [xCol.index, ...chosen].filter((i) => i !== spec.label).sort((a, b) => a - b);
    patch.x = spec.label;
    patch.series = picked;
  }
  // A pie shows the first of the chosen columns and leaves the others chosen, so that switching back brings them back.
  if (SINGLE_SERIES.includes(spec.type) && !SINGLE_SERIES.includes(next) && picked.length > 1) {
    picked = [...picked].sort((a, b) => a - b);
    patch.series = picked;
  }
  // Scatter needs a numeric x.
  if (nextXY && xCol?.type === "text" && numeric.length >= 2) {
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
  const size = patch.size ?? spec.size;
  if (next === "bubble" && size !== null && (patch.series ?? chosen).includes(size)) patch.series = (patch.series ?? chosen).filter((i) => i !== size);

  // These need company: one column alone gives them nothing to compare.
  if (["slope", "multiples", "heatmap", "combo"].includes(next) && picked.length < 2) {
    const first = numeric.find((c) => c.index === picked[0]);
    const x = patch.x ?? spec.x;
    const others = numeric.filter((c) => c.index !== x && c.index !== first?.index);
    if (first && others.length > 0) {
      const like = others.filter((c) => comparable(first, c));
      let more: Column[];
      if (next === "slope") more = [others.find((c) => sameThingTwice(first.name, c.name)) ?? like[0] ?? others[0]];
      else if (next === "combo") more = [others.find((c) => c.suffix !== first.suffix || c.prefix !== first.prefix) ?? others[0]];
      else more = (like.length > 0 ? like : others).slice(0, 11);
      patch.series = [first, ...more].map((c) => c.index).sort((a, b) => a - b);
      if (next === "combo") patch.lineSeries = [more[0].index];
    }
  }
  // Minutes and decisions on one scale would leave one of them flat on the floor.
  if (next === "multiples") {
    const shown = (patch.series ?? spec.series).map((i) => ds.columns[i]).filter((c) => c?.type === "number");
    patch.sameScale = shown.every((c) => comparable(shown[0], c));
  }
  return patch;
}
