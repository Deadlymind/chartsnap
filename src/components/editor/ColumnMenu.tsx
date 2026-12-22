"use client";
import { ArrowDownAZ, ArrowUpZA, BetweenVerticalStart, ChartColumn, Tag, Trash2 } from "lucide-react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { dropColumn, healSpec, insertColumn, widthOf, withoutNotesOn } from "@/lib/chart/document";
import { MAX_COLS } from "@/lib/chart/parse";
import { SINGLE_SERIES, type ChartDoc, type ColumnType } from "@/lib/chart/types";
import { Select } from "../ui/fields";
import { useWork } from "./work";

const look = { size: 18, strokeWidth: 2, "aria-hidden": true } as const;
const TYPE_NAMES: Record<ColumnType, string> = { number: "Number", date: "Date", text: "Text" };

/** What can be done with one column: plot it, read it differently, sort by it, move it out of the way. */
export function ColumnMenu({ col, onGo }: { col: number; onGo: (row: number, col: number) => void }) {
  const { doc, ds, spec, edit, set } = useWork();
  const column = ds.columns[col];
  if (!column) return null;
  const single = SINGLE_SERIES.includes(spec.type);
  const plotted = single ? spec.series[0] === col : spec.series.includes(col);
  const alone = plotted && spec.series.length === 1;
  const width = widthOf(doc.data);

  const plot = () => {
    if (plotted) set({ series: spec.series.filter((i) => i !== col), annotations: withoutNotesOn(spec, col) });
    else set({ series: single ? [col, ...spec.series.filter((i) => i !== col)] : [...spec.series, col].sort((a, b) => a - b) });
  };
  const insert = (at: number) => {
    if (width >= MAX_COLS) {
      toast.error(t("Charts are limited to {count} columns.", { count: MAX_COLS }));
      return;
    }
    edit((now) => insertColumn(now, at));
    onGo(0, at);
  };
  const data = (change: (data: ChartDoc["data"]) => ChartDoc["data"]) => edit((now) => ({ ...now, data: change(now.data) }));
  const sort = (dir: "asc" | "desc") => data((now) => ({ ...now, sort: { col, dir } }));

  return (
    <>
      <button type="button" disabled={column.type !== "number" || spec.x === col || alone} onClick={plot}>
        <ChartColumn {...look} />
        <span>
          {plotted ? "Leave out of the chart" : "Plot this column"}
          {column.type !== "number" ? <small>Only columns of numbers can be plotted.</small> : alone ? <small>One column has to stay on the chart.</small> : null}
        </span>
      </button>
      <button type="button" disabled={spec.x === col} onClick={() => set({ x: col, series: spec.series.filter((i) => i !== col) })}>
        <Tag {...look} />
        <span>
          Use as categories
          {spec.x === col ? <small>These are the names under the chart.</small> : null}
        </span>
      </button>
      <hr />
      <div className="menu-field">
        <Select<ColumnType | "auto">
          label="Read this column as"
          value={doc.data.types[col] ?? "auto"}
          options={[
            { value: "auto", label: `Auto: ${column.detected}` },
            { value: "number", label: TYPE_NAMES.number },
            { value: "date", label: TYPE_NAMES.date },
            { value: "text", label: TYPE_NAMES.text },
          ]}
          onChange={(type) =>
            edit((now) => {
              const types = { ...now.data.types };
              if (type === "auto") delete types[col];
              else types[col] = type;
              const next = { ...now, data: { ...now.data, types } };
              return type === "number" && !now.spec.series.includes(col) && now.spec.x !== col ? { ...next, spec: { ...healSpec(now.spec, ds), series: [...now.spec.series, col].sort((a, b) => a - b) } } : next;
            })
          }
        />
      </div>
      <button type="button" onClick={() => sort("asc")}>
        <ArrowDownAZ {...look} />
        <span>{column.type === "number" ? "Smallest first" : column.type === "date" ? "Earliest first" : "Sort A to Z"}</span>
      </button>
      <button type="button" onClick={() => sort("desc")}>
        <ArrowUpZA {...look} />
        <span>{column.type === "number" ? "Largest first" : column.type === "date" ? "Latest first" : "Sort Z to A"}</span>
      </button>
      {doc.data.sort?.col === col ? (
        <button type="button" onClick={() => data((now) => ({ ...now, sort: null }))}>
          <span className="blank-icon" />
          <span>Keep the original order</span>
        </button>
      ) : null}
      <hr />
      <button type="button" onClick={() => insert(col)}>
        <BetweenVerticalStart {...look} />
        <span>Insert a column before</span>
      </button>
      <button type="button" onClick={() => insert(col + 1)}>
        <BetweenVerticalStart {...look} />
        <span>Insert a column after</span>
      </button>
      <button type="button" disabled={width <= 1} onClick={() => edit((now) => dropColumn(now, col))}>
        <Trash2 {...look} />
        <span>Delete this column</span>
      </button>
    </>
  );
}
