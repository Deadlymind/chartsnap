/** Numbers the way people write them: 1,234.5 and 1.234,5, £4.1m, 12,34,567, 1'234.– and ١٢٣. */
import type { NumberStyle, Separators } from "./types";

const CUR = "$€£¥₹₩₽₺₫฿₪₴₸₦₱₡₲₵";
const NULLS = new Set(["", "-", "–", "—", "--", "---", "n/a", "na", "n.a.", "n. a.", "k.a.", "k. a.", "n.d.", "s/d", "null", "nan", "..", "…", "#n/a", "#nv", "#div/0!", "#value!", "#wert!", "#ref!", "#bezug!", "#name?", "#num!", "#zahl!", "#null!"]);

export const isBlank = (raw: string) => NULLS.has(raw.trim().toLowerCase());

/* ------------------------------------------------------------------ peeling a cell */

/** Currencies that are written as words. The full stop belongs to them. */
const COINS = "Rs\\.?|₨|S?Fr\\.|SFr|Fr|kr\\.?|RM|zł|Kč|Ft|руб\\.?|р\\.|грн\\.?|лв\\.?";
// Only real currency codes count in front: "INV-1001", "SKU 12" and "JAN 2024" are text or dates, not numbers.
const CODES = "USD|EUR|GBP|JPY|CHF|CAD|AUD|NZD|CNY|INR|SEK|NOK|DKK|ISK|PLN|CZK|HUF|RON|BGN|BRL|MXN|ARS|CLP|COP|ZAR|KRW|TRY|RUB|UAH|SGD|HKD|TWD|AED|SAR|QAR|KWD|EGP|MAD|ILS|THB|IDR|MYR|PHP|VND|PKR|BDT|NGN|KES";
/** "10 MAY" and "3 MON" are dates that lost their year, not amounts with a unit. */
const CALENDAR = "JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC|MON|TUE|WED|THU|FRI|SAT|SUN";

const SIZES: [words: string, size: number][] = [
  ["k|K|tsd|Tsd|TSD|thousand|tausend|Tausend|тыс|тис|tys|千|천", 1e3],
  ["万|萬|만", 1e4],
  ["lakhs?|lacs?|Lakhs?|Lacs?|लाख|লাখ", 1e5],
  ["M|mn|Mn|mio|Mio|MIO|mln|Mln|millions?|Millions?|Millionen|millones|millón|milioni|milione|milhões|milhão|miljoen|млн|मिलियन|juta|triệu|百万|백만", 1e6],
  ["crores?|Crores?|cr|Cr|करोड़|কোটি", 1e7],
  ["억|億|亿", 1e8],
  ["B|bn|Bn|BN|billions?|Billions?|mrd|Mrd|MRD|md|Md|mld|Mld|Milliarden?|milliards?|miljard|miliardi|miliardo|milyar|miliar|tỷ|млрд", 1e9],
  ["tn|trn|trillions?|Billionen|Bio|bio|трлн|兆|조", 1e12],
];
const sizes = SIZES.map(([words, size]): [RegExp, number] => [new RegExp(`^(.*\\d)\\s?(?:${words})\\.?$`), size]);

/** Units of measurement. A letter alone is only one when it cannot be a name: 5A and 5B are classes at a school. */
const UNITS =
  "kg|g|mg|µg|μg|lbs?|oz|t|km|m|cm|mm|µm|μm|nm|mi|yd|ft|km²|m²|cm²|ha|m³|l|ml|mL|cl|hl|km/h|mph|m/s|°[CF]?|℃|℉|[kMGT]?Wh|[kMG]W|kJ|MJ|kcal|cal|[kMG]Hz|Hz|bar|m?bar|k?Pa|hPa|psi|dB|ppm|ppb|‰|bps|pp|h|hrs?|min|s|sec|ms|[kKMGTP]B|[KMGT]iB|[kMG]bit/s|[KMG]bps|px|rpm|bpm|pcs|Stk\\.?";
const measured = new RegExp(`^(.*\\d)(\\s?)(${UNITS})$`);

