import Link from "next/link";
import { CHART_TYPES, type ChartSpec } from "@/lib/chart/types";
import { SAMPLES, sampleDoc } from "@/lib/chart/samples";
import { FitChart } from "../chart/FitChart";
import type { Size } from "../chart/useSize";
import "./daily.css";

/** The articles on the page, with the room each chart gets on a wide screen. */
const PAGE: { id: string; start: Size; px?: number }[] = [
  { id: "revenue", start: { width: 720, height: 560 }, px: 15 },
  { id: "lunch", start: { width: 440, height: 300 } },
  { id: "channels", start: { width: 440, height: 250 } },
  { id: "shop", start: { width: 800, height: 380 } },
  { id: "meetings", start: { width: 360, height: 380 } },
  { id: "tickets", start: { width: 480, height: 330 } },
  { id: "budget", start: { width: 680, height: 330 } },
  { id: "drinks", start: { width: 360, height: 290 } },
  { id: "survey", start: { width: 360, height: 290 } },
  { id: "scores", start: { width: 360, height: 290 } },
];

/** The headline and the line under it are set in the page, so the chart leaves them out. */
const BARE: Partial<ChartSpec> = { title: "", subtitle: "", source: "", rule: false, margin: 0 };

export function DailyPlot() {
  return (
    <section className="daily" id="chart-types" aria-labelledby="daily">
      <div className="press">
        <header>
          <h2 id="daily">The Daily Plot</h2>
          <p>Every chart on this page is live. Choose one, and it opens in the editor with its numbers.</p>
        </header>
        {PAGE.map(({ id, start, px }) => {
          const sample = SAMPLES.find((s) => s.id === id);
          if (!sample) return null;
          const kind = CHART_TYPES.find((type) => type.id === sample.spec.type);
          return (
            <article key={id} data-story={id}>
              <h3>
                <Link href={`/editor/?sample=${id}`}>{sample.spec.title}</Link>
              </h3>
              <p>{sample.spec.subtitle}</p>
              <div className="plate" style={{ "--h": `${start.height}px` } as React.CSSProperties}>
                <FitChart doc={sampleDoc(sample)} patch={BARE} start={start} px={px ?? 12.5} />
              </div>
              <small>{kind?.label}</small>
            </article>
          );
        })}
      </div>

      <div className="index">
        <h2>Fourteen kinds, and what each is for</h2>
        <dl>
          {CHART_TYPES.map((type) => (
            <div key={type.id}>
              <dt>{type.label}</dt>
              <dd>{type.hint}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
