/** A tiny SVG document model. The preview, the SVG file, the PNG and the embed are all made from it. */
export interface SvgNode {
  tag: string;
  attrs: Record<string, string | number | null | undefined>;
  children: SvgNode[];
  text?: string;
}

export const el = (tag: string, attrs: SvgNode["attrs"] = {}, children: SvgNode[] = []): SvgNode => ({ tag, attrs, children });

export const textEl = (content: string, attrs: SvgNode["attrs"]): SvgNode => ({ tag: "text", attrs, children: [], text: content });

/** Rounds to two decimals and drops trailing zeros, to keep files small and readable. */
export const n = (v: number) => String(Math.round(v * 100) / 100);

const escapeText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttr = (s: string) => escapeText(s).replace(/"/g, "&quot;");

export interface SerializeOptions {
  /** Keep hover targets (`data-h`, `data-hit`). Off for files meant for vector tools. */
  interactive: boolean;
  pretty?: boolean;
}

export function serialize(node: SvgNode, options: SerializeOptions, depth = 0): string {
  if (!options.interactive && node.attrs["data-hit"] != null) return "";
  const pad = options.pretty ? "  ".repeat(depth) : "";
  const nl = options.pretty ? "\n" : "";
  let attrs = "";
  for (const [key, value] of Object.entries(node.attrs)) {
    if (value === null || value === undefined || value === "") continue;
    if (!options.interactive && key.startsWith("data-")) continue;
    attrs += ` ${key}="${typeof value === "number" ? n(value) : escapeAttr(value)}"`;
  }
  if (node.text !== undefined) return `${pad}<${node.tag}${attrs}>${escapeText(node.text)}</${node.tag}>${nl}`;
  const inner = node.children.map((c) => serialize(c, options, depth + 1)).join("");
  if (!inner) return node.tag === "g" ? "" : `${pad}<${node.tag}${attrs}/>${nl}`;
  return `${pad}<${node.tag}${attrs}>${nl}${inner}${pad}</${node.tag}>${nl}`;
}

/** Width of `text` in pixels at a font size and weight. */
export type Measure = (text: string, size: number, weight?: number) => number;

/** Rough widths for when no canvas is available (server rendering). */
export const estimateWidth: Measure = (text, size, weight = 400) => {
  let w = 0;
  for (const ch of text) {
    if (" .,:;'|!ijl".includes(ch)) w += 0.27;
    else if ("ftrI()[]-\u2212".includes(ch)) w += 0.36;
    else if ("mwMW@%".includes(ch)) w += 0.86;
    else if (ch >= "0" && ch <= "9") w += 0.56;
    else if (ch >= "A" && ch <= "Z") w += 0.66;
    else if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(ch)) w += 1;
    else w += 0.53;
  }
  return w * size * (weight >= 600 ? 1.05 : 1);
};

/** Measures with a canvas so label layout matches what the browser will draw. */
export function createMeasure(family: string): Measure {
  if (typeof document === "undefined") return estimateWidth;
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return estimateWidth;
  const cache = new Map<string, number>();
  return (text, size, weight = 400) => {
    const key = `${weight}|${text}`;
    let w = cache.get(key);
    if (w === undefined) {
      ctx.font = `${weight} 100px ${family}`;
      w = ctx.measureText(text).width;
      cache.set(key, w);
    }
    return (w * size) / 100;
  };
}

/** Cuts a text into what a reader sees as letters or as words. */
function cutter(granularity: "grapheme" | "word") {
  let segmenter: Intl.Segmenter | undefined;
  return (text: string): string[] => {
    if (typeof Intl.Segmenter !== "function") return Array.from(text);
    segmenter ??= new Intl.Segmenter(undefined, { granularity });
    return Array.from(segmenter.segment(text), (part) => part.segment);
  };
}
const characters = cutter("grapheme");
const words = cutter("word");

/** Chinese and Japanese are written without spaces. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
/** Particles, endings, closing brackets, commas and stops never begin a line. */
const CLINGS = /^[\p{Script=Hiragana}ー\p{Pe}\p{Pf}\p{Po}\p{Pd}]/u;
/** An opening bracket, a sign or a number never ends one. */
const LEADS = /[\p{Ps}\p{Pi}\p{S}\p{Nd}]$/u;

/** The parts of a line between which it may break, each with what stands before it if it does not. */
function pieces(line: string): { text: string; gap: string }[] {
  return line
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((word) => {
      if (!UNSPACED.test(word)) return { text: word, gap: " " };
      const parts: string[] = [];
      for (const part of words(word)) {
        const last = parts.length - 1;
        if (last >= 0 && (CLINGS.test(part) || LEADS.test(parts[last]))) parts[last] += part;
        else parts.push(part);
      }
      return parts.map((text, i) => ({ text, gap: i === 0 ? " " : "" }));
    });
}

/** Greedy word wrap. A word wider than the line, such as a web address, breaks where it has to. */
export function wrapText(text: string, maxWidth: number, size: number, weight: number, measure: Measure, maxLines = 3): string[] {
  const lines: string[] = [];
  for (const para of text.split(/\n/)) {
    let line = "";
    for (const { text: word, gap } of pieces(para)) {
      if (measure(word, size, weight) > maxWidth) {
        if (line) lines.push(line);
        line = "";
        for (const ch of characters(word)) {
          if (line && measure(line + ch, size, weight) > maxWidth) {
            lines.push(line);
            line = "";
          }
          line += ch;
        }
        continue;
      }
      const next = line ? line + gap + word : word;
      if (line && measure(next, size, weight) > maxWidth) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
  }
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = truncate(`${kept[maxLines - 1]} …`, maxWidth, size, weight, measure);
    return kept;
  }
  return lines;
}

/** Wraps a headline into as few lines as fit, then evens the lines out so that no single word is left over. */
export function balanceText(text: string, maxWidth: number, size: number, weight: number, measure: Measure, maxLines = 3): string[] {
  const lines = wrapText(text, maxWidth, size, weight, measure, maxLines);
  if (lines.length < 2 || text.includes("\n") || lines[lines.length - 1].endsWith("…")) return lines;
  let low = maxWidth * 0.4;
  let high = maxWidth;
  for (let i = 0; i < 9; i++) {
    const middle = (low + high) / 2;
    if (wrapText(text, middle, size, weight, measure, maxLines + 1).length <= lines.length) high = middle;
    else low = middle;
  }
  const even = wrapText(text, high, size, weight, measure, maxLines);
  return even.length === lines.length ? even : lines;
}

/** Shortens text with an ellipsis so it fits. */
export function truncate(text: string, maxWidth: number, size: number, weight: number, measure: Measure): string {
  if (measure(text, size, weight) <= maxWidth) return text;
  const parts = characters(text.replace(/\s*…$/, ""));
  let low = 1;
  let high = parts.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (measure(parts.slice(0, mid).join("") + "…", size, weight) <= maxWidth) low = mid;
    else high = mid - 1;
  }
  return parts.slice(0, low).join("").trimEnd() + "…";
}