const MARKS: Record<string, string> = { "\u066b": ".", "\u066c": ",", "\u060c": ",", "\uff0c": ",", "\uff0e": ".", "\u066a": "%", "\uff05": "%", "\u2032": "'", "\u2019": "'", "\u02bc": "'", "\u00b4": "'" };

/** The digits of other scripts as 0 to 9, and their marks with them. Hidden signs for the direction of the text go. */
export function latin(text: string): string {
  if (!/[^\u0020-\u007e]/.test(text)) return text;
  return text
    .replace(/[\u200e\u200f\u061c\u2066-\u2069]/g, "")
    .replace(/[\u00a0\u202f\u2009\u2007]/g, " ")
    .replace(/[\u066b\u066c\u060c\uff0c\uff0e\u066a\uff05\u2032\u2019\u02bc\u00b4]/g, (mark) => MARKS[mark])
    .replace(/[^\d\P{Nd}]/gu, (digit) => {
      // Every script has its ten digits in a row, so the place in the row is the value.
      let value = 0;
      for (let at = (digit.codePointAt(0) ?? 0) - 1; /\p{Nd}/u.test(String.fromCodePoint(at)); at--) value++;
      return String(value % 10);
    });
}

interface Peeled {
  body: string;
  negative: boolean;
  prefix: string;
  suffix: string;
  multiplier: number;
  /** A unit of measurement stands behind it. */
  unit: boolean;
  /** The marks of this script can only be read one way. */
  style?: NumberStyle;
}

