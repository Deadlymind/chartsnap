/** One sample for each kind of chart: the one that shows it at its best. */
import { readDoc } from "./draw";
import { datasetOf } from "./document";
import { SAMPLES, findSample, sampleDoc, type Sample } from "./samples";
import { switchType } from "./switch";
import { sampleRows, thumbnail } from "./thumb";
import { CHART_TYPES, type ChartDoc, type ChartType } from "./types";

const BEST: Record<ChartType, string> = {
  column: "umbrellas",
  bar: "bakery",
  line: "revenue",
  area: "drinks",
  combo: "quarters",
  pie: "channels",
  donut: "channels",
  scatter: "meetings",
  bubble: "campaigns",
  histogram: "scores",
  heatmap: "tickets",
  slope: "lunch",
  waterfall: "budget",
  multiples: "shop",
};

export const isKind = (text: string | null): text is ChartType => CHART_TYPES.some(({ id }) => id === text);

export const bestSample = (type: ChartType): Sample => findSample(BEST[type]) ?? SAMPLES[0];

/** The same table drawn as another kind of chart. */
export const asKind = (doc: ChartDoc, type: ChartType): ChartDoc => (doc.spec.type === type ? doc : { ...doc, spec: { ...doc.spec, ...switchType(doc.spec, datasetOf(doc.data), type) } });

/** A small picture of what a kind of chart looks like. */
export function exampleThumb(type: ChartType, width: number, height: number): string {
  const { ds, spec } = readDoc(asKind(sampleDoc(bestSample(type)), type), "en");
  return thumbnail(sampleRows(ds), spec, width, height);
}
