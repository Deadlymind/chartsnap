import { SAMPLES, sampleDoc } from "./samples";
import { defaultSpec, emptyData, uid, type ChartDoc } from "./types";

const SAVED_KEY = "chartsnap:charts:v1";
const CURRENT_KEY = "chartsnap:current:v1";

/** Fills in anything missing, so charts saved by an older version still open. */
export function normalizeDoc(raw: unknown): ChartDoc | null {
  if (!raw || typeof raw !== "object") return null;
  const doc = raw as Partial<ChartDoc>;
  if (!doc.data || !Array.isArray(doc.data.cells)) return null;
  const base = defaultSpec();
  const spec = { ...base, ...(doc.spec ?? {}) };
  spec.number = { ...base.number, ...(doc.spec?.number ?? {}) };
  spec.annotations = Array.isArray(spec.annotations) ? spec.annotations : [];
  spec.series = Array.isArray(spec.series) ? spec.series : [];
  spec.lineSeries = Array.isArray(spec.lineSeries) ? spec.lineSeries : [];
  spec.colors = spec.colors && typeof spec.colors === "object" ? spec.colors : {};
  // Only adopt untouched legacy examples. Existing custom documents carry no provenance.
  if (doc.seededName === undefined && !doc.data.seeded && !spec.seeded) {
    const sample = SAMPLES.find((s) => s.name === doc.name &&
      (s.spec.title === spec.title || (s.id === "campaigns" && spec.title === "Search ads convert best for the money")));
    if (sample) {
      const original = sampleDoc(sample);
      const oldData = { ...original.data, seeded: undefined };
      const oldSpec = {
        ...original.spec, title: spec.title, seeded: undefined, series: sample.id === "quarters" ? [1, 2] : original.spec.series,
        annotations: sample.spec.annotations ?? [],
      };
      if (JSON.stringify(doc.data) === JSON.stringify(oldData) && JSON.stringify(spec) === JSON.stringify(oldSpec)) {
        return { ...original, id: doc.id ?? original.id, updatedAt: doc.updatedAt ?? original.updatedAt };
      }
    }
  }
  return {
    id: typeof doc.id === "string" ? doc.id : uid(),
    name: typeof doc.name === "string" ? doc.name : "Untitled chart",
    seededName: doc.seededName === true || typeof doc.name !== "string",
    copies: doc.copies,
    updatedAt: typeof doc.updatedAt === "number" ? doc.updatedAt : Date.now(),
    data: { ...emptyData(), ...doc.data, cells: doc.data.cells.map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? "")) : [])) },
    spec,
  };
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

export function loadSaved(): ChartDoc[] {
  const list = read(SAVED_KEY);
  if (!Array.isArray(list)) return [];
  return list.map(normalizeDoc).filter((d): d is ChartDoc => d !== null);
}

export const storeSaved = (docs: ChartDoc[]) => write(SAVED_KEY, docs);

export const loadCurrent = () => normalizeDoc(read(CURRENT_KEY));

export const storeCurrent = (doc: ChartDoc) => write(CURRENT_KEY, doc);
