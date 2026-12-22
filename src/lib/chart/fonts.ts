/** Puts the letters a chart uses into its file, so that it looks the same on a computer without the font. */
import { FONTS } from "./render/context";
import type { FontId } from "./types";

/** The one family that comes with the app. The others are on nearly every computer already. */
export const EMBEDDED: FontId = "franklin";
const FAMILY = "Libre Franklin";
/** The family of the page for Arabic, Bengali and Devanagari letters. */
export const SCRIPTS = '"Loadout Script"';

interface Face {
  url: string;
  weight: string;
  range: string;
}

/** True when a character lies in a CSS unicode-range such as "U+0000-00FF, U+0131". */
export function inRange(code: number, range: string): boolean {
  if (!range.trim()) return true;
  return range.split(",").some((part) => {
    const match = /U\+([0-9a-f?]+)(?:-([0-9a-f]+))?/i.exec(part.trim());
    if (!match) return false;
    const from = parseInt(match[1].replace(/\?/g, "0"), 16);
    const to = match[2] ? parseInt(match[2], 16) : parseInt(match[1].replace(/\?/g, "f"), 16);
    return code >= from && code <= to;
  });
}

/** The family name the page loaded the font under. */
export function pageFamily(): string {
  if (typeof document === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue("--font-franklin").trim();
}

function loadedFaces(): Face[] {
  const plain = (family: string) => family.replace(/["']/g, "").trim().toLowerCase();
  const wanted = [plain(pageFamily().split(",")[0] ?? ""), plain(SCRIPTS)];
  const faces: Face[] = [];
  if (!wanted[0]) return faces;
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const { style } = rule;
      if (!wanted.includes(plain(style.getPropertyValue("font-family")))) continue;
      const source = /url\((["']?)(.*?)\1\)/.exec(style.getPropertyValue("src"));
      if (source) faces.push({ url: new URL(source[2], sheet.href ?? document.baseURI).href, weight: style.getPropertyValue("font-weight") || "100 900", range: style.getPropertyValue("unicode-range") });
    }
  }
  return faces;
}

const loaded = new Map<string, Promise<string>>();
function asDataUrl(url: string): Promise<string> {
  let file = loaded.get(url);
  if (!file) {
    file = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error(String(response.status));
      const bytes = new Uint8Array(await response.arrayBuffer());
      let text = "";
      for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return `data:font/woff2;base64,${btoa(text)}`;
    });
    // A failed download may work the next time.
    file.catch(() => loaded.delete(url));
    loaded.set(url, file);
  }
  return file;
}

/** The @font-face rules for the characters in `text`, or "" when the chart uses a font of the computer. */
export async function fontRules(font: FontId, text: string): Promise<string> {
  if (font !== EMBEDDED || !(font in FONTS)) return "";
  const codes = [...new Set(Array.from(text, (ch) => ch.codePointAt(0) ?? 0))].filter((code) => code > 32);
  const faces = loadedFaces().filter((face) => codes.some((code) => inRange(code, face.range)));
  try {
    const rules = await Promise.all(faces.map(async (face) => `@font-face{font-family:"${FAMILY}";font-weight:${face.weight};${face.range ? `unicode-range:${face.range};` : ""}src:url(${await asDataUrl(face.url)}) format("woff2")}`));
    return rules.join("\n");
  } catch {
    // Without the font the chart falls back to the next one in its list, which is better than no file.
    return "";
  }
}
