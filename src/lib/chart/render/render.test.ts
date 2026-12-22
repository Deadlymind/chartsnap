import { describe, expect, it } from "vitest";
import { asKind } from "../examples";
import { blankDoc, replaceData } from "../document";
import { draw, readDoc, textScaleFor } from "../draw";
import { parseDelimited } from "../parse";
import { SAMPLES, findSample, sampleDoc } from "../samples";
import { estimateWidth, serialize, type SvgNode } from "../svg";
import { CHART_TYPES, SIZE_PRESETS, type ChartDoc, type ChartSpec, type ChartType } from "../types";
import { overlap } from "./placing";

const paint = (doc: ChartDoc, patch?: Partial<ChartSpec>) => draw(readDoc(doc, "en"), estimateWidth, patch);
const code = (scene: ReturnType<typeof paint>) => serialize(scene.svg, { interactive: true });
const own = (text: string, type: ChartType) => asKind(replaceData(blankDoc(), parseDelimited(text)), type);
const sample = (id: string) => {
  const found = findSample(id);
  if (!found) throw new Error(`No sample ${id}.`);
  return sampleDoc(found);
};
const nodes = (node: SvgNode): SvgNode[] => [node, ...node.children.flatMap(nodes)];

/** What must hold for every drawing: whole numbers in every attribute, and marks on the paper. */
function sound(scene: ReturnType<typeof paint>) {
  const svg = code(scene);
  expect(svg).not.toMatch(/NaN|undefined|Infinity|\[object/);
  const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
  expect(new Set(ids).size).toBe(ids.length);
  for (const [, id] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(id);
  for (const { tip } of scene.marks) expect(Number.isFinite(tip.x) && Number.isFinite(tip.y)).toBe(true);
  expect(new Set(scene.marks.map((mark) => mark.key)).size).toBe(scene.marks.length);
}

describe.each(CHART_TYPES.map((kind) => kind.id))("a %s chart", (type) => {
  it("draws every sample in every size", () => {
    for (const one of SAMPLES) {
      const doc = asKind(sampleDoc(one), type);
      for (const { width, height } of SIZE_PRESETS) sound(paint(doc, { width, height }));
    }
  });

  it("holds out in a very small space and with every extra switched on", () => {
    for (const id of ["shop", "quarters", "campaigns", "budget"]) {
      const doc = asKind(sample(id), type);
      sound(paint(doc, { width: 200, height: 150 }));
      sound(paint(doc, { width: 640, height: 360, labels: "on", trend: "linear", points: true, smooth: true, legend: "right", xTitle: "Across", yTitle: "Up", y2Title: "Second", theme: "dark", round: true, axisLabels: "beside", grid: "both" }));
      sound(paint(doc, { width: 3000, height: 400, trend: "average", stack: "percent", labels: "on", transparent: true }));
    }
  });

  it("explains itself when there is nothing to draw", () => {
    for (const text of ["A\tB", "A\tB\n\t", "A\tB\nx\tnothing", "Only words\nhere", "A\tB\nx\t0\ny\t0", "A\tB\nx\t5"]) {
      const scene = paint(own(text, type));
      sound(scene);
      expect(scene.summary.length).toBeGreaterThan(5);
    }
  });
});

describe("a drawing", () => {
  it("escapes what stands in the table", () => {
    const scene = paint(own('Pie\t<b>Sold</b> & "gone"\n<script>x</script>\t12\nCherry & plum\t9', "column"));
    const svg = code(scene);
    expect(svg).not.toContain("<script>");
    expect(svg).not.toContain("<b>");
    expect(svg).toContain("&lt;script&gt;");
    expect(svg).toContain("Cherry &amp; plum");
  });

  it("starts bars at zero, whatever the ends of the axis say", () => {
    const { axis } = paint(own("Tea\tCups\nGreen\t95\nBlack\t98", "column"));
    expect(axis?.min).toBe(0);
  });

  it("gives a column the same colour when another one is switched off", () => {
    const doc = sample("revenue");
    const all = paint({ ...doc, spec: { ...doc.spec, focus: null } });
    const two = paint({ ...doc, spec: { ...doc.spec, focus: null, series: [2, 3] } });
    const color = (scene: typeof all, col: number) => scene.series.find((one) => one.col === col)?.color;
    expect(color(two, 3)).toBe(color(all, 3));
    expect(color(two, 2)).toBe(color(all, 2));
    expect(color(all, 1)).not.toBe(color(all, 2));
  });

  it("prints dates the way people say them, and finds everything by the way they are written", () => {
    const doc = own("Month\tSales\n2025-01-01\t42\n2025-02-01\t38\n2025-03-01\t45", "column");
    const scene = paint({ ...doc, spec: { ...doc.spec, story: null, focus: { series: [1], keys: ["2025-02-01"] } } });
    expect(code(scene)).toContain(">Feb 2025<");
    expect(code(scene)).not.toContain(">2025-02-01<");
    expect(scene.summary).toContain("Highest: Mar 2025: 45.");
    const [january, february] = scene.marks.map((mark) => mark.fill);
    expect(january).not.toBe(february);
  });

  it("puts whole things on an axis without halves", () => {
    const multiples = code(paint({ ...sample("meetings"), spec: { ...sample("meetings").spec, type: "multiples", x: 0, series: [1, 2], sameScale: false } }));
    expect(multiples).not.toMatch(/>\d+\.\d+</);
  });

  it("prints a table with every plotted number", () => {
    const { table } = paint(sample("bakery"));
    expect(table.head).toEqual(["Product", "Units sold"]);
    expect(table.rows[0]).toEqual(["Croissant", "2,615"]);
    expect(table.rows).toHaveLength(7);
  });

  it("describes itself with its two ends", () => {
    expect(paint(sample("umbrellas")).summary).toBe("Column chart “Umbrella sales doubled after March”. Umbrella sales by Month, 8 rows. Highest: Jul: 92. Lowest: Feb: 38.");
  });

  it("keeps its words inside the paper on every sheet", () => {
    for (const { width, height } of SIZE_PRESETS) {
      for (const one of SAMPLES) {
        const scene = paint(sampleDoc(one), { width, height });
        for (const node of nodes(scene.svg)) {
          if (node.tag !== "text" || typeof node.attrs.x !== "number" || node.attrs.transform) continue;
          const size = Number(node.attrs["font-size"] ?? 12);
          const wide = estimateWidth(node.text ?? "", size, Number(node.attrs["font-weight"] ?? 400));
          const anchor = node.attrs["text-anchor"] ?? "start";
          const left = node.attrs.x - (anchor === "end" ? wide : anchor === "middle" ? wide / 2 : 0);
          expect(left, `${one.id} ${width}x${height} “${node.text}”`).toBeGreaterThan(-width * 0.02);
          expect(left + wide, `${one.id} ${width}x${height} “${node.text}”`).toBeLessThan(width * 1.02);
        }
      }
    }
  });

  it("names the amount a narrow waterfall is about, and never sets two numbers on one place", () => {
    const doc = sample("budget");
    for (const width of [230, 262, 330, 480, 900]) {
      const scene = paint(doc, { width, height: 400, margin: 0, textScale: textScaleFor(width, 400, 13) });
      const numbers = nodes(scene.svg).filter((node) => node.tag === "text" && /^[+−]?£/.test(node.text ?? ""));
      expect(numbers.map((node) => node.text), `${width} wide`).toContain("−£980");
      const boxes = numbers.map((node) => {
        const size = Number(node.attrs["font-size"]);
        const w = estimateWidth(node.text ?? "", size, Number(node.attrs["font-weight"]));
        return { x: Number(node.attrs.x) - w / 2, y: Number(node.attrs.y) - size * 0.8, w, h: size };
      });
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(0)));
    }
  });

  it("can be asked for letters of a certain height", () => {
    const scale = textScaleFor(700, 400, 13);
    expect(scale).toBeGreaterThan(1);
    expect(textScaleFor(1280, 720, 4)).toBe(0.6);
    expect(textScaleFor(200, 150, 90)).toBe(1.8);
  });
});
