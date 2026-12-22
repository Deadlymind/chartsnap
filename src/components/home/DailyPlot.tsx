import Link from "next/link";
import { bestSample, exampleThumb } from "@/lib/chart/examples";
import { SAMPLES, sampleDoc } from "@/lib/chart/samples";
import { CHART_TYPES, type ChartSpec, type ChartType } from "@/lib/chart/types";
import { FitChart } from "../chart/FitChart";
import type { Size } from "../chart/useSize";
import "./daily.css";

/** The articles on the page, with the room each chart gets on a wide screen. */
const PAGE: { id: string; start: Size; px?: number; colors?: ChartSpec["colors"] }[] = [
  { id: "revenue", start: { width: 720, height: 560 }, px: 15 },
  { id: "lunch", start: { width: 440, height: 300 } },
  { id: "channels", start: { width: 440, height: 250 } },
  { id: "shop", start: { width: 800, height: 380 } },
  { id: "meetings", start: { width: 360, height: 380 } },
  { id: "tickets", start: { width: 480, height: 330 } },
  { id: "budget", start: { width: 680, height: 330 } },
  { id: "drinks", start: { width: 360, height: 290 } },
  // Nobody takes sides in the middle, so the middle is grey.
  { id: "survey", start: { width: 360, height: 290 }, colors: { 1: "var(--s1)", 2: "var(--quiet)", 3: "var(--s2)" } },
  { id: "scores", start: { width: 360, height: 290 } },
];

/** The headline and the line under it are set in the page, so the chart leaves them out. */
const BARE: Partial<ChartSpec> = { title: "", subtitle: "", source: "", rule: false, margin: 0 };

/** What each kind of chart has to say for itself. */
const ADS: Record<ChartType, string> = {
  column: "Room for a dozen rows with short names. Always starts at zero.",
  bar: "Takes long names and plenty of rows. Reads from the top.",
  line: "At its best with dates. Shows where things are heading.",
  area: "One amount over time, or several that add up.",
  combo: "Bars for the amounts, a line for the rate. Second axis if need be.",
  pie: "Up to six parts of one whole. No long tables, please.",
  donut: "A pie with the total in the middle.",
  scatter: "Two numbers for each row. Finds out if they move together.",
  bubble: "A scatter chart that brings a third number as the size.",
  histogram: "Twenty values or more. Shows where most of them fall.",
  heatmap: "A full table of numbers. Colour finds the high spots.",
  slope: "The same names, measured twice. Shows who gained and who lost.",
  waterfall: "Gains and losses one after the other, down to the total.",
  multiples: "Many series, one small chart each, all on one scale.",
};

export function DailyPlot() {
  return (
    <section className="daily" id="chart-types" aria-labelledby="daily">
      <div className="press">
        <header>
          <h2 id="daily">The Daily Plot</h2>
          <p>Every chart on this page is live. Choose one, and it opens in the editor with its numbers.</p>
        </header>
        {PAGE.map(({ id, start, px, colors }) => {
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
                <FitChart doc={sampleDoc(sample)} patch={colors ? { ...BARE, colors } : BARE} start={start} px={px ?? 12.5} />
              </div>
              <small>{kind?.label}</small>
            </article>
          );
        })}
      </div>

      <div className="ads">
        <h2>Fourteen charts seek suitable numbers</h2>
        <ul>
          {CHART_TYPES.map(({ id, label }) => (
            <li key={id}>
              <span className="thumb" aria-hidden="true" dangerouslySetInnerHTML={{ __html: exampleThumb(id, 52, 34) }} />
              <h3>
                <Link href={`/editor/?sample=${bestSample(id).id}&kind=${id}`}>{label}</Link>
              </h3>
              <p>{ADS[id]}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
