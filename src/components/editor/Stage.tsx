"use client";
import { ClipboardPaste, FileSpreadsheet, LayoutGrid, Pencil, TriangleAlert, ZoomIn, ZoomOut } from "lucide-react";
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { t } from "@/i18n";
import { focusOf, markAt, refocus } from "@/lib/chart/pick";
import { rowCount } from "@/lib/chart/presentation";
import { inksOf, type Pt } from "@/lib/chart/render";
import { MAX_SIDE, MIN_HEIGHT, MIN_WIDTH, SIZE_PRESETS, type ChartSpec } from "@/lib/chart/types";
import { ChartView } from "../chart/ChartView";
import { Choice, Select } from "../ui/fields";
import { HeadlineCheck } from "./HeadlineCheck";
import { HeadlineField } from "./HeadlineField";
import { NoteGrips } from "./NoteGrips";
import { SideField } from "./SideField";
import { TableCheck } from "./TableCheck";
import { useWork } from "./work";

/** Rows of the table view that are drawn at once. */
const TABLE_ROWS = 1000;
const share = (part: number, whole: number) => `${(part / whole) * 100}%`;

/** A size with the name it has, if it has one. */
export const sized = (width: number, height: number): Pick<ChartSpec, "width" | "height" | "sizePreset"> => ({
  width,
  height,
  sizePreset: SIZE_PRESETS.find((preset) => preset.id !== "custom" && preset.width === width && preset.height === height)?.id ?? "custom",
});

interface Props {
  /** The headline is being written on the chart. */
  writing: boolean;
  onWriting: (writing: boolean) => void;
  /** Shows a row of the table. */
  onRow: (row: number) => void;
  onNote: (id: string) => void;
  onPaste: () => void;
  onFile: () => void;
  onSamples: () => void;
}

interface Pull {
  side: "right" | "bottom" | "corner";
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
}

