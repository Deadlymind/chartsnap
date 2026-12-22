import { buildScene } from "./render";
import { serialize, type Measure, type SvgNode } from "./svg";
import type { ChartSpec, Dataset } from "./types";

const noWidth: Measure = () => 0;

const isPart = (node: SvgNode, ...parts: string[]) => parts.includes(String(node.attrs["data-part"] ?? ""));

/** A chart small enough for a button: only the marks, cut out of the full drawing. */
export function thumbnail(ds: Dataset, spec: ChartSpec, width: number, height: number, theme: ChartSpec["theme"] = "page"): string {
  const small: ChartSpec = {
    ...spec,
    theme,
    title: "",
    subtitle: "",
    source: "",
    xTitle: "",
    yTitle: "",
    y2Title: "",
    alt: " ",
    annotations: [],
    trend: "none",
    labels: "off",
    legend: "none",
    points: false,
    width: width * 3,
    height: height * 3,
    sizePreset: "custom",
    textScale: 0.8,
    margin: 0.2,
    font: "franklin",
  };
  const scene = buildScene(ds, small, noWidth);
  const box = scene.plot;
  const parts = scene.svg.children.filter((node) => isPart(node, "marks"));
  if (!box || parts.length === 0) return "";
  const pad = 5;
  const root: SvgNode = {
    tag: "svg",
    attrs: {
      xmlns: "http://www.w3.org/2000/svg",
      width,
      height,
      viewBox: `${Math.round(box.x - pad)} ${Math.round(box.y - pad)} ${Math.round(box.w + pad * 2)} ${Math.round(box.h + pad * 2)}`,
      preserveAspectRatio: "none",
      "aria-hidden": "true",
      focusable: "false",
    },
    children: parts,
  };
  // Round shapes must stay round; everything else may stretch to fill the button.
  if (["pie", "donut", "scatter", "bubble"].includes(spec.type)) root.attrs.preserveAspectRatio = "xMidYMid meet";
  return serialize(root, { interactive: false });
}

/** A smaller table with the same shape, so that fourteen thumbnails of a long one stay quick. */
export function sampleRows(ds: Dataset, most = 60): Dataset {
  if (ds.rowCount <= most) return ds;
  const step = ds.rowCount / most;
  const rows = Array.from({ length: most }, (_, i) => Math.floor(i * step));
  const pick = <T,>(list: T[]) => rows.map((r) => list[r]);
  return { ...ds, rowCount: most, at: pick(ds.at), columns: ds.columns.map((c) => ({ ...c, raw: pick(c.raw), keys: c.keys && pick(c.keys), num: pick(c.num), time: pick(c.time) })) };
}
