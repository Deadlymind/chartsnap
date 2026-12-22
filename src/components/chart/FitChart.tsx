"use client";
import { useMemo } from "react";
import { draw, readDoc, textScaleFor } from "@/lib/chart/draw";
import type { ChartDoc, ChartSpec } from "@/lib/chart/types";
import { useLocale } from "@/use-locale";
import { ChartView } from "./ChartView";
import { useMeasure } from "./measure";
import { useSize, type Size } from "./useSize";

interface Props {
  doc: ChartDoc;
  /** Changes for this picture only. */
  patch?: Partial<ChartSpec>;
  /** The size to draw before the page has been measured. */
  start: Size;
  /** Height of the axis labels in pixels. */
  px?: number;
  readable?: boolean;
  motion?: number;
}

/** A chart that is drawn again for the room it gets, so its words keep their size on every screen. */
export function FitChart({ doc, patch, start, px = 13, readable = false, motion = 0 }: Props) {
  const lang = useLocale();
  const measure = useMeasure();
  const [ref, size] = useSize<HTMLDivElement>(start);
  const reading = useMemo(() => readDoc(patch ? { ...doc, spec: { ...doc.spec, ...patch } } : doc, lang), [doc, patch, lang]);
  const scene = useMemo(() => draw(reading, measure, { ...size, theme: "page", textScale: textScaleFor(size.width, size.height, px) }), [reading, measure, size, px]);
  return (
    <div ref={ref} className="fit-chart">
      <ChartView scene={scene} font="franklin" readable={readable} motion={motion} moves={[doc, patch]} />
    </div>
  );
}
