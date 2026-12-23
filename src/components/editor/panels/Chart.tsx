"use client";
import { useMemo } from "react";
import { t } from "@/i18n";
import { labelsInOrder } from "@/lib/chart/calendar";
import { withoutNotesOn } from "@/lib/chart/document";
import { decimalMark } from "@/lib/chart/format";
import { keepsTime } from "@/lib/chart/gaps";
import { accentColor } from "@/lib/chart/palettes";
import { choicesOf, keyOf, namesOf, rowsOf } from "@/lib/chart/rows";
import { sumsIn } from "@/lib/chart/steps";
import { SINGLE_SERIES, type ChartSpec, type ChartType } from "@/lib/chart/types";
import { Check, Choice, Colour, Group, NumberField, Select, Text, type Option } from "../../ui/fields";
import { Slider } from "../../ui/Slider";
import { useWork } from "../work";

const is = (type: ChartType, ...list: ChartType[]) => list.includes(type);
/** Which columns are plotted, and how this kind of chart draws them. */
export function ChartPanel() {
  const { ds, spec, told, lit, scene, set } = useWork();
  const { type } = spec;
  const single = SINGLE_SERIES.includes(type);
  const xy = is(type, "scatter", "bubble");
  const x = spec.x === null ? null : (ds.columns[spec.x] ?? null);
  const columns: Option<string>[] = ds.columns.map((col) => ({ value: String(col.index), label: col.name, own: true }));
  const numbers = ds.columns.filter((col) => col.type === "number");
  const candidates = numbers.filter((col) => col.index !== spec.x);
  const chosen = spec.series.filter((i) => candidates.some((col) => col.index === i));
  const plotted = single ? chosen.slice(0, 1) : chosen;
  const colours = new Map(scene.series.map((series) => [series.col, series.color]));
  // What the headline is about wears the accent, unless it was given a colour of its own.
  const lead = told.focus ? (told.focus.series[0] ?? (plotted.length === 1 ? plotted[0] : undefined)) : undefined;
  if (lead !== undefined && !spec.colors[lead]) colours.set(lead, accentColor(told));
  // Without a choice the last column is the line.
  const picked = chosen.filter((i) => spec.lineSeries.includes(i));
  const lines = picked.length > 0 || chosen.length < 2 ? picked : [chosen[chosen.length - 1]];
  const axes = !is(type, "pie", "donut", "heatmap");
  const notation = decimalMark(spec.number) === "," ? "comma" : "dot";

  const toggle = (col: number, on: boolean) => {
    if (single) set({ series: [col, ...spec.series.filter((i) => i !== col)] });
    else if (on) set({ series: [...chosen, col].sort((a, b) => a - b) });
    else set({ series: chosen.filter((i) => i !== col), annotations: withoutNotesOn(spec, col) });
  };

  const names = namesOf(spec, ds);
  const rows = useMemo(() => choicesOf(names, ds.rowCount, lit?.keys), [ds, names, lit]);
  // Older charts know their rows by name only, and a name can stand for several of them.
  const shown = useMemo(() => (lit ? rowsOf(names, ds.rowCount, lit.keys).map((row) => keyOf(names, row)) : []), [ds, names, lit]);
  const sums = type === "waterfall" && plotted.length > 0 ? sumsIn(x?.raw ?? [], ds.columns[plotted[0]].num, spec.sums, ds.columns[plotted[0]].decimals) : null;
  const spaced = x !== null && (is(type, "line", "area", "multiples") ? x.type !== "text" || labelsInOrder(x.keys ?? x.raw) : is(type, "column", "combo") && spec.sort === "none" && keepsTime(x));
  const highlight = (patch: Partial<NonNullable<ChartSpec["focus"]>>) => {
    const next = { series: lit?.series ?? [], keys: lit?.keys ?? [], ...patch };
    set({ focus: next.series.length + next.keys.length > 0 ? next : null, story: spec.story && (spec.story.title || spec.story.mark) ? { ...spec.story, color: false } : null });
  };

  return (
    <>
      <Group title="Columns">
        <Select
          wide
          label={xy ? "X axis (numbers)" : type === "histogram" ? "Label column (not plotted)" : type === "heatmap" ? "Rows" : "Categories / X axis"}
          hint={xy && x?.type === "text" ? "This column is text. Pick a number column to position points." : undefined}
          value={spec.x === null ? "none" : String(spec.x)}
          options={[{ value: "none", label: "Row number" }, ...columns]}
          onChange={(value) => {
            const next = value === "none" ? null : Number(value);
            set({ x: next, series: spec.series.filter((i) => i !== next), focus: null });
          }}
        />
        <fieldset className="field" data-wide="">
          <legend>{single ? "Value column" : xy ? "Y axis (one or more)" : type === "heatmap" ? "Columns" : "Series to plot"}</legend>
          {candidates.length === 0 ? <p className="hint">No number columns found. Open the menu of a column in the table and set how it is read.</p> : null}
          <ul className="series">
            {candidates.map((col) => {
              const on = plotted.includes(col.index);
              const alone = on && plotted.length === 1;
              const asLine = lines.includes(col.index);
              return (
                <li key={col.index}>
                  {candidates.length === 1 && on ? (
                    <strong translate="no">{col.name}</strong>
                  ) : (
                    <label>
                      <input type={single ? "radio" : "checkbox"} name="series" className="check" checked={on} disabled={alone && !single} onChange={(event) => toggle(col.index, event.currentTarget.checked)} />
                      <span translate="no">{col.name}</span>
                    </label>
                  )}
                  {on && type === "combo" ? (
                    <select
                      className="select"
                      aria-label={t("Draw {column} as", { column: col.name })}
                      value={asLine ? "line" : "bar"}
                      onChange={(event) => {
                        const rest = lines.filter((i) => i !== col.index);
                        set({ lineSeries: event.currentTarget.value === "line" ? [...rest, col.index] : rest });
                      }}
                    >
                      <option value="bar">Bar</option>
                      <option value="line">Line</option>
                    </select>
                  ) : null}
                  {on && !is(type, "pie", "donut", "heatmap", "waterfall") ? (
                    <Colour code={false} label={t("Colour of {column}", { column: col.name })} value={colours.get(col.index) ?? "#2563a8"} onChange={(value) => set({ colors: { ...spec.colors, [col.index]: value } }, `colour-${col.index}`)} />
                  ) : null}
                </li>
              );
            })}
          </ul>
          {!single && candidates.length > 1 && plotted.length === 1 ? <p className="hint">One column has to stay on the chart.</p> : null}
          {told.focus && plotted.length > 1 && type !== "heatmap" ? <p className="hint">Only what the headline is about is in colour. The others get theirs when you remove the highlight.</p> : null}
        </fieldset>
        {type === "bubble" ? (
          <Select
            wide
            label="Bubble size"
            hint="Bubble area follows this column."
            value={spec.size === null ? "none" : String(spec.size)}
            options={[{ value: "none", label: "Same size" }, ...numbers.map((col) => ({ value: String(col.index), label: col.name, own: true }))]}
            onChange={(value) => set({ size: value === "none" ? null : Number(value) })}
          />
        ) : null}
        {xy ? (
          <Select
            wide
            label="Point names"
            hint="Shown in tooltips, and beside the points when there is room."
            value={spec.label === null ? "none" : String(spec.label)}
            options={[{ value: "none", label: "None" }, ...columns]}
            onChange={(value) => set({ label: value === "none" ? null : Number(value) })}
          />
        ) : null}
      </Group>

      {xy ? null : (
        <Group title="Drawing">
          {is(type, "column", "bar", "area", "combo") ? (
            <Choice
              label={type === "area" ? "Areas" : "Bars"}
              value={type === "combo" && spec.stack === "percent" ? "stacked" : spec.stack}
              options={[{ value: "none", label: type === "area" ? "Overlap" : "Grouped" }, { value: "stacked", label: "Stacked" }, ...(type === "combo" ? [] : [{ value: "percent" as const, label: "100%" }])]}
              onChange={(stack) => set({ stack })}
            />
          ) : null}
          {is(type, "column", "bar", "pie", "donut", "combo") ? (
            <Choice
              label="Order"
              value={spec.sort}
              options={[
                { value: "none", label: "As in data" },
                { value: "desc", label: "Largest first" },
                { value: "asc", label: "Smallest first" },
              ]}
              onChange={(sort) => set({ sort })}
            />
          ) : null}
          {type === "multiples" ? (
            <>
              <Choice
                label="Small charts"
                value={spec.panel}
                options={[
                  { value: "auto", label: "Automatic" },
                  { value: "line", label: "Line" },
                  { value: "column", label: "Column" },
                ]}
                onChange={(panel) => set({ panel })}
              />
              <Slider label="Charts in a row" hint="0 finds the best number for the size." min={0} max={8} value={spec.across} onChange={(across) => set({ across }, "across")} />
              <Check label="One scale for all" hint="Only then can heights be compared from chart to chart." checked={spec.sameScale} onChange={(sameScale) => set({ sameScale })} />
            </>
          ) : null}
          {is(type, "line", "area", "combo") ? (
            <>
              <Check label="Smooth lines" checked={spec.smooth} onChange={(smooth) => set({ smooth })} />
              <Check label="Show points" checked={spec.points} onChange={(points) => set({ points })} />
            </>
          ) : null}
          {spaced ? (
            <Choice
              label="Spacing along X"
              hint="By value leaves gaps where dates or numbers are missing."
              value={spec.xScale}
              options={[
                { value: "auto", label: "By value" },
                { value: "even", label: "Even" },
              ]}
              onChange={(xScale) => set({ xScale })}
            />
          ) : null}
          {type === "histogram" ? <Slider label="Number of bins" hint="0 is automatic. Bin edges are rounded to tidy numbers." min={0} max={40} value={spec.bins} onChange={(bins) => set({ bins }, "bins")} /> : null}
          {type === "waterfall" ? <Check label="Close with a bar for the total" checked={spec.closing} onChange={(closing) => set({ closing })} /> : null}
          {sums === null ? null : <Check label="Rows with the sum so far are totals" checked={sums} onChange={(on) => set({ sums: on ? "on" : "off" })} />}
          {type === "heatmap" ? <p className="hint">Pick a palette with one hue or two poles under Look to change the colour scale.</p> : null}
          {is(type, "pie", "donut") ? <p className="hint">Pies work best with up to six slices. With more than nine, the smallest are grouped as Other.</p> : null}
          {type === "slope" ? <p className="hint">Two columns are compared row by row. With more columns, the first and the last row are.</p> : null}
        </Group>
      )}

      {axes ? (
        <Group title="Axes">
          {type === "combo" ? <Check label="Second axis for lines" hint="Use when bars and lines have different units, such as money and percent." checked={scene.dual} onChange={(own) => set({ lineAxis: own ? "own" : "shared" })} /> : null}
          {is(type, "line", "scatter", "bubble", "combo", "multiples", "slope") ? <Check label="Start the value axis at zero" hint="Bars and areas always start at zero. Lines may zoom in on the change." checked={spec.zero} onChange={(zero) => set({ zero })} /> : null}
          {type === "histogram" ? null : (
            <>
              <NumberField label="Axis from" placeholder="Automatic" notation={notation} value={spec.axisMin} onChange={(axisMin) => set({ axisMin }, "axis-min")} />
              <NumberField label="Axis to" placeholder="Automatic" notation={notation} value={spec.axisMax} onChange={(axisMax) => set({ axisMax }, "axis-max")} />
            </>
          )}
          <Text wide label="X axis title" value={spec.xTitle} onChange={(xTitle) => set({ xTitle }, "x-title")} />
          <Text wide label="Y axis title" value={spec.yTitle} onChange={(yTitle) => set({ yTitle }, "y-title")} />
          {type === "combo" && scene.dual ? <Text wide label="Right axis title" value={spec.y2Title} onChange={(y2Title) => set({ y2Title }, "y2-title")} /> : null}
        </Group>
      ) : null}

      {is(type, "column", "line", "area", "combo", "scatter", "bubble") ? (
        <Group title="Trend">
          <Choice
            label="Trend"
            hideLabel
            value={spec.trend}
            options={[
              { value: "none", label: "None" },
              { value: "linear", label: "Straight line" },
              { value: "average", label: "Moving average" },
            ]}
            onChange={(trend) => set({ trend })}
          />
          {spec.trend === "average" ? <Slider label="Points in the average" min={2} max={Math.max(3, Math.min(52, ds.rowCount))} value={spec.window} onChange={(window) => set({ window }, "window")} /> : null}
          {spec.trend === "linear" ? <Check label="Print the equation on the chart" checked={spec.equation} onChange={(equation) => set({ equation })} /> : null}
          {spec.trend === "none" || scene.trends.length > 0 || (spec.sort !== "none" && is(type, "column", "combo")) ? null : spec.trend === "average" ? (
            <p className="hint">There are too few numbers for this average.</p>
          ) : (
            <p className="hint">A trend line needs at least three numbers.</p>
          )}
          {scene.trends.length > 0 ? (
            <dl className="trends" data-wide="" translate="no">
              {scene.trends.map((trend) => (
                <div key={trend.name}>
                  <dt>{trend.name}</dt>
                  <dd>
                    <span dir="ltr">{trend.equation || trend.text}</span>
                    {trend.meaning ? <small>{trend.meaning}</small> : null}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </Group>
      ) : null}

      {type === "histogram" ? null : (
        <Group
          title="Highlight"
          action={
            told.focus ? (
              <button type="button" className="link" onClick={() => highlight({ series: [], keys: [] })}>
                Remove the highlight
              </button>
            ) : undefined
          }
        >
          <p className="hint">Everything else turns grey. You can also click a mark on the chart, and add more with Shift.</p>
          {chosen.length > 1 && !single ? (
            <Select
              wide
              label="Series"
              value={lit?.series.length === 1 ? String(lit.series[0]) : lit && lit.series.length > 1 ? "several" : "all"}
              options={[{ value: "all", label: "Every series" }, ...(lit && lit.series.length > 1 ? [{ value: "several", label: "Several" }] : []), ...chosen.map((i) => ({ value: String(i), label: ds.columns[i].name, own: true }))]}
              onChange={(value) => highlight({ series: value === "all" || value === "several" ? [] : [Number(value)] })}
            />
          ) : null}
          {xy && names === null ? null : (
            <Select
              wide
              label={xy ? "Point" : "Category"}
              value={shown.length === 1 ? `k${rows.findIndex(({ key }) => key === shown[0])}` : shown.length > 1 ? "several" : "all"}
              options={[{ value: "all", label: xy ? "Every point" : "Every category" }, ...(shown.length > 1 ? [{ value: "several", label: "Several" }] : []), ...rows.map(({ label }, i) => ({ value: `k${i}`, label, own: true }))]}
              onChange={(value) => highlight({ keys: value.startsWith("k") ? [rows[Number(value.slice(1))].key] : [] })}
            />
          )}
        </Group>
      )}
    </>
  );
}
