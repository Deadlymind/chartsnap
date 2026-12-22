export type PaletteKind = "categorical" | "sequential" | "diverging";

export interface Palette {
  id: string;
  name: string;
  kind: PaletteKind;
  note: string;
  /** Categorical: the series colours in order. Sequential and diverging: ramp stops, low to high. */
  colors: string[];
  /** Categorical only: the same hues stepped for a dark background. */
  dark?: string[];
}

export const PALETTES: Palette[] = [
  {
    id: "snap",
    name: "Snap",
    kind: "categorical",
    note: "Default. Ordered so neighbouring colours stay distinct with colour-blindness.",
    colors: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"],
    dark: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"],
  },
  {
    id: "okabe",
    name: "Okabe-Ito",
    kind: "categorical",
    note: "The classic colour-blind-safe set used in scientific figures.",
    colors: ["#0072b2", "#e69f00", "#009e73", "#d55e00", "#56b4e9", "#cc79a7", "#f0e442", "#4d4d4d"],
    dark: ["#3d9bd6", "#e69f00", "#1fb58c", "#e2703a", "#56b4e9", "#cc79a7", "#f0e442", "#b3b3b3"],
  },
  {
    id: "tol",
    name: "Tol Bright",
    kind: "categorical",
    note: "Paul Tol's bright scheme, colour-blind safe.",
    colors: ["#4477aa", "#ee6677", "#228833", "#ccbb44", "#66ccee", "#aa3377", "#bbbbbb"],
  },
  {
    id: "ibm",
    name: "Signal",
    kind: "categorical",
    note: "Five strong hues from the IBM colour-blind-safe set.",
    colors: ["#648fff", "#785ef0", "#dc267f", "#fe6100", "#ffb000"],
  },
  {
    id: "focus",
    name: "Focus",
    kind: "categorical",
    note: "One accent colour, everything else grey. Put the series that matters first.",
    colors: ["#e4572e", "#7d838c", "#a3a8b0", "#c2c6cc", "#585d66", "#d9dce0"],
    dark: ["#f0683f", "#8f959e", "#6c727b", "#b4b9c0", "#52575f", "#d0d3d8"],
  },
  {
    id: "blues",
    name: "Blues",
    kind: "sequential",
    note: "One hue, light to dark.",
    colors: ["#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"],
  },
  {
    id: "teals",
    name: "Teals",
    kind: "sequential",
    note: "One hue, light to dark.",
    colors: ["#d2f1ec", "#a3e0d7", "#6ccbbf", "#34b3a5", "#149487", "#0b746b", "#07544f"],
  },
  {
    id: "ambers",
    name: "Ambers",
    kind: "sequential",
    note: "One hue, light to dark.",
    colors: ["#fdebc8", "#fbd28f", "#f7b657", "#ee962b", "#d5761a", "#ad5a14", "#7f4110"],
  },
  {
    id: "viridis",
    name: "Viridis",
    kind: "sequential",
    note: "Perceptually even and colour-blind safe, yellow to purple.",
    colors: ["#fde725", "#a0da39", "#4ac16d", "#1fa187", "#277f8e", "#365c8d", "#46327e", "#440154"],
  },
  {
    id: "greys",
    name: "Greys",
    kind: "sequential",
    note: "For print in black and white.",
    colors: ["#ececec", "#d0d0d0", "#ababab", "#858585", "#616161", "#404040", "#222222"],
  },
  {
    id: "bluered",
    name: "Blue to red",
    kind: "diverging",
    note: "Two poles around a neutral middle.",
    colors: ["#1757ac", "#338ced", "#9dc8f7", "#eaeaea", "#f4a9a4", "#ec4647", "#b42a2c"],
  },
  {
    id: "tealbrown",
    name: "Teal to brown",
    kind: "diverging",
    note: "Colour-blind safe, good for above and below a target.",
    colors: ["#01665e", "#35978f", "#a5dbd3", "#eaeaea", "#e3c88a", "#bf812d", "#8c510a"],
  },
  {
    id: "purplegreen",
    name: "Purple to green",
    kind: "diverging",
    note: "Colour-blind safe alternative.",
    colors: ["#762a83", "#9970ab", "#cfb5d9", "#eaeaea", "#b3dcae", "#5aae61", "#1b7837"],
  },
];

export const getPalette = (id: string): Palette => PALETTES.find((p) => p.id === id) ?? PALETTES[0];

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h, 16);
  return Number.isNaN(n) ? [0, 0, 0] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const rgbToHex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");

export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

/** Colour at position t (0 to 1) along a list of evenly spaced stops. */
export function rampColor(stops: string[], t: number): string {
  const x = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  return mix(stops[i], stops[i + 1], x - i);
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** White or near-black, whichever reads better on the fill. */
export const inkOn = (fill: string) => (luminance(fill) > 0.42 ? "#0b0b0b" : "#ffffff");

/** n series colours from any palette. Sequential and diverging ramps are sampled evenly. */
export function seriesColors(id: string, n: number, theme: "light" | "dark"): string[] {
  const p = getPalette(id);
  if (p.kind === "categorical") {
    const list = theme === "dark" && p.dark ? p.dark : p.colors;
    return Array.from({ length: n }, (_, i) => list[i % list.length]);
  }
  if (n <= 1) return [rampColor(p.colors, p.kind === "sequential" ? 0.6 : 0.05)];
  const lo = p.kind === "sequential" ? 0.22 : 0;
  return Array.from({ length: n }, (_, i) => rampColor(p.colors, lo + ((1 - lo) * i) / (n - 1)));
}

/** The ramp a heatmap should use for a palette (categorical palettes fall back to Blues). */
export function heatStops(id: string): { stops: string[]; diverging: boolean } {
  const p = getPalette(id);
  if (p.kind === "categorical") return { stops: getPalette("blues").colors, diverging: false };
  return { stops: p.colors, diverging: p.kind === "diverging" };
}
