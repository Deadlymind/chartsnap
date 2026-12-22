"use client";
import { useDeferredValue, useMemo } from "react";
import { t } from "@/i18n";
import { rankFits, type Fit } from "@/lib/chart/fits";
import { exampleThumb } from "@/lib/chart/examples";
import { switchType } from "@/lib/chart/switch";
import { sampleRows, thumbnail } from "@/lib/chart/thumb";
import { CHART_TYPES, type ChartType } from "@/lib/chart/types";
import { useWork } from "./work";

type Thumbs = Map<ChartType, { __html: string }>;
const [WIDE, HIGH] = [60, 38];

/** What each kind looks like with a table that suits it, for a desk without numbers. Drawn once. */
let examples: Thumbs | null = null;
const drawExamples = (): Thumbs => (examples ??= new Map(CHART_TYPES.map(({ id }) => [id, { __html: exampleThumb(id, WIDE, HIGH) }])));

/** From this score on a kind of chart suits the table. */
const GOOD = 50;

/** Every kind of chart with this very table in it, the best fit first, and one line that says why. */
export function KindRail() {
  const { ds, spec, told, set } = useWork();
  const empty = ds.totalRows === 0;
  const fits = useMemo(() => (empty ? CHART_TYPES.map(({ id, hint }): Fit => ({ type: id, score: 0, reason: t(hint) })) : rankFits(ds, spec)), [empty, ds, spec]);
  // Fourteen small charts can wait until the large one is done.
  const late = useDeferredValue(told);
  const thumbs = useMemo((): Thumbs => {
    if (empty) return drawExamples();
    const few = sampleRows(ds);
    return new Map(CHART_TYPES.map(({ id }) => [id, { __html: thumbnail(few, { ...late, ...switchType(late, ds, id) }, WIDE, HIGH) }]));
  }, [empty, ds, late]);

  const row = (fit: Fit) => (
    <label key={fit.type}>
      <input type="radio" name="kind" value={fit.type} checked={spec.type === fit.type} onChange={() => set(switchType(spec, ds, fit.type))} />
      <span className="thumb" dangerouslySetInnerHTML={thumbs.get(fit.type)} />
      <span>
        <strong translate="no">{t(CHART_TYPES.find((kind) => kind.id === fit.type)?.label ?? fit.type)}</strong>
        <small translate="no">{fit.reason}</small>
      </span>
    </label>
  );
  const good = fits.filter((fit) => fit.score >= GOOD);
  const rest = fits.filter((fit) => fit.score < GOOD);
  return (
    <div className="kinds-rail" role="radiogroup" aria-label="Kind of chart">
      <h2>{good.length > 0 ? "Fits this table" : "Kind of chart"}</h2>
      {good.map(row)}
      {good.length > 0 ? <h2>Fits less well</h2> : null}
      {rest.map(row)}
    </div>
  );
}