/** The chart on its paper, as large as the room allows and never larger than it will be. */
export function Stage({ writing, onWriting, onRow, onNote, onPaste, onFile, onSamples }: Props) {
  const { ds, spec, told, doubt, lit, scene, set, write } = useWork();
  const [view, setView] = useState<"chart" | "table">("chart");
  const [zoom, setZoom] = useState<"fit" | "full">("fit");
  /** While an edge is pulled, the paper keeps its place and its scale. */
  const [pull, setPull] = useState<{ scale: number; left: number; top: number } | null>(null);
  const start = useRef<Pull | null>(null);
  const { width, height, title } = scene;
  const empty = ds.totalRows === 0;
  const inks = inksOf(spec);

  const pick = (place: Pt, add: boolean) => {
    const mark = markAt(scene.marks, place, width / 40);
    const next = mark && focusOf(scene.marks, told, ds, mark);
    if (!mark || !next) return;
    set({ focus: refocus(lit, next, add), story: spec.story && (spec.story.title || spec.story.mark) ? { ...spec.story, color: false } : null });
    if (mark.row >= 0) onRow(ds.at[mark.row]);
  };

  const grab = (event: PointerEvent<HTMLElement>, side: Pull["side"]) => {
    const paper = event.currentTarget.parentElement?.getBoundingClientRect();
    const bench = event.currentTarget.closest(".bench");
    if (event.button !== 0 || !paper || !bench) return;
    const room = bench.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    const scale = paper.width / width;
    start.current = { side, x: event.clientX, y: event.clientY, width, height, scale };
    setPull({ scale, left: paper.left - room.left + bench.scrollLeft, top: paper.top - room.top + bench.scrollTop });
  };
  const drag = (event: PointerEvent<HTMLElement>) => {
    const from = start.current;
    if (!from) return;
    const grown = (side: number, by: number, least: number) => Math.min(MAX_SIDE, Math.max(least, Math.round((side + by / from.scale) / 10) * 10));
    const next = sized(from.side === "bottom" ? from.width : grown(from.width, event.clientX - from.x, MIN_WIDTH), from.side === "right" ? from.height : grown(from.height, event.clientY - from.y, MIN_HEIGHT));
    if (next.width !== width || next.height !== height) set(next, "size");
  };
  const release = () => {
    start.current = null;
    setPull(null);
  };
  const edge = (side: Pull["side"]) => (
    <div className="edge" data-side={side} aria-hidden="true" onPointerDown={(event) => grab(event, side)} onPointerMove={drag} onPointerUp={release} onPointerCancel={release} />
  );

  const paper = { "--w": width, "--h": height, ...(pull ? { width: width * pull.scale, position: "absolute", left: pull.left, top: pull.top } : {}) } as CSSProperties;
  const spot = title && { left: share(title.x, width), top: share(title.y, height), width: share(title.w, width), minHeight: share(title.h, height) };
  const pencil = title && { left: share(title.under.x, width), top: share(title.under.y, height), width: share(title.under.w, width) };

  return (
    <section className="stage" aria-label="Chart" data-view={empty ? "empty" : view} data-wide={(!empty && view === "chart" && width > height) || undefined}>
      {empty ? (
        <div className="blank">
          <h2>Start with a table</h2>
          <p>Paste cells from a spreadsheet, open a file, or type into the sheet below. You can also drop a file anywhere on this page.</p>
          <div>
            <button type="button" className="btn" data-tone="main" onClick={onPaste}>
              <ClipboardPaste size={18} strokeWidth={2} aria-hidden="true" />
              Paste data
            </button>
            <button type="button" className="btn" onClick={onFile}>
              <FileSpreadsheet size={18} strokeWidth={2} aria-hidden="true" />
              Open file
            </button>
            <button type="button" className="btn" onClick={onSamples}>
              <LayoutGrid size={18} strokeWidth={2} aria-hidden="true" />
              Samples
            </button>
          </div>
        </div>
      ) : view === "table" ? (
        <div className="table-view" tabIndex={0} role="region" aria-label="Data table">
          <table translate="no">
            <caption>{scene.summary}</caption>
            <thead>
              <tr>
                {scene.table.head.map((name, i) => (
                  <th key={i} scope="col">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {scene.table.rows.slice(0, TABLE_ROWS).map((row, i) => (
                <tr key={i}>
                  {row.map((cell, k) => (k === 0 ? <th key={k} scope="row">{cell}</th> : <td key={k}>{cell}</td>))}
                </tr>
              ))}
            </tbody>
          </table>
          {scene.table.rows.length > TABLE_ROWS ? <p className="hint">{t("Showing the first 1,000 of {rows}. Download the CSV for all of them.", { rows: rowCount(scene.table.rows.length) })}</p> : null}
        </div>
      ) : (
        <div className="bench" data-zoom={zoom} data-pulled={pull ? "" : undefined}>
          <div className="proof">
            <div className="paper" data-clear={spec.transparent || undefined} style={paper}>
              <div className="dim" data-way="x">
                <SideField label="Width in pixels" value={width} min={MIN_WIDTH} onChange={(value) => set(sized(value, spec.height), "size")} />
                <span aria-hidden="true">px</span>
              </div>
              <div className="dim" data-way="y">
                <SideField label="Height in pixels" value={height} min={MIN_HEIGHT} onChange={(value) => set(sized(spec.width, value), "size")} />
              </div>
              <ChartView scene={scene} font={told.font} motion={260} moves={[ds, spec.type, spec.stack, spec.sort]} onPick={pick}>
                <NoteGrips onOpen={onNote} />
              </ChartView>
              {title && spot && !writing ? (
                <button type="button" className="headline-spot" aria-label="Write the headline" title="Write the headline" style={spot} onClick={() => onWriting(true)}>
                  <Pencil size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              ) : null}
              {pencil && doubt && !writing ? <i className="pencil" aria-hidden="true" style={pencil} /> : null}
              {title && spot && writing ? (
                <HeadlineField
                  spec={told}
                  style={{ ...spot, backgroundColor: inks.surface, color: inks.ink }}
                  size={(title.size / width) * 100}
                  onCancel={() => onWriting(false)}
                  onKeep={(text) => {
                    onWriting(false);
                    write(text);
                  }}
                />
              ) : null}
              {edge("right")}
              {edge("bottom")}
              {edge("corner")}
            </div>
          </div>
        </div>
      )}
      <div className="stage-foot">
        <TableCheck />
        <HeadlineCheck />
        {empty ? null : (
          <>
            {scene.warnings.length > 0 ? (
              <ul className="warnings" role="status" translate="no">
                {scene.warnings.map((warning) => (
                  <li key={warning}>
                    <TriangleAlert size={16} strokeWidth={2} aria-hidden="true" />
                    {warning}
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="stage-tools" data-custom={spec.sizePreset === "custom" || undefined}>
              <Select
                label="Size"
                value={spec.sizePreset}
                options={SIZE_PRESETS.map((preset) => ({ value: preset.id, label: preset.label }))}
                onChange={(id) => {
                  const preset = SIZE_PRESETS.find((one) => one.id === id);
                  if (preset) set(id === "custom" ? { sizePreset: id } : { sizePreset: id, width: preset.width, height: preset.height });
                }}
              />
              <span className="sides">
                <SideField label="Width in pixels" value={width} min={MIN_WIDTH} onChange={(value) => set(sized(value, spec.height), "size")} />
                <span aria-hidden="true">×</span>
                <SideField label="Height in pixels" value={height} min={MIN_HEIGHT} onChange={(value) => set(sized(spec.width, value), "size")} />
              </span>
              {view === "chart" ? (
                <button type="button" className="icon enlarge" aria-label={zoom === "fit" ? "Show the chart larger" : "Show the whole chart"} onClick={() => setZoom(zoom === "fit" ? "full" : "fit")}>
                  {zoom === "fit" ? <ZoomIn size={20} strokeWidth={2} aria-hidden="true" /> : <ZoomOut size={20} strokeWidth={2} aria-hidden="true" />}
                </button>
              ) : null}
              <Choice label="Zoom" hideLabel value={zoom} options={[{ value: "fit", label: "Fit" }, { value: "full", label: "100%" }]} onChange={setZoom} />
              <Choice label="View" hideLabel value={view} options={[{ value: "chart", label: "Chart" }, { value: "table", label: "Data table" }]} onChange={setView} />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
