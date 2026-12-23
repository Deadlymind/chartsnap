"use client";
import Link from "next/link";
import { useEffect, useMemo, useState, type ClipboardEvent, type CSSProperties, type KeyboardEvent } from "react";
import { t } from "@/i18n";
import { draw, readDoc, textScaleFor } from "@/lib/chart/draw";
import { rankFits } from "@/lib/chart/fits";
import { isBlank, parseNumber, tableOf } from "@/lib/chart/parse";
import { handOver } from "@/lib/chart/storage";
import { extent } from "@/lib/chart/stats";
import { switchType } from "@/lib/chart/switch";
import { thumbnail } from "@/lib/chart/thumb";
import { CHART_TYPES, type Dataset } from "@/lib/chart/types";
import { useLocale } from "@/use-locale";
import { ChartView } from "../chart/ChartView";
import { useMeasure } from "../chart/measure";
import { useSize } from "../chart/useSize";
import { KINDS, useDesk } from "./Desk";
import { Grips } from "./Grips";
import { useCarry } from "./useCarry";
import "./hero.css";

/** The axis ends a little beyond the longest bar, so that there is room to pull it further. */
function headroom(ds: Dataset): [low: number, high: number] {
  const beyond = (size: number) => {
    const step = 5 * 10 ** (Math.floor(Math.log10(size)) - 1);
    return Math.ceil((size * 1.15) / step) * step;
  };
  const [low, high] = extent([0, 10, ...ds.columns[1].num]);
  return [low < 0 ? -beyond(-low) : 0, beyond(high)];
}

