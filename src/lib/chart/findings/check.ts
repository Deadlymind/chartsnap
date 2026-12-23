/**
 * A headline that somebody wrote can turn wrong when the numbers change. So the chart remembers what
 * the numbers said when it was written, and the desk asks again as soon as they say something else.
 */
import type { ChartSpec, Claim, Dataset, Facts } from "../types";
import { MOST_FINDINGS, type Finding } from "./speak";

/** Every headline is held against this many of the leading findings. */
const LEADING = 3;
/** How far a share or a ratio may drift before a headline about it needs another look: about 16%. */
const DRIFT = 0.15;

const mentions = (text: string, name: string) => name.trim() !== "" && new RegExp(`(?:^|[^\\p{L}\\p{N}])${name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "iu").test(text);

/** A headline speaks of January, whatever was added to tell its row from the one a year later. */
const bare = (key: string) => key.replace(/ (?:\d{4}|\([^()]*\))$/, "");

/** What a finding is about, without its words: which way it went, for which column and which rows. */
function claimOf({ way = "", much = null, focus: { series, keys } }: Finding): Claim {
  return { way, much, series, keys: keys.length > 4 ? `${keys[0]} \u2026 ${keys[keys.length - 1]} ${keys.length}` : keys.join("\u001f") };
}

const alike = (a: Claim, b: Claim) =>
  a.way === b.way && a.keys === b.keys && a.series.join() === b.series.join() && (!a.much || !b.much || Math.abs(Math.log(a.much / b.much)) < DRIFT);

const viewOf = (spec: ChartSpec) => [spec.type, spec.stack, spec.x, spec.series.join()].join("|");
const plotted = (ds: Dataset, spec: ChartSpec) => [spec.x, ...spec.series, spec.type === "bubble" ? spec.size : null].map((i) => (i === null ? undefined : ds.columns[i])).filter((col) => col !== undefined);

/** Every plotted value in one short text. The order of the rows does not count. */
function sumOf(ds: Dataset, spec: ChartSpec): string {
  const cols = plotted(ds, spec);
  let sum = 0;
  for (let row = 0; row < ds.rowCount; row++) {
    let hash = 0x811c9dc5;
    for (const col of cols) {
      const text = `${col.type === "number" ? col.num[row] : (col.keys ?? col.raw)[row]}|`;
      for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
    }
    sum = (sum + hash) | 0;
  }
  return (sum >>> 0).toString(36);
}

/** The figures in a text without their separators, so that 1,840 and 1.840 are the same. */
const figuresIn = (text: string) => (text.match(/\d+(?:[.,\u00a0\u202f]\d+)*/g) ?? []).map((figure) => figure.replace(/\D/g, ""));

/** Every figure that the table or a finding can back. */
function backed(ds: Dataset, spec: ChartSpec, found: Finding[]): Set<string> {
  const out = new Set(found.flatMap((finding) => figuresIn(`${finding.title} ${finding.proof}`)));
  for (const col of plotted(ds, spec)) {
    for (const figure of figuresIn(col.name)) out.add(figure);
    for (const cell of col.raw) for (const figure of figuresIn(cell)) out.add(figure);
  }
  return out;
}

/** What to remember of the numbers for a headline that is written now. */
export function factsOf(title: string, spec: ChartSpec, ds: Dataset, found: Finding[]): Facts {
  const watched = found.filter((finding, i) => i < LEADING || (finding.focus.keys.length <= 2 && finding.focus.keys.some((key) => mentions(title, bare(key)))));
  const own = figuresIn(title);
  const known = own.length > 0 ? backed(ds, spec, found) : null;
  return { view: viewOf(spec), sum: sumOf(ds, spec), said: Object.fromEntries(watched.map((finding) => [finding.id, claimOf(finding)])), figures: own.filter((figure) => known?.has(figure)) };
}

/** For a headline that stays while the whole table is replaced: nothing it relied on is left. */
export const NO_FACTS: Facts = { view: "", sum: "", said: {}, figures: [] };

/** Keeps the facts right when columns move. `to` gives the new place of a column, or null when it is gone. */
export function moveFacts(facts: Facts, to: (col: number) => number | null): Facts {
  const said: Facts["said"] = {};
  for (const [id, claim] of Object.entries(facts.said)) {
    const [kind, col] = id.split(":");
    const place = col === undefined ? null : to(Number(col));
    if (col !== undefined && place === null) continue;
    said[place === null ? kind : `${kind}:${place}`] = { ...claim, series: claim.series.map(to).filter((i) => i !== null) };
  }
  if (!facts.view) return facts;
  const [type, stack, x, series] = facts.view.split("|");
  const place = (col: string) => (col === "" ? "" : String(to(Number(col)) ?? ""));
  return { ...facts, view: [type, stack, place(x), series.split(",").map(place).filter(Boolean).join()].join("|"), said };
}

/**
 * Null as long as a headline of somebody's own still fits what it was written for. Otherwise what the
 * numbers say now: the finding that turned round, or the strongest one.
 */
export function doubtOf(spec: ChartSpec, ds: Dataset, found: Finding[]): { now: Finding | null } | null {
  const { checked, title } = spec;
  if (!checked || spec.story?.title || !title.trim() || ds.rowCount === 0) return null;
  const now = found[0] ?? null;
  const same = sumOf(ds, spec) === checked.sum;
  const sameView = viewOf(spec) === checked.view;
  if (same && sameView) return null;
  const facts = Object.entries(checked.said);
  let known = facts.length === 0;
  for (const [id, claim] of facts) {
    const finding = found.find((one) => one.id === id);
    if (finding && !alike(claimOf(finding), claim)) return { now: finding };
    // In the same view a finding only goes missing because it stopped being true.
    if (!finding && sameView && found.length < MOST_FINDINGS) return { now };
    known ||= !!finding;
  }
  if (same) return null;
  if (!known || checked.sum === "") return { now };
  if (checked.figures.length === 0) return null;
  const figures = backed(ds, spec, found);
  if (checked.figures.every((figure) => figures.has(figure))) return null;
  // The figure belongs to whatever the headline names, which comes after the leading findings.
  const named = facts.slice(LEADING).map(([id]) => found.find((finding) => finding.id === id)).find((finding) => finding !== undefined);
  return { now: named ?? now };
}
