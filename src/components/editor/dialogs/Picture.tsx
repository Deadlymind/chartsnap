"use client";
import { useMemo } from "react";
import { draw, readDoc } from "@/lib/chart/draw";
import { serialize } from "@/lib/chart/svg";
import type { ChartDoc } from "@/lib/chart/types";
import { useLocale } from "@/use-locale";
import { useMeasure } from "../../chart/measure";

/** A chart as a small picture of itself. */
export function Picture({ doc }: { doc: ChartDoc }) {
  const lang = useLocale();
  const measure = useMeasure(doc.spec.font);
  const html = useMemo(() => ({ __html: serialize(draw(readDoc(doc, lang), measure).svg, { interactive: false }) }), [doc, lang, measure]);
  return <span className="mini" aria-hidden="true" dangerouslySetInnerHTML={html} />;
}
