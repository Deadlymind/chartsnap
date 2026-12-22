"use client";
import { useMemo, useState } from "react";
import { t } from "@/i18n";
import { findStories } from "@/lib/chart/findings";
import { ROUTES, routes, spills, SPILLS, TEAPOTS, teapots, WORST } from "@/lib/chart/lessons";
import { presentData } from "@/lib/chart/presentation";
import { seenRatio } from "@/lib/chart/tilt";
import type { ChartSpec } from "@/lib/chart/types";
import { useLocale } from "@/use-locale";
import { FitChart } from "../chart/FitChart";
import { Slider } from "../ui/Slider";
import { TiltedPie, useTilted } from "./TiltedPie";
import "./corrections.css";

const print = (v: number, lang: string, digits = 1) => v.toLocaleString(lang, { maximumFractionDigits: digits, minimumFractionDigits: digits });
const percent = (share: number) => (share * 100).toFixed(0) + "%";

/** A chart on paper with a word above it that says which version this is. */
function Print({ label, children, wrong = false }: { label: string; children: React.ReactNode; wrong?: boolean }) {
  return (
    <figure className="print" data-wrong={wrong || undefined}>
      <figcaption>{label}</figcaption>
      <div>{children}</div>
    </figure>
  );
}

/** An axis that starts wherever the author likes. */
function CutAxis() {
  const lang = useLocale();
  const [start, setStart] = useState(70);
  const seen = seenRatio(TEAPOTS.old, TEAPOTS.new, start);
  const real = TEAPOTS.new / TEAPOTS.old;
  const wrong = useMemo(
    (): Partial<ChartSpec> => ({ cut: true, axisMin: start, axisMax: start === 0 ? null : 76, title: "New teapot leaves the old one far behind", seeded: { title: true, subtitle: true }, focus: { series: [], keys: ["New teapot"] } }),
    [start],
  );
  const right = useMemo((): Partial<ChartSpec> => ({ title: "Both teapots pour well", seeded: { title: true, subtitle: true } }), []);
  return (
    <article className="correction" data-wide="">
      <div className="on-field">
        <h3>The axis that starts at 70</h3>
        <p translate="no">
          {start === 0
            ? t("From zero, the new bar is as much taller as the numbers say: {real} times. That is the honest chart.", { real: print(real, lang, 2) })
            : t("The new bar looks {seen} times as tall as the old one. The numbers say {real} times.", { seen: print(seen, lang), real: print(real, lang, 2) })}
        </p>
        <Slider label={t("The axis starts at")} value={start} min={0} max={70} unit="%" onChange={setStart} />
      </div>
      <Print label="As printed" wrong>
        <FitChart doc={teapots} patch={wrong} start={{ width: 430, height: 360 }} />
      </Print>
      <Print label="Corrected">
        <FitChart doc={teapots} patch={right} start={{ width: 430, height: 360 }} />
      </Print>
    </article>
  );
}

/** Two equal slices, one of them lying in front. */
function TiltedCorrection() {
  useLocale();
  const [tilt, setTilt] = useState(62);
  const slices = useTilted(tilt);
  const [front, back] = [slices[0], slices[1]];
  return (
    <article className="correction">
      <div className="on-field">
        <h3>The pie lying on its back</h3>
        <p translate="no">
          {tilt === 0
            ? t("Seen from above, both slices cover {share} of the pie, as they should.", { share: percent(front.ink) })
            : t("Tea and coffee are level at 30%. Lying in front, tea covers {front} of the coloured area and coffee {back}.", { front: percent(front.ink), back: percent(back.ink) })}
        </p>
        <Slider label={t("Tilt")} value={tilt} min={0} max={75} unit="°" onChange={setTilt} />
      </div>
      <div className="pair">
        <Print label="As printed" wrong>
          <TiltedPie tilt={tilt} names={SPILLS.map((s) => s.name)} />
        </Print>
        <Print label="Corrected">
          <FitChart doc={spills} start={{ width: 300, height: 330 }} px={12} />
        </Print>
      </div>
    </article>
  );
}

/** Eight loud lines, or one that is about something. */
function Rainbow() {
  const lang = useLocale();
  const [col, setCol] = useState(WORST);
  const ds = useMemo(() => presentData(routes.data, lang).ds, [lang]);
  const story = useMemo(() => findStories(ds, { ...routes.spec, series: [col] })[0], [ds, col]);
  const wrong = useMemo((): Partial<ChartSpec> => ({ title: "Delays by route", seeded: { title: true, subtitle: true }, legend: "bottom" }), []);
  const right = useMemo((): Partial<ChartSpec> => ({ title: story?.title ?? "", seeded: { subtitle: true }, focus: { series: [col], keys: [] }, legend: "none" }), [story, col]);
  return (
    <article className="correction">
      <div className="on-field">
        <h3>Eight colours, no message</h3>
        <p>When every line shouts, nobody hears the one that matters. Choose a route, and the chart says what happened to it.</p>
        <fieldset className="routes">
          <legend>Route in focus</legend>
          <div>
            {ROUTES.map((name, i) => (
              <label key={name}>
                <input type="radio" name="route" aria-label={t(name)} checked={col === i + 1} onChange={() => setCol(i + 1)} />
                <span translate="no">{name.slice(6)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="pair">
        <Print label="As printed" wrong>
          <FitChart doc={routes} patch={wrong} start={{ width: 300, height: 330 }} px={12} />
        </Print>
        <Print label="Corrected">
          <FitChart doc={routes} patch={right} start={{ width: 300, height: 330 }} px={12} motion={200} />
        </Print>
      </div>
    </article>
  );
}

export function Corrections() {
  return (
    <section className="corrections" aria-labelledby="corrections">
      <header className="on-field">
        <h2 id="corrections">The desk regrets these charts</h2>
        <p>Every number in them is true, and still they mislead. Beside each one stands the version that should have been printed.</p>
      </header>
      <CutAxis />
      <TiltedCorrection />
      <Rainbow />
    </section>
  );
}
