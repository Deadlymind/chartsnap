import { kept } from "../kept";
import { duplicateDoc } from "./presentation";
import { SAMPLES, sampleDoc } from "./samples";
import { LEGACY_LOOK, defaultSpec, emptyData, uid, type ChartDoc, type ChartSpec, type Claim, type Facts } from "./types";

const SAVED_KEY = "chartsnap:charts:v1";
/** The draft of version 1. It moves to the shared draft store the first time it is found. */
const OLD_DRAFT_KEY = "chartsnap:current:v1";
/** What a visitor made on the home page, on its way to the editor. */
const HANDOVER_KEY = "chartsnap:handover";

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Facts are only a memory. Damaged ones are forgotten, and the headline goes unasked. */
function readFacts(raw: unknown): Facts | undefined {
  if (!isRecord(raw) || typeof raw.view !== "string" || typeof raw.sum !== "string" || !isRecord(raw.said) || !Array.isArray(raw.figures)) return undefined;
  const isClaim = (claim: unknown): claim is Claim => isRecord(claim) && typeof claim.way === "string" && typeof claim.keys === "string" && Array.isArray(claim.series) && (claim.much === null || typeof claim.much === "number");
  const said = Object.entries(raw.said).filter((entry): entry is [string, Claim] => isClaim(entry[1]));
  return { view: raw.view, sum: raw.sum, said: Object.fromEntries(said), figures: raw.figures.map(String) };
}

/** Fills in anything missing, so charts saved by an older version still open, and look the way they did. */
export function normalizeDoc(raw: unknown): ChartDoc | null {
  if (!isRecord(raw) || !isRecord(raw.data) || !Array.isArray(raw.data.cells)) return null;
  const doc = raw as Partial<ChartDoc>;
  const base = defaultSpec();
  const { secondAxis, ...given }: Partial<ChartSpec> & { secondAxis?: unknown } = isRecord(doc.spec) ? doc.spec : {};
  // Weight, size and margin of the title came with the redesign. Without them this is an older chart.
  const look = given.titleWeight === undefined ? LEGACY_LOOK : {};
  const spec: ChartSpec = { ...base, ...look, ...given };
  // Lines used to have an axis of their own even beside bars of the same unit. Only a clear no is still a choice.
  if (given.lineAxis === undefined && secondAxis === false) spec.lineAxis = "shared";
  if (spec.theme === "page") spec.theme = "light";
  delete spec.cut;
  spec.number = { ...base.number, ...(isRecord(given.number) ? given.number : {}) };
  spec.annotations = Array.isArray(spec.annotations) ? spec.annotations : [];
  spec.series = Array.isArray(spec.series) ? spec.series : [];
  spec.lineSeries = Array.isArray(spec.lineSeries) ? spec.lineSeries : [];
  spec.ownColors = Array.isArray(spec.ownColors) ? spec.ownColors : [];
  spec.colors = isRecord(spec.colors) ? spec.colors : {};
  spec.checked = readFacts(given.checked);
  const data = raw.data as Partial<ChartDoc["data"]>;
  const cells = (data.cells as unknown[]).map((row) => (Array.isArray(row) ? row.map((c) => String(c ?? "")) : []));
  return {
    id: typeof doc.id === "string" ? doc.id : uid(),
    name: typeof doc.name === "string" ? doc.name : "Untitled chart",
    seededName: doc.seededName === true || typeof doc.name !== "string",
    copies: doc.copies,
    updatedAt: typeof doc.updatedAt === "number" ? doc.updatedAt : Date.now(),
    data: { ...emptyData(), ...data, cells },
    spec,
  };
}

/** True when nobody has changed a sample since it was opened, so it need not be kept. */
export function isUntouchedSample(doc: ChartDoc): boolean {
  const cells = JSON.stringify(doc.data.cells);
  return SAMPLES.some((sample) => {
    const original = sampleDoc(sample);
    return original.spec.title === doc.spec.title && original.spec.type === doc.spec.type && JSON.stringify(original.data.cells) === cells;
  });
}

function read(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function drop(key: string): boolean {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage is switched off, so there is nothing to remove.
  }
  return true;
}

export function loadSaved(): ChartDoc[] {
  const list = read(SAVED_KEY);
  if (!Array.isArray(list)) return [];
  return list.map(normalizeDoc).filter((d): d is ChartDoc => d !== null);
}

/** The saved charts, for components that show them. */
export const savedCharts = kept(SAVED_KEY, loadSaved);

export function storeSaved(docs: ChartDoc[]): boolean {
  const done = docs.length > 0 ? write(SAVED_KEY, docs) : drop(SAVED_KEY);
  savedCharts.changed();
  return done;
}

const sameWork = (a: ChartDoc, b: ChartDoc) => JSON.stringify([a.data.cells, a.spec]) === JSON.stringify([b.data.cells, b.spec]);

/**
 * Lays a chart on top of the saved ones, in place of its older version. A version that somebody else has saved since
 * this one was opened stays beside it under a name of its own. `since` is the time of the version that was opened, and
 * `own` holds the times of those that this page has saved.
 */
export function shelve(list: ChartDoc[], chart: ChartDoc, since: number, own: ReadonlySet<number>): { list: ChartDoc[]; other: ChartDoc | null } {
  const there = list.find((one) => one.id === chart.id);
  const strange = there && there.updatedAt !== since && !own.has(there.updatedAt) && !sameWork(there, chart);
  const other = strange ? { ...duplicateDoc(there), updatedAt: there.updatedAt } : null;
  return { list: [chart, ...(other ? [other] : []), ...list.filter((one) => one.id !== chart.id)], other };
}

/** Lays a deleted chart back in its place, among everything that has been saved since. */
export function putBack(list: ChartDoc[], chart: ChartDoc, at: number): ChartDoc[] {
  if (list.some((one) => one.id === chart.id)) return list;
  const place = Math.min(Math.max(0, at), list.length);
  return [...list.slice(0, place), chart, ...list.slice(place)];
}

/** The unfinished chart of an older version, once. */
export function takeOldDraft(): ChartDoc | null {
  const doc = normalizeDoc(read(OLD_DRAFT_KEY));
  drop(OLD_DRAFT_KEY);
  return doc && !isUntouchedSample(doc) ? doc : null;
}

/** Files, and charts that this browser refuses to store, wait in memory: the way to the editor does not reload the page. */
let parcel: ChartDoc | File | null = null;
export function handOver(what: ChartDoc | File): void {
  parcel = what instanceof File || !write(HANDOVER_KEY, { at: Date.now(), doc: what }) ? what : null;
}

/** The chart or the file from the front page. A stored one counts for two minutes. */
export function takeHandover(): ChartDoc | File | null {
  const waiting = parcel;
  parcel = null;
  const sent = read(HANDOVER_KEY);
  drop(HANDOVER_KEY);
  if (waiting) return waiting;
  if (!isRecord(sent) || typeof sent.at !== "number" || Date.now() - sent.at > 120_000) return null;
  return normalizeDoc(sent.doc);
}

/** Forgets every chart kept in this browser. */
export function forgetCharts(): void {
  drop(SAVED_KEY);
  drop(OLD_DRAFT_KEY);
  drop(HANDOVER_KEY);
  parcel = null;
  savedCharts.changed();
}
