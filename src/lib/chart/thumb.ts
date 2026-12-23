import { buildScene } from "./render";
import { serialize, type Measure, type SvgNode } from "./svg";
import type { ChartSpec, Dataset } from "./types";

const noWidth: Measure = () => 0;

/** The thinnest a dot may get, in pixels on the screen. */
const DOT = 1.9;

/** Lines and dots keep their weight on the screen, however small the picture is. */
function stronger(node: SvgNode, scale: number): SvgNode {
  const { attrs } = node;
  if (attrs["data-part"] !== undefined) return { ...node, children: node.children.map((child) => stronger(child, scale)) };
  if (attrs.fill === "none" && node.tag === "path") return { ...node, attrs: { ...attrs, "stroke-width": Number(attrs["stroke-width"] ?? 1) * 1.3, "vector-effect": "non-scaling-stroke" } };
  if (node.tag === "circle" && attrs.fill !== "none") return { ...node, attrs: { ...attrs, r: Math.max(Number(attrs.r), DOT / scale) } };
  return node;
}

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
  // The grey neighbours in small multiples belong to the grid, but they are lines of data too.
  const wanted = scene.svg.children.filter((node) => node.attrs["data-part"] === "marks" || (spec.type === "multiples" && node.attrs["data-part"] === "grid" && node.children.every((child) => child.tag === "path")));
  if (!box || wanted.length === 0) return "";
  const pad = 5;
  const scale = Math.min(width / (box.w + pad * 2), height / (box.h + pad * 2));
  const parts = wanted.map((node) => stronger(node, scale));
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
  return { ...ds, rowCount: most, at: pick(ds.at), columns: ds.columns.map((c) => ({ ...c, raw: pick(c.raw), keys: c.keys && pick(c.keys), ids: pick(c.ids), num: pick(c.num), time: pick(c.time) })) };
}
