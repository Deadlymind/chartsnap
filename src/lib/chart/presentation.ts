import { locale, plural, t } from "@/i18n";
import { englishMonth } from "./calendar";
import { MAX_COLS, MAX_ROWS, buildDataset, type Trimmed } from "./parse";
import { CHART_TYPES, NUMERIC_X, SEEDED_FIELDS, uid, type Annotation, type ChartDoc, type ChartSpec, type DataState, type Dataset } from "./types";

/** A number of things with the separators of the language: 5,000. */
export const printCount = (count: number) => count.toLocaleString(locale() === "en" ? "en-GB" : locale(), { numberingSystem: "latn" });

export const rowCount = (count: number) => plural(count, "{count} row", "{count} rows").replace(String(count), printCount(count));
export const columnCount = (count: number) => plural(count, "{count} column", "{count} columns");

/** How many rows a table has under its header. */
export const dataRows = (data: DataState) => rowCount(Math.max(0, data.cells.length - (data.hasHeader ? 1 : 0)));

/** What did not fit into the table, or nothing. */
export function leftOut({ total, wide }: Trimmed): string | undefined {
  if (total > MAX_ROWS + 1) return t("Only the first {kept} are used. The table has {total}.", { kept: rowCount(MAX_ROWS), total: rowCount(total - 1) });
  if (wide > MAX_COLS) return t("Only the first {kept} are used. The table has {total}.", { kept: columnCount(MAX_COLS), total: columnCount(wide) });
  return undefined;
}

/** A complete chart name for chart descriptions and the saved list.
 * A spreadsheet column and a vertical bar use different words in many languages. */
export function chartTypeName(type: ChartSpec["type"]): string {
  const label = CHART_TYPES.find((item) => item.id === type)?.label;
  if (!label) return t("Chart");
  return t(["histogram", "heatmap", "multiples"].includes(type) ? label : `${label} chart`);
}

export function formatList(items: string[]): string {
  return new Intl.ListFormat(locale(), { type: "conjunction" }).format(items);
}

export function chartName(doc: ChartDoc): string {
  let name = doc.seededName ? t(doc.name) : doc.name;
  for (let i = 0; i < Math.min(doc.copies ?? 0, 100); i++) name = t("{name} copy", { name });
  return name;
}

export function namedDoc(doc: ChartDoc): ChartDoc {
  const name = doc.name.trim();
  return name ? { ...doc, name } : { ...doc, name: "Untitled chart", seededName: true };
}

export function duplicateDoc(doc: ChartDoc): ChartDoc {
  return { ...namedDoc(doc), copies: (doc.copies ?? 0) + 1, id: uid(), updatedAt: Date.now() };
}

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
// Canonical labels from older saved examples. Only used for untouched sample text.
const sampleAliases: Record<string, string> = {
  "Search ads convert best for the money": "Search ads brought in the most sign-ups",
  Nord: "North", Süd: "South", Ost: "East", "Umsatz 2024": "Revenue 2024", "Umsatz 2025": "Revenue 2025",
  "Drei von vier Regionen sind gewachsen": "Three out of four regions grew",
  "Umsatz nach Region. Values are read as 1.234,5 automatically.": "Revenue by region. Values are read as 1.234,5 automatically.",
};

export function sampleText(value: string, lang: string): string {
  if (lang === "en") return sampleAliases[value] ?? value;
  const day = days.indexOf(value);
  if (day >= 0) return new Date(Date.UTC(2025, 0, 6 + day)).toLocaleDateString(lang, { weekday: "long", timeZone: "UTC" });
  // "Mar", "Mar 2025" and "March 2024".
  const date = /^([A-Z][a-z]+)(?: (\d{4}))?$/.exec(value);
  const month = date ? englishMonth(date[1]) : -1;
  if (date && month >= 0) {
    return new Date(Date.UTC(Number(date[2] ?? 2025), month, 1)).toLocaleDateString(lang, {
      month: date[1].length > 3 ? "long" : "short", year: date[2] ? "numeric" : undefined, numberingSystem: "latn", timeZone: "UTC",
    });
  }
  const quarter = /^Q([1-4]) (\d{4})$/.exec(value);
  if (quarter) return t("Q{n} {year}", { n: quarter[1], year: quarter[2] });
  return t(sampleAliases[value] ?? value);
}

/** Parse original values for date detection and CSV. Only marked sample cells get display text. */
export function presentData(data: DataState, lang: string) {
  const cells = data.seeded
    ? data.cells.map((row, i) => row.map((v, j) => data.seeded?.[i]?.[j] ? sampleText(v, lang) : v))
    : data.cells;
  return { data: cells === data.cells ? data : { ...data, cells }, ds: buildDataset(data, cells) };
}

export function annotationLabel(a: Annotation): string {
  const text = a.kind === "note" ? a.text : a.label;
  return a.seeded ? t(text) : text;
}

export function presentSpec(spec: ChartSpec, ds: Dataset, lang = locale()): ChartSpec {
  const numeric = NUMERIC_X.includes(spec.type) && !(spec.x !== null && ds.columns[spec.x]?.type === "text" && spec.type !== "histogram");
  const col = ds.columns[(numeric ? spec.label : spec.x) ?? -1];
  const category = (s: string) => col?.raw[col.keys?.indexOf(s) ?? -1] ?? s;
  return {
    ...spec,
    focus: spec.focus && { ...spec.focus, keys: spec.focus.keys.map(category) },
    title: spec.seeded?.title ? sampleText(spec.title, lang) : spec.title,
    subtitle: spec.seeded?.subtitle ? sampleText(spec.subtitle, lang) : spec.subtitle,
    source: spec.seeded?.source ? sampleText(spec.source, lang) : spec.source,
    annotations: spec.annotations.map((a): Annotation => {
      const label = annotationLabel(a);
      if (a.kind === "note") return { ...a, text: label };
      if (a.kind === "point") return { ...a, label, category: category(a.category) };
      if (a.kind === "mean") return { ...a, label, from: category(a.from), to: category(a.to) };
      if (a.kind === "line") return { ...a, label, value: a.axis === "x" && !numeric ? category(a.value) : a.value };
      if (a.axis === "x" && !numeric) return { ...a, label, from: category(a.from), to: category(a.to) };
      return { ...a, label };
    }),
  };
}

export function editSpec(spec: ChartSpec, patch: Partial<ChartSpec>): ChartSpec {
  const next = { ...spec, ...patch };
  if (spec.seeded) {
    next.seeded = { ...spec.seeded };
    for (const field of SEEDED_FIELDS) {
      if (field in patch) delete next.seeded[field];
    }
  }
  return next;
}