export function Hero() {
  const { doc, changed, setValue, setType, tell, reset } = useDesk();
  const carry = useCarry();
  const lang = useLocale();
  const measure = useMeasure();
  const [frame, size] = useSize<HTMLDivElement>({ width: 1036, height: 470 });
  /** The ends of the axis while a bar is pulled: the scale stands still under the pointer. */
  const [held, setHeld] = useState<[low: number, high: number] | null>(null);
  const [near, setNear] = useState<number | null>(null);
  const [said, setSaid] = useState("");

  const reading = useMemo(() => readDoc(doc, lang), [doc, lang]);
  const { ds, found, spec } = reading;
  const [months, sales] = ds.columns;
  const headline = spec.title || t("Umbrella sales, month by month");
  const type = spec.type;
  const [low, top] = held ?? headroom(ds);
  const scene = useMemo(
    () =>
      draw(reading, measure, {
        ...size,
        theme: "page",
        title: "",
        subtitle: "",
        source: "",
        legend: "none",
        margin: 0,
        textScale: textScaleFor(size.width, size.height, size.width < 600 ? 12.5 : 15),
        // Bars with numbers of their own go without a scale. Here it stays, to pull them by.
        grid: type === "column" ? "horizontal" : type === "bar" ? "vertical" : "auto",
        labels: "on",
        labelAt: "foot",
        ...(type === "donut" ? {} : { axisMin: low, axisMax: top }),
      }),
    [reading, measure, size, low, top, type],
  );
  const fits = useMemo(() => rankFits(ds, doc.spec), [ds, doc.spec]);
  const thumbs = useMemo(() => KINDS.map((kind) => ({ __html: thumbnail(ds, { ...spec, ...switchType(spec, ds, kind) }, 76, 44) })), [ds, spec]);

  // Only the last of a run of headlines is read out.
  useEffect(() => {
    if (!changed) return;
    const timer = setTimeout(() => setSaid(headline), 700);
    return () => clearTimeout(timer);
  }, [headline, changed]);

  const nudge = (event: KeyboardEvent<HTMLInputElement>, row: number) => {
    const step = event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const now = ds.columns[1].num[row] ?? 0;
    const next = Number((now + step * (event.shiftKey ? 10 : 1)).toPrecision(12));
    // Nobody sells fewer than no umbrellas, unless somebody typed it.
    setValue(row, String(now < 0 ? next : Math.max(0, next)));
  };

  /** Copied numbers run down the column. A table with more in it needs the editor. */
  const paste = (event: ClipboardEvent<HTMLInputElement>, row: number) => {
    const table = tableOf(event.clipboardData.getData("text/plain"));
    const { rows } = table;
    if (rows.length === 0 || (rows.length === 1 && rows[0].length === 1)) return;
    event.preventDefault();
    const column = rows.length <= sales.raw.length - row && rows.every((line) => line.length === 1 && (isBlank(line[0]) || parseNumber(line[0], "dot")));
    if (column) setValue(row, ...rows.map(([text]) => text));
    else carry(table);
  };

  const others = found.filter((f) => f.title !== headline).slice(0, 3);
  const texts = doc.data.cells.slice(1).map((line) => line[1]);
  return (
    <section className="hero" aria-labelledby="lead">
      <div className="banner">
        <p className="headline" translate="no" style={{ "--n": Math.max(24, headline.length) } as CSSProperties}>
          <span key={headline}>{headline}</span>
        </p>
        <div className="lead">
          <h1 id="lead">A chart maker that reads your numbers and writes the headline.</h1>
          <Link href="/editor/" className="btn" data-tone="main" data-size="large">
            Make a chart
          </Link>
        </div>
      </div>

      <div className="desk">
        <div className="column">
          <div className="copy">
            <table className="ledger">
              <thead>
                <tr>
                  <th scope="col" translate="no">
                    {months.name}
                  </th>
                  <th scope="col" translate="no">
                    {sales.name}
                  </th>
                </tr>
              </thead>
              <tbody>
                {months.raw.map((month, row) => {
                  const text = doc.data.cells[row + 1][1];
                  return (
                    <tr key={row}>
                      <th scope="row" translate="no">
                        {month}
                      </th>
                      <td>
                        <input
                          inputMode="decimal"
                          autoComplete="off"
                          value={text}
                          aria-label={`${sales.name}, ${month}`}
                          aria-invalid={sales.num[row] === null && text.trim() !== "" ? true : undefined}
                          onFocus={(event) => {
                            event.currentTarget.select();
                            setNear(row);
                          }}
                          onBlur={() => setNear(null)}
                          onChange={(event) => setValue(row, event.currentTarget.value)}
                          onKeyDown={(event) => nudge(event, row)}
                          onPaste={(event) => paste(event, row)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="hint">
              {changed ? (
                <button type="button" className="link" onClick={reset}>
                  Put the numbers back
                </button>
              ) : (
                "Change a number, or pull a bar."
              )}
            </p>
          </div>

          <div className="also">
            <h2>Other headlines in the same numbers</h2>
            <ul>
              {others.map((f) => (
                <li key={f.id}>
                  <button type="button" className="link" translate="no" onClick={() => tell(f === found[0] ? "auto" : f.id)}>
                    {f.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="column">
          <div className="picture" ref={frame}>
            <ChartView scene={scene} font="franklin" motion={held === null ? 260 : 0} moves={[doc, low, top]}>
              {type === "donut" ? null : (
                <Grips
                  scene={scene}
                  texts={texts}
                  near={near}
                  onStart={(row) => {
                    setHeld(scene.axis ? [scene.axis.min, scene.axis.max] : [low, top]);
                    setNear(row);
                  }}
                  onPull={(row, value) => setValue(row, String(value))}
                  onEnd={() => {
                    setHeld(null);
                    setNear(null);
                  }}
                />
              )}
            </ChartView>
          </div>

          <div className="turns">
            <fieldset className="kinds">
              <legend className="sr">Kind of chart</legend>
              {KINDS.map((kind, i) => (
                <label key={kind}>
                  <input type="radio" name="kind" value={kind} checked={type === kind} onChange={() => setType(kind)} />
                  <span className="thumb" dangerouslySetInnerHTML={thumbs[i]} />
                  <span translate="no">{t(CHART_TYPES.find((item) => item.id === kind)?.label ?? kind)}</span>
                </label>
              ))}
            </fieldset>
            <Link href="/editor/" className="btn" onClick={() => handOver(doc)}>
              Open this in the editor
            </Link>
            <p className="fit" translate="no">
              {fits.find((fit) => fit.type === type)?.reason}
            </p>
          </div>
        </div>
      </div>
      <p className="sr" role="status" translate="no">
        {said}
      </p>
    </section>
  );
}
