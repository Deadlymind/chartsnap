"use client";
import { useSyncExternalStore } from "react";
import { SCRIPTS, pageFamily } from "@/lib/chart/fonts";
import { FONTS } from "@/lib/chart/render";
import { createMeasure, estimateWidth, type Measure } from "@/lib/chart/svg";
import type { FontId } from "@/lib/chart/types";

/**
 * Text widths. The server and the first render use an estimate, so that both draw the same picture.
 * Once the fonts are in, a canvas measures with the letters that are on screen.
 */
let round = 0;
const ready = new Map<string, Measure>();
const listeners = new Set<() => void>();

function refresh(): void {
  round++;
  ready.clear();
  for (const listener of listeners) listener();
}

function listen(listener: () => void): () => void {
  const first = listeners.size === 0;
  listeners.add(listener);
  if (first) {
    if (round === 0) void Promise.all([400, 700, 900].map((weight) => document.fonts.load(`${weight} 20px ${pageFamily() || "sans-serif"}`))).then(refresh, refresh);
    // Another alphabet brings another font file.
    document.fonts.addEventListener("loadingdone", refresh);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) document.fonts.removeEventListener("loadingdone", refresh);
  };
}

function measureFor(font: FontId): Measure {
  if (round === 0) return estimateWidth;
  let measure = ready.get(font);
  if (!measure) {
    measure = createMeasure(font === "franklin" ? `${SCRIPTS}, ${pageFamily() || FONTS.franklin.stack}` : (FONTS[font] ?? FONTS.system).stack);
    ready.set(font, measure);
  }
  return measure;
}

const estimate = () => estimateWidth;

export const useMeasure = (font: FontId = "franklin"): Measure => useSyncExternalStore(listen, () => measureFor(font), estimate);
