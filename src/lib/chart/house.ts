/** House styles: the look of a chart without its data, to use again, to keep, and to pass on as a file. */
import { kept } from "../kept";
import { FONTS } from "./render/context";
import { PALETTES } from "./palettes";
import { defaultSpec, uid, LEGACY_LOOK, type ChartSpec } from "./types";

const LOOK_KEYS = [
  "theme",
  "ink",
  "transparent",
  "font",
  "textScale",
  "titleWeight",
  "titleScale",
  "margin",
  "rule",
  "round",
  "axisLabels",
  "barShare",
  "palette",
  "ownColors",
  "grid",
  "legend",
  "labelAt",
] as const satisfies readonly (keyof ChartSpec)[];

export type Look = Pick<ChartSpec, (typeof LOOK_KEYS)[number]>;

export interface HouseStyle {
  id: string;
  name: string;
  look: Look;
}

export function lookOf(spec: ChartSpec): Look {
  const look: Partial<Record<keyof Look, unknown>> = {};
  for (const key of LOOK_KEYS) look[key] = spec[key];
  return look as Look;
}

export const sameLook = (a: Look, b: Look) => LOOK_KEYS.every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key]));

const base = lookOf(defaultSpec());

/** The styles that come with the app. */
export const PRESETS: HouseStyle[] = [
  { id: "desk", name: "Graphics desk", look: base },
  { id: "night", name: "Night edition", look: { ...base, theme: "dark" } },
  { id: "weekend", name: "Weekend magazine", look: { ...base, font: "georgia", titleWeight: 700, titleScale: 1.6, margin: 1.4, rule: false, palette: "own", ownColors: ["#7a3e8e", "#c48400", "#3f95cc", "#d34328", "#00846e"], barShare: 0.5 } },
  { id: "report", name: "Quarterly report", look: { ...base, font: "arial", titleWeight: 700, titleScale: 1.05, margin: 0.8, rule: false, axisLabels: "beside", ink: "neutral", palette: "blues", barShare: 0.62 } },
  { id: "slide", name: "Back row of the room", look: { ...base, textScale: 1.35, titleScale: 1.45, margin: 0.8 } },
  { id: "snap", name: "ChartSnap as it was", look: { ...base, ...LEGACY_LOOK } },
];

const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const between = (lo: number, hi: number) => (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
const oneOf = (...values: unknown[]) => (v: unknown) => values.includes(v);

const CHECKS: Record<keyof Look, (v: unknown) => boolean> = {
  theme: oneOf("light", "dark"),
  ink: oneOf("news", "neutral"),
  transparent: oneOf(true, false),
  font: (v) => typeof v === "string" && v in FONTS,
  textScale: between(0.6, 1.8),
  titleWeight: between(100, 900),
  titleScale: between(0.5, 3),
  margin: between(0, 3),
  rule: oneOf(true, false),
  round: oneOf(true, false),
  axisLabels: oneOf("on", "beside"),
  barShare: between(0, 1),
  palette: (v) => v === "own" || PALETTES.some((p) => p.id === v),
  ownColors: (v) => Array.isArray(v) && v.length <= 12 && v.every(isHex),
  grid: oneOf("auto", "none", "horizontal", "vertical", "both"),
  legend: oneOf("auto", "top", "bottom", "right", "none"),
  labelAt: oneOf("end", "foot"),
};

/** Reads a look from anywhere, keeping what makes sense and filling the rest with the desk's own. */
function readLook(raw: unknown): Look | null {
  if (!raw || typeof raw !== "object") return null;
  const from = raw as Record<string, unknown>;
  const look: Record<string, unknown> = { ...base };
  let known = 0;
  for (const key of LOOK_KEYS) {
    if (!(key in from) || !CHECKS[key](from[key])) continue;
    look[key] = from[key];
    known++;
  }
  return known > 0 ? (look as unknown as Look) : null;
}

function readStyle(raw: unknown): HouseStyle | null {
  if (!raw || typeof raw !== "object") return null;
  const { id, name, look } = raw as Record<string, unknown>;
  const good = readLook(look);
  if (!good || typeof name !== "string" || !name.trim()) return null;
  return { id: typeof id === "string" && id ? id : uid(), name: name.trim().slice(0, 60), look: good };
}

/** The text of a file that carries styles to another browser. */
export const stylesFile = (styles: HouseStyle[]) => JSON.stringify({ app: "chartsnap", kind: "house-style", version: 1, styles: styles.map(({ name, look }) => ({ name, look })) }, null, 2) + "\n";

/** Styles from such a file. Returns null when the text is something else. */
export function readStylesFile(text: string): HouseStyle[] | null {
  try {
    const raw: unknown = JSON.parse(text);
    if (!raw || typeof raw !== "object") return null;
    const list = (raw as { styles?: unknown }).styles;
    const styles = (Array.isArray(list) ? list : [raw]).slice(0, 50).map(readStyle).filter((s): s is HouseStyle => s !== null).map((s) => ({ ...s, id: uid() }));
    return styles.length > 0 ? styles : null;
  } catch {
    return null;
  }
}

const KEY = "chartsnap:styles:v1";

export function loadStyles(): HouseStyle[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.map(readStyle).filter((s): s is HouseStyle => s !== null) : [];
  } catch {
    return [];
  }
}

/** The visitor's own styles, for components that show them. */
export const ownStyles = kept([KEY], loadStyles);

export function storeStyles(styles: HouseStyle[]): boolean {
  try {
    if (styles.length === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(styles));
    return true;
  } catch {
    return false;
  } finally {
    ownStyles.changed();
  }
}