const NAKED = /^(?=.*\d)[\d.,' ]+(?:[eE][-+]?\d+)?$/;
const PLAIN_ZERO = new RegExp(`^(?:[${CUR}]\\s*[-−–—]|[-−–—]\\s*[${CUR}])$`);
const FRONT = new RegExp(`^([${CUR}]|[A-Z]{1,2}\\$|(?:${CODES})(?=[\\s\\d.,-])|(?:${COINS})(?=\\s*[-−–(]?\\s*\\d))\\s*`);
const BACK = new RegExp(`\\s*(%|[${CUR}]|${COINS}|(?!(?:${CALENDAR})$)[A-Z]{3})$`);

/** Peels sign, currency, percent, unit and "million" off a cell, leaving the digits and separators. */
function peel(raw: string): Peeled | null {
  const script = /[\u066b\u066c]/.test(raw);
  let s = latin(raw.trim());
  if (!s || s.length > 40) return null;
  const out: Peeled = { body: "0", negative: false, prefix: "", suffix: "", multiplier: 1, unit: false, style: script ? "dot" : undefined };
  // Excel's Accounting format shows zero as "$ -" or "- €".
  if (PLAIN_ZERO.test(s)) return out;
  const takeParens = () => {
    if (!/^\(.+\)$/.test(s)) return;
    out.negative = !out.negative;
    s = s.slice(1, -1).trim();
  };
  const takeSign = () => {
    const sign = /^[-−–+]\s*/.exec(s);
    if (!sign) return;
    if (sign[0][0] !== "+") out.negative = !out.negative;
    s = s.slice(sign[0].length);
  };
  const takeEnd = () => {
    // 1'234.– has no cents, and accounts write 1.234,56- for a loss.
    s = s.replace(/(\d)[.,]\s?[-–—]{1,2}$/, "$1");
    const loss = /^(.*\d)\s?[-−–]$/.exec(s);
    if (!loss) return;
    out.negative = !out.negative;
    s = loss[1];
  };
  takeParens();
  takeSign();
  // Turkish and Arabic can put it first: %50.
  if (/^%\s?[-−–+]?\d/.test(s)) s = `${s.slice(1).trim()}%`;
  const front = FRONT.exec(s);
  if (front) {
    out.prefix = /^[\p{L}.]{2,}$/u.test(front[1]) ? `${front[1]} ` : front[1];
    s = s.slice(front[0].length);
    takeParens();
  }
  takeSign();
  takeEnd();
  const back = BACK.exec(s);
  if (back) {
    out.suffix = back[1] === "%" ? "%" : ` ${back[1]}`;
    s = s.slice(0, back.index);
    takeParens();
    takeEnd();
  }
  if (!NAKED.test(s)) {
    const size = sizes.find(([words]) => words.test(s));
    // £4.1m are millions. 4.1m alone may be metres, and the column decides.
    const money = (out.prefix !== "" || out.suffix !== "") && out.suffix !== "%" ? /^(.*\d)\s?m$/.exec(s) : null;
    if (size) {
      out.multiplier = size[1];
      s = (size[0].exec(s) as RegExpExecArray)[1];
    } else if (money) {
      out.multiplier = 1e6;
      s = money[1];
    } else if (!out.suffix) {
      const unit = measured.exec(s);
      if (!unit) return null;
      out.unit = true;
      out.suffix = (unit[2] ? " " : "") + unit[3];
      s = unit[1];
    }
    s = s.trim();
  }
  if (!NAKED.test(s)) return null;
  // Spaces and apostrophes are only allowed as thousands separators.
  const mantissa = s.replace(/[eE][-+]?\d+$/, "");
  if (/[ ']/.test(mantissa)) {
    if (!/^\d{1,3}(?:[ ']\d{3})+(?:[.,]\d+)?$/.test(mantissa)) return null;
    s = s.replace(/[ ']/g, "");
  }
  out.body = s;
  return out;
}

/* ------------------------------------------------------------------ separators */

/** 12,34,567: the last three, and pairs before them. */
const INDIAN = /^\d{1,2}(?:,\d{2})+,\d{3}(?:\.\d+)?$/;

/** Which decimal mark a number must be using, or "either" when it could be both. */
function styleOf(body: string): NumberStyle | "either" | null {
  const b = body.replace(/[eE][-+]?\d+$/, "");
  const dots = b.split(".").length - 1;
  const commas = b.split(",").length - 1;
  if (!dots && !commas) return /^\d+$/.test(b) ? "either" : null;
  if (INDIAN.test(b)) return "dot";
  if (dots && commas) {
    if (b.lastIndexOf(".") > b.lastIndexOf(",")) return /^\d{1,3}(,\d{3})+\.\d+$/.test(b) ? "dot" : null;
    return /^\d{1,3}(\.\d{3})+,\d+$/.test(b) ? "comma" : null;
  }
  const sep = dots ? "." : ",";
  const asThousands = sep === "," ? "dot" : "comma";
  const asDecimal = sep === "." ? "dot" : "comma";
  const grouped = new RegExp(`^\\d{1,3}(\\${sep}\\d{3})+$`).test(b);
  if (dots + commas > 1) return grouped ? asThousands : null;
  const [whole, frac] = b.split(sep);
  if (!/^\d*$/.test(whole) || !/^\d+$/.test(frac)) return null;
  if (grouped && whole !== "0") return "either";
  return asDecimal;
}

function toNumber(body: string, style: NumberStyle): { value: number; decimals: number } | null {
  const expMatch = /[eE][-+]?\d+$/.exec(body);
  const exp = expMatch ? expMatch[0] : "";
  const mantissa = exp ? body.slice(0, -exp.length) : body;
  const attempt = (st: NumberStyle) => {
    const T = st === "dot" ? "," : ".";
    const D = st === "dot" ? "." : ",";
    const m = new RegExp(`^(?:\\d{1,3}(?:\\${T}\\d{3})+|\\d*)(?:\\${D}(\\d*))?$`).exec(mantissa) ?? (st === "dot" ? INDIAN.exec(mantissa) : null);
    if (!m) return null;
    const value = Number(mantissa.split(T).join("").replace(D, ".") + exp);
    return Number.isFinite(value) ? { value, decimals: (mantissa.split(D)[1] ?? "").length } : null;
  };
  return attempt(style) ?? attempt(style === "dot" ? "comma" : "dot");
}

/* ------------------------------------------------------------------ one cell */

export interface ParsedNumber {
  value: number;
  prefix: string;
  suffix: string;
  decimals: number;
  /** Written with "k", "Mio." or "lakh". */
  sized: boolean;
  /** The suffix is a unit of measurement. */
  unit: boolean;
}

/** Every edit reads the whole table again, and most cells have not changed. */
export function remember<T>(read: (raw: string) => T): (raw: string) => T {
  const known = new Map<string, T>();
  return (raw) => {
    if (known.has(raw)) return known.get(raw) as T;
    const result = read(raw);
    if (known.size > 60_000) known.clear();
    known.set(raw, result);
    return result;
  };
}

function readNumber(raw: string, style: NumberStyle): ParsedNumber | null {
  const parts = peel(raw);
  const n = parts && toNumber(parts.body, parts.style ?? style);
  if (!n) return null;
  const sized = parts.multiplier !== 1;
  // toPrecision drops the floating-point residue of 4.1 × 1e6 (4099999.9999999995).
  const value = Number(((parts.negative ? -n.value : n.value) * parts.multiplier).toPrecision(15));
  return { value: value === 0 ? 0 : value, prefix: parts.prefix, suffix: parts.suffix, decimals: sized ? 0 : n.decimals, sized, unit: parts.unit };
}

const numberIn: Record<NumberStyle, (raw: string) => ParsedNumber | null> = {
  dot: remember((raw) => readNumber(raw, "dot")),
  comma: remember((raw) => readNumber(raw, "comma")),
};
/** The number in a cell with its currency or percent sign, or null when it is something else. */
export const parseNumber = (raw: string, style: NumberStyle): ParsedNumber | null => numberIn[style](raw);

/* ------------------------------------------------------------------ the whole table */

export interface Notation {
  style: NumberStyle;
  /** A number that could be read both ways, when nothing in the table settles it: 1.250 is 1,250 or one and a quarter. */
  open: string | null;
}

/**
 * Votes across the table: do the numbers use 1,234.5 or 1.234,5? When they all look like 1.250, whole numbers beside
 * them tell that the mark stands between thousands. After that, the place counts where the table came from.
 */
export function readNotation(rows: string[][], home?: NumberStyle): Notation {
  let [dot, comma, seen] = [0, 0, 0];
  let open: { cell: string; mark: string } | null = null;
  const unsettled = new Set<number>();
  const small = new Set<number>();
  outer: for (const row of rows) {
    for (let c = 0; c < row.length; c++) {
      const cell = row[c];
      if (!/\d/.test(cell)) continue;
      const parts = peel(cell);
      if (!parts || parts.style) continue;
      const style = styleOf(parts.body);
      if (style === "dot") dot++;
      else if (style === "comma") comma++;
      else if (style === "either" && /^\d{1,3}$/.test(parts.body)) small.add(c);
      else if (style === "either" && /[.,]/.test(parts.body)) {
        unsettled.add(c);
        open ??= { cell, mark: parts.body.includes(".") ? "." : "," };
      }
      if (++seen > 8000) break outer;
    }
  }
  if (dot !== comma) return { style: comma > dot ? "comma" : "dot", open: null };
  if (!open) return { style: home ?? "dot", open: null };
  const thousands: NumberStyle = open.mark === "," ? "dot" : "comma";
  const beside = [...unsettled].some((c) => small.has(c));
  const own = home ?? "dot";
  // Thousands in the marks of the visitor's own place need no question. Everything else does.
  return beside || own === thousands ? { style: thousands, open: own === thousands ? null : open.cell } : { style: own, open: open.cell };
}

/** A number typed into a field: 4,000 beside an axis that says 4,000 is four thousand, and 0,5 is a half anywhere. */
export const readTyped = (text: string, style: NumberStyle): number | null => parseNumber(text, readNotation([[text]], style).style)?.value ?? null;

/** How the numbers of a table are written, so that a chart can print them the same way. Null when none has a separator. */
export function separatorsIn(rows: string[][], style: NumberStyle): Separators | null {
  let found: Separators | null = null;
  let seen = 0;
  for (const row of rows) {
    for (const cell of row) {
      if (!/\d/.test(cell) || seen++ > 8000) continue;
      const parts = peel(cell);
      if (!parts) continue;
      const text = latin(cell);
      if (/\d'\d{3}/.test(text)) return "1\u2019234.5";
      if (INDIAN.test(parts.body)) return "12,34,567.8";
      if (/\d \d{3}(?!\d)/.test(text)) return style === "comma" ? "1 234,5" : "1 234.5";
      if (/[.,]/.test(parts.body)) found ??= style === "comma" ? "1.234,5" : "1,234.5";
    }
  }
  return found;
}
