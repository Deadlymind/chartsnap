"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { presentData, presentSpec } from "@/lib/chart/presentation";
import { buildScene } from "@/lib/chart/render";
import { findSample, sampleDoc } from "@/lib/chart/samples";
import { estimateWidth, serialize } from "@/lib/chart/svg";
import type { ChartSpec } from "@/lib/chart/types";
import { cn } from "@/lib/utils";

/**
 * A sample chart drawn at build time by the same engine the editor uses, in a light and a dark
 * version so it follows the site theme.
 */
export function StaticChart({ sample, patch, className }: { sample: string; patch?: Partial<ChartSpec>; className?: string }) {
  const lang = useLocale();
  const found = findSample(sample);
  if (!found) return null;
  const doc = sampleDoc(found);
  const { ds } = presentData(doc.data, lang);
  const spec = presentSpec(doc.spec, ds, lang);
  const render = (theme: "light" | "dark") => {
    const scene = buildScene(ds, { ...spec, ...patch, theme }, estimateWidth);
    return { html: { __html: serialize(scene.svg, { interactive: false }) }, summary: scene.summary };
  };
  const light = render("light");
  const dark = render("dark");
  return (
    <div translate="no" role="img" aria-label={`${t("Example:")} ${light.summary}`} className={cn("chart-host", className)}>
      <div className="dark:hidden" dangerouslySetInnerHTML={light.html} />
      <div className="hidden dark:block" dangerouslySetInnerHTML={dark.html} />
    </div>
  );
}
