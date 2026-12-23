/**
 * Reads a table and says what it shows. Every sentence comes from arithmetic on the numbers;
 * nothing is guessed and nothing leaves the page. Each finding brings its proof, the marks it
 * is about and, where it helps, something to draw on the chart.
 */
import { t } from "@/i18n";
import { readShape } from "../shape";
import { uid, type Annotation, type ChartSpec, type Dataset, type Story } from "../types";
import { linkFindings, pairFindings, raceFindings, tableFindings } from "./many";
import { outlierFinding, peakFindings, rankFindings, shiftFinding, spreadFindings, stepFindings, trendFinding, waterfallFindings } from "./one";
import { MOST_FINDINGS, seriesName, speaker, walk, type Finding } from "./speak";

export { doubtOf, factsOf } from "./check";
export type { Finding } from "./speak";

/** Everything worth saying about the plotted data, the strongest first. */
export function findStories(ds: Dataset, spec: ChartSpec): Finding[] {
  const shape = readShape(ds, spec);
  if (shape.rows === 0 || shape.series.length === 0) return [];
  const say = speaker(spec);
  const out: (Finding | null)[] = [];
  const { type } = spec;
  if (type === "histogram") {
    out.push(...spreadFindings(ds, shape, say));
  } else if (type === "waterfall") {
    out.push(...waterfallFindings(shape, spec, say));
  } else if ((type === "scatter" || type === "bubble") && shape.x?.type === "number") {
    out.push(...linkFindings(ds, spec, shape, say));
    // One of the points still comes out on top. What they add up to is not on show.
    const x = spec.label !== null ? (ds.columns[spec.label] ?? null) : null;
    if (x) out.push(...rankFindings({ ...shape, x, additive: false }, walk(shape, shape.series[0]), say, type).filter((f) => !f.id.startsWith("last")));
  } else {
    const single = type === "pie" || type === "donut";
    const series = single ? shape.series.slice(0, 1) : shape.series.slice(0, 6);
    const several = series.length > 1;
    // With several series on the chart, what happens between them comes first.
    const weight = several ? 0.72 : 1;
    const pairs = type === "slope" || (several && type !== "heatmap") ? pairFindings(shape, say, type) : [];
    out.push(...pairs);
    // A slope chart shows two moments and what changed from one to the other. What it does not show, it does not say.
    const done = type === "slope" && pairs.length > 0;
    for (const col of done ? [] : series) {
      // In a 100% stack only the shares are on show, and those are read from the whole table.
      if (spec.stack === "percent" && several) break;
      const alongX = shape.ordered && !single;
      const w = walk(shape, col, !alongX);
      const way = shape.repeats ? [] : [shiftFinding(shape, w, say), trendFinding(shape, w, say), ...stepFindings(shape, w, say)];
      // "North made up 40% of the total" needs the name of the column, as soon as there are others.
      const named = (f: Finding | null) => f && (several ? { ...f, title: t("{series}: {headline}", { series: seriesName(col), headline: f.title }) } : f);
      const steps = way.map((f) => (f && /^(?:jump|drop):/.test(f.id) ? named(f) : f));
      const own = alongX ? [...steps, ...peakFindings(shape, w, say)] : rankFindings(shape, w, say, type).map(named);
      for (const f of [...own, single ? null : named(outlierFinding(shape, w, say))]) if (f) out.push({ ...f, score: f.score * weight });
    }
    if (several && !done) {
      if (type !== "heatmap") out.push(...raceFindings(shape, say));
      out.push(...tableFindings(shape, say, spec));
    }
  }
  const seen = new Set<string>();
  return out
    .filter((f): f is Finding => f !== null)
    .sort((a, b) => b.score - a.score)
    .filter((f) => !seen.has(f.title) && seen.add(f.title))
    .slice(0, MOST_FINDINGS);
}

/** The finding a story points at. "auto", and a story that no longer holds, take the strongest one. */
export const pickStory = (findings: Finding[], id: string): Finding | null => findings.find((f) => f.id === id) ?? findings[0] ?? null;

/** Lets one finding write the headline. The strongest one is followed even when another takes its place. */
export const storyOf = (findings: Finding[], finding: Finding): Story => ({ id: finding === findings[0] ? "auto" : finding.id, title: true, color: true, mark: true });

/** A finding as notes that stay on the chart while the headline says something else. */
export function notesOf(finding: Finding): Annotation[] {
  const { focus, notes, title } = finding;
  if (notes.length > 0) return notes.map((note) => ({ ...note, ...(note.kind === "point" ? { label: title } : {}), id: uid(), told: undefined }));
  if (focus.series.length > 0 && focus.keys.length === 1) return [{ id: uid(), kind: "point", category: focus.keys[0], series: focus.series[0], label: title }];
  return [{ id: uid(), kind: "note", text: title, x: 4, y: 4 }];
}

/** Puts the story of a chart into its spec: the title, the colours and the evidence. */
export function tellStory(spec: ChartSpec, findings: Finding[]): ChartSpec {
  const { story } = spec;
  if (!story) return spec;
  const found = pickStory(findings, story.id);
  if (!found) return story.title ? { ...spec, title: "", focus: null } : spec;
  return {
    ...spec,
    title: story.title ? found.title : spec.title,
    seeded: story.title && spec.seeded ? { ...spec.seeded, title: false } : spec.seeded,
    focus: story.color ? found.focus : spec.focus,
    annotations: story.mark ? [...spec.annotations, ...found.notes] : spec.annotations,
  };
}
