/** What the rows of a table are called: in a highlight, in a note, in a list and in a sentence. */
import { NUMERIC_X, type ChartSpec, type Column, type Dataset } from "./types";

const plain = (word: string) => word.trim().toLowerCase();
const wordsOf = (col: Column) => col.keys ?? col.raw;
export const isYear = (word: string) => /^(?:1[89]|20|21)\d{2}$/.test(word);

/** Columns that are looked at for what tells two equal names apart. */
const MOST_LABELS = 8;

/**
 * Gives every row a name of its own, in the order of the table and before any filter. Names that come back
 * take what stands beside them: "Jan 2025" with a column of years, "North (Pears)" with one of products,
 * and "Jan (2)" where nothing tells them apart.
 */
export function tellApart(columns: Column[]): void {
  const labels = columns.filter((col) => col.type !== "number" || (wordsOf(col).some(isYear) && wordsOf(col).every((word) => word === "" || isYear(word)))).slice(0, MOST_LABELS);
  for (const col of columns) {
    const words = wordsOf(col);
    const count = new Map<string, number>();
    for (const word of words) count.set(word, (count.get(word) ?? 0) + 1);
    col.ids = words;
    if (count.size === words.length) continue;
    const again = words.flatMap((word, row) => ((count.get(word) ?? 0) > 1 ? [row] : []));
    const beside = labels.includes(col)
      ? labels.map(wordsOf).find((other) => other !== words && again.every((row) => other[row] !== "") && new Set(again.map((row) => `${words[row]}\u001f${other[row]}`)).size === again.length)
      : undefined;
    const taken = new Set(words);
    const ids = [...words];
    const at = new Map<string, number>();
    for (const row of again) {
      const word = words[row];
      let id = beside ? (isYear(beside[row]) ? `${word} ${beside[row]}` : `${word} (${beside[row]})`) : "";
      while (id === "" || taken.has(id)) {
        col.doubles = true;
        const k = (at.get(word) ?? 0) + 1;
        at.set(word, k);
        id = `${word} (${k})`;
      }
      ids[row] = id;
      taken.add(id);
    }
    col.ids = ids;
  }
}

/** What a row is called in a highlight or a note. No other row has this name, and it survives a change of language. */
export const keyOf = (names: Column | null, row: number): string => (names ? names.ids[row] : String(row + 1));

/** What was added to the name of a row to tell it apart: " 2025", " (2)" or nothing. */
export const tailOf = (names: Column | null, row: number): string => (names ? names.ids[row].slice(wordsOf(names)[row].length) : "");

/** The column that names the marks: the one along the axis, or the point names where the axis has numbers. */
export function namesOf(spec: Pick<ChartSpec, "type" | "x" | "label">, ds: Dataset): Column | null {
  const x = spec.x === null ? null : (ds.columns[spec.x] ?? null);
  if (!NUMERIC_X.includes(spec.type) || x?.type === "text") return x;
  return spec.label === null ? null : (ds.columns[spec.label] ?? null);
}

/**
 * The rows that stored keys stand for. Charts from before equal names were told apart know only the name,
 * and there it stands for every row that has it.
 */
export function rowsOf(names: Column | null, count: number, keys: string[]): number[] {
  if (keys.length === 0) return [];
  const own = new Map<string, number>();
  for (let row = 0; row < count; row++) own.set(keyOf(names, row), row);
  let named: Map<string, number[]> | null = null;
  return keys.flatMap((key) => {
    const row = own.get(key);
    if (row !== undefined) return [row];
    if (!names || plain(key) === "") return [];
    if (!named) {
      named = new Map();
      for (let i = 0; i < count; i++) {
        for (const word of new Set([plain(wordsOf(names)[i]), plain(names.raw[i])])) {
          const rows = named.get(word);
          if (rows) rows.push(i);
          else named.set(word, [i]);
        }
      }
    }
    return named.get(plain(key)) ?? [];
  });
}

/** A list with more rows than this is no help to anybody. */
const MOST_CHOICES = 400;

/** The rows to choose from in a list, in the language of the page. `chosen` are always among them. */
export function choicesOf(names: Column | null, count: number, chosen: string[] = []): { key: string; label: string }[] {
  const named = Array.from({ length: count }, (_, row) => row).filter((row) => !names || names.raw[row].trim() !== "");
  const rows = new Set([...named.slice(0, MOST_CHOICES), ...rowsOf(names, count, chosen)]);
  return [...rows].map((row) => ({ key: keyOf(names, row), label: names ? names.raw[row] + tailOf(names, row) : String(row + 1) }));
}
