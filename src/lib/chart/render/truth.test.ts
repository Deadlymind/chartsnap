/**
 * Every kind of chart, measured the way a reader does it: against the numbers printed beside its lines.
 * The right values stand in the table, or were worked out by hand.
 */
import { describe, expect, it } from "vitest";
import { blankDoc, datasetOf, takeTable } from "../document";
import { draw, readDoc } from "../draw";
import { tableOf } from "../parse";
import { estimateWidth, type SvgNode } from "../svg";
import { switchType } from "../switch";
import type { ChartSpec, ChartType } from "../types";

type Scene = ReturnType<typeof draw>;

function chart(text: string, type: ChartType, patch: Partial<ChartSpec> = {}): Scene {
  const { doc } = takeTable(blankDoc(), tableOf(text));
  const spec: ChartSpec = { ...doc.spec, ...switchType(doc.spec, datasetOf(doc.data), type), story: null, focus: null, grid: "both", labels: "off", axisLabels: "beside", ...patch };
  return draw(readDoc({ ...doc, spec }, "en"), estimateWidth);
}

const nodes = (node: SvgNode): SvgNode[] => [node, ...node.children.flatMap(nodes)];
const part = (scene: Scene, name: string) => nodes(scene.svg).filter((node) => node.attrs["data-part"] === name).flatMap(nodes);
const words = (scene: Scene, name: string) => part(scene, name).flatMap((node) => (node.tag === "text" && node.text ? [node.text] : []));
const round = (value: number, decimals = 1) => Math.round(value * 10 ** decimals) / 10 ** decimals;
const across = (scene: Scene) => {
  if (!scene.plot) throw new Error("Nothing is drawn.");
  return scene.plot;
};

/** 1,200 and −20 and 1.5k and 40%, as they are printed. */
function read(text: string): number {
  const found = /^(\u2212?)([\d.,]+)([kM]?)%?$/.exec(text);
  return found ? Number(found[2].replaceAll(",", "")) * (found[3] === "k" ? 1e3 : found[3] === "M" ? 1e6 : 1) * (found[1] ? -1 : 1) : NaN;
}

/** The value of a place, by the first and the last number on the lines of the grid. */
function scaleOf(scene: Scene, way: "x" | "y", side: "left" | "right" = "left"): (at: number) => number {
  const plot = across(scene);
  const grid = part(scene, "grid");
  const lines = grid.filter((node) => node.tag === "line" && node.attrs[`${way}1`] === node.attrs[`${way}2`]).map((node) => Number(node.attrs[`${way}1`]));
  const isMine = (node: SvgNode) => (way === "x" ? node.attrs["text-anchor"] === "middle" : (Number(node.attrs.x) < plot.x + plot.w / 2) === (side === "left"));
  const seen = grid.flatMap((node) => {
    if (node.tag !== "text" || !isMine(node)) return [];
    const at = Number(node.attrs[way]);
    const line = lines.reduce((best, one) => (Math.abs(one - at) < Math.abs(best - at) ? one : best), Infinity);
    const value = read(node.text ?? "");
    return Number.isFinite(value) && Math.abs(line - at) < 12 ? [{ value, line }] : [];
  });
  expect(seen.length).toBeGreaterThan(1);
  const [a, b] = [seen[0], seen[seen.length - 1]];
  return (at) => a.value + ((at - a.line) / (b.line - a.line)) * (b.value - a.value);
}

const markOf = (scene: Scene, col: number, row: number) => scene.marks.find((mark) => mark.col === col && mark.row === row);
/** Where a bar begins and ends, in the numbers of the axis. */
function bar(scene: Scene, col: number, row: number, way: "x" | "y" = "y"): number[] | null {
  const shape = markOf(scene, col, row)?.shape;
  if (shape?.kind !== "box") return null;
  const value = scaleOf(scene, way);
  return (way === "y" ? [shape.y + shape.h, shape.y] : [shape.x, shape.x + shape.w]).map((at) => round(value(at)) + 0);
}
/** The number of a point or of the end of a bar. */
function point(scene: Scene, col: number, row: number, side: "left" | "right" = "left"): number | null {
  const mark = markOf(scene, col, row);
  return mark ? round(scaleOf(scene, "y", side)(mark.tip.y)) : null;
}
/** Places along the bottom, with the first at 0 and the second at 1. */
function steps(scene: Scene, col = 1): number[] {
  const at = scene.marks.filter((mark) => mark.col === col).map((mark) => mark.tip.x);
  return at.map((x) => round((x - at[0]) / (at[1] - at[0]), 2));
}

const SHOP = "Item\tMay\tJune\nTea\t40\t25\nCake\t-15\t10\nJam\t\t60";
/** Percentages beside amounts, which need a scale of their own. */
const MARGIN = "Month\tSales\tMargin\nJan\t1200\t2%\nFeb\t1500\t4%\nMar\t900\t3%";

describe("columns and bars", () => {
  it.each([["column", "y"], ["bar", "x"]] as const)("a %s begins at zero and ends at its number", (type, way) => {
    const scene = chart(SHOP, type);
    expect([0, 1, 2].map((row) => [bar(scene, 1, row, way), bar(scene, 2, row, way)])).toEqual([[[0, 40], [0, 25]], [[-15, 0], [0, 10]], [null, [0, 60]]]);
  });

  it("begin at zero whatever the axis is told, and say so", () => {
    const scene = chart("Item\tMay\nTea\t40\nCake\t15", "column", { axisMin: 10, axisMax: 100 });
    expect(scene.axis).toMatchObject({ min: 0, max: 100 });
    expect(scene.warnings).toEqual(["Bars start at zero, because their length is the value. Use a line chart to zoom in."]);
    expect(chart("Item\tMay\nTea\t40\nCake\t15", "column", { axisMax: 30 }).warnings).toEqual(["Some values lie beyond the limits of the axis and are cut off."]);
  });

  it("leave a place for a month that is missing", () => {
    expect(steps(chart("Month\tSales\n2025-01\t10\n2025-02\t20\n2025-04\t40\n2025-05\t50", "column"))).toEqual([0, 1, 3, 4]);
    expect(steps(chart("Month\tSales\nJan\t10\nFeb\t20\nApr\t40\nMay\t50", "column"))).toEqual([0, 1, 3, 4]);
  });

  it("stand on each other in a stack, losses below zero", () => {
    const scene = chart("Item\tMay\tJune\nTea\t40\t25\nCake\t-15\t10\nJam\t30\t60", "column", { stack: "stacked" });
    expect([0, 1, 2].map((row) => point(scene, 2, row))).toEqual([65, 10, 90]);
    expect(bar(scene, 1, 1)).toEqual([-15, 0]);
    // The upper segment begins where the lower one ends, but for a hairline.
    for (const [row, end] of [[0, 40], [2, 30]]) expect(Math.abs((bar(scene, 2, row)?.[0] ?? 0) - end)).toBeLessThan(1);
  });

  it("fill the whole in a stack of 100%", () => {
    const scene = chart("Item\tMay\tJune\tJuly\nTea\t40\t25\t35\nJam\t30\t60\t10", "column", { stack: "percent" });
    expect([0, 1].map((row) => [1, 2, 3].map((col) => point(scene, col, row)))).toEqual([[40, 65, 100], [30, 90, 100]]);
  });

  it("do not print 99.7% as all of it", () => {
    const texts = words(chart("Day\tFull\tRest\nMon\t997\t3\nTue\t50\t50", "bar", { stack: "percent", labels: "on" }), "words");
    expect(texts).toContain("99.7%");
    expect(texts).not.toContain("100%");
  });

  it("print the number of the headline when there is no room for all of them", () => {
    const rows = Array.from({ length: 24 }, (_, i) => `Item ${i + 1}\t${1_000_000 + ((i * 7919) % 24) * 41_234}`);
    const scene = chart(`Item\tSales\n${rows.join("\n")}`, "column", { labels: "auto", grid: "auto", focus: { series: [1], keys: ["Item 6"] } });
    // 5 × 7919 = 39595, and 39595 modulo 24 is 19: 1,000,000 + 19 × 41,234.
    expect(words(scene, "words")).toEqual(["1,783,446"]);
    expect(words(scene, "grid")).toContain("1M");
  });
});

describe("lines and areas", () => {
  const DAYS = "Day\tVisits\n2025-03-01\t10\n2025-03-02\t30\n2025-03-05\t20\n2025-03-09\t\n2025-03-11\t50";

  it("a line has its points at their numbers and at their days, and none where the number is missing", () => {
    const scene = chart(DAYS, "line");
    expect([0, 1, 2, 3, 4].map((row) => point(scene, 1, row))).toEqual([10, 30, 20, null, 50]);
    expect(steps(scene)).toEqual([0, 1, 4, 10]);
  });

  it("an area starts at zero, whatever the axis is told", () => {
    const scene = chart(DAYS, "area", { axisMin: 8 });
    expect(scene.axis?.min).toBe(0);
    expect(scene.warnings.join(" ")).toContain("Areas start at zero");
    expect(chart("Item\tMay\nTea\t-40\nCake\t-15", "area").axis?.max).toBe(0);
  });

  it("a stack of areas has a gap where one of its numbers is missing, instead of a dent", () => {
    const scene = chart("Day\tA\tB\nMon\t10\t20\nTue\t15\t\nWed\t20\t30\nThu\t25\t5", "area", { stack: "stacked" });
    expect([0, 1, 2, 3].map((row) => [point(scene, 1, row), point(scene, 2, row)])).toEqual([[10, 30], [null, null], [20, 50], [25, 30]]);
    expect(scene.warnings).toEqual(["A value is missing at Tue. The areas have a gap there."]);
  });
});

describe("columns with a line", () => {
  it("measure percentages at the right and amounts at the left, averages included", () => {
    const annotations: ChartSpec["annotations"] = [
      { id: "a", kind: "mean", from: "Jan", to: "Mar", series: 2, label: "" },
      { id: "b", kind: "mean", from: "Jan", to: "Mar", series: 1, label: "" },
      { id: "c", kind: "line", axis: "value", value: "4%", label: "" },
    ];
    const scene = chart(MARGIN, "combo", { series: [1, 2], lineSeries: [2], annotations });
    expect(scene.dual).toBe(true);
    expect([0, 1, 2].map((row) => bar(scene, 1, row))).toEqual([[0, 1200], [0, 1500], [0, 900]]);
    expect([0, 1, 2].map((row) => point(scene, 2, row, "right"))).toEqual([2, 4, 3]);
    const flat = part(scene, "words").filter((node) => node.tag === "line" && node.attrs.y1 === node.attrs.y2).map((node) => Number(node.attrs.y1));
    // The averages are (2 + 4 + 3) / 3 = 3% and (1200 + 1500 + 900) / 3 = 1200.
    const [left, right] = [scaleOf(scene, "y"), scaleOf(scene, "y", "right")];
    expect(flat.some((y) => round(right(y)) === 3)).toBe(true);
    expect(flat.some((y) => round(right(y)) === 4)).toBe(true);
    expect(flat.some((y) => round(left(y)) === 1200)).toBe(true);
  });

  it("share one scale when both measure the same thing", () => {
    const table = "Month\tPlan\tSales\nJan\t1200\t1100\nFeb\t1500\t1600\nMar\t900\t950";
    const scene = chart(table, "combo", { series: [1, 2], lineSeries: [2] });
    expect(scene.dual).toBe(false);
    expect([0, 1, 2].map((row) => point(scene, 2, row))).toEqual([1100, 1600, 950]);
    expect(chart(table, "combo", { series: [1, 2], lineSeries: [2], lineAxis: "own" }).dual).toBe(true);
  });
});

describe("a trend line", () => {
  /** The heights of a drawn path above the marks of the first column, in the numbers of the axis. */
  function along(scene: Scene): (number | null)[] {
    const value = scaleOf(scene, "y");
    const path = part(scene, "words").find((node) => node.tag === "path");
    const pts = [...String(path?.attrs.d).matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((match) => ({ x: Number(match[1]), y: Number(match[2]) }));
    return scene.marks.map(({ tip }) => {
      const k = pts.findIndex((pt, i) => i > 0 && tip.x >= pts[i - 1].x - 0.1 && tip.x <= pt.x + 0.1);
      if (k < 0) return null;
      const [a, b] = [pts[k - 1], pts[k]];
      return round(value(a.y + ((tip.x - a.x) / (b.x - a.x)) * (b.y - a.y)), 0);
    });
  }

  it.each(["column", "line"] as const)("runs through the days of the calendar in a %s chart, as its equation says", (type) => {
    // Days 0, 1, 4 and 10 after the first, on y = 4x + 10.
    const scene = chart("Day\tVisits\n2025-01-01\t10\n2025-01-02\t14\n2025-01-05\t26\n2025-01-11\t50", type, { trend: "linear", equation: false, zero: true });
    expect(scene.trends[0].equation).toBe("y = 4x + 10, R² 1.00");
    expect(along(scene)).toEqual([10, 14, 26, 50]);
  });

  it("stays straight and ends where the chart does", () => {
    // y = −14.964x + 85: at 70, 55, 40, 25 and 10, and below zero from the sixth place on.
    const scene = chart("Day\tVisits\nMon\t100\nTue\t50\nWed\t20\nThu\t5\nFri\t1\nSat\t0\nSun\t0", "column", { trend: "linear", equation: false });
    expect(along(scene)).toEqual([70, 55, 40, 25, 10, null, null]);
  });
});

describe("pie and donut", () => {
  const shares = (scene: Scene) => scene.marks.map(({ row, shape }) => [row, shape.kind === "slice" ? round(((shape.a1 - shape.a0) / (Math.PI * 2)) * 100, 0) : null]);

  it("give every part its share of the circle, and say what they leave out", () => {
    const scene = chart("Fruit\tSold\nPears\t50\nApples\t30\nFigs\t20\nNuts\t0\nPlums\t-5", "pie", { labels: "auto" });
    expect(shares(scene)).toEqual([[0, 50], [1, 30], [2, 20]]);
    expect(words(scene, "words")).toEqual(expect.arrayContaining(["50%", "30%", "20%"]));
    expect(scene.warnings).toEqual(["Pie charts only show positive values: empty, zero and negative rows were left out."]);
  });

  it("print shares that add up to 100", () => {
    // Eight equal parts are 12.5% each. Rounded to 13% they would make 104%.
    const texts = words(chart(`Part\tShare\n${[..."ABCDEFGH"].map((name) => `${name}\t7`).join("\n")}`, "donut", { labels: "auto" }), "words");
    expect(texts.filter((text) => text.endsWith("%"))).toEqual(Array.from({ length: 8 }, () => "12.5%"));
    expect(texts).toContain("56");
  });
});

describe("points", () => {
  it("of a scatter chart stand at both of their numbers", () => {
    const scene = chart("Boat\tLength\tSpeed\nGull\t4\t10\nHeron\t6\t18\nTern\t9\t\nEgret\t12\t30", "scatter", { x: 1, series: [2], label: 0 });
    const [x, y] = [scaleOf(scene, "x"), scaleOf(scene, "y")];
    expect(scene.marks.map(({ row, tip }) => [row, round(x(tip.x)), round(y(tip.y))])).toEqual([[0, 4, 10], [1, 6, 18], [3, 12, 30]]);
    expect(scene.warnings).toEqual(["1 row is left out, because one of its numbers is missing."]);
  });

  it("of a bubble chart have their number in their area", () => {
    const scene = chart("Boat\tLength\tSpeed\tCrew\nGull\t4\t10\t2\nHeron\t6\t18\t8\nTern\t9\t20\t0\nEgret\t12\t30\t18", "bubble", { x: 1, series: [2], size: 3, label: 0 });
    const area = (row: number) => scene.marks.flatMap((mark) => (mark.row === row && mark.shape.kind === "disc" ? [mark.shape.r ** 2] : []))[0];
    expect(area(1) / area(3)).toBeCloseTo(8 / 18, 2);
    expect(area(0) / area(3)).toBeCloseTo(2 / 18, 2);
    expect(scene.warnings).toEqual(["1 point has no size above zero in “Crew” and is drawn as the smallest dot."]);
  });
});

describe("a histogram", () => {
  it("counts whole numbers one by one: a die has six faces", () => {
    const scene = chart(`Roll\n${Array.from({ length: 120 }, (_, i) => (i % 6) + 1).join("\n")}`, "histogram");
    const value = scaleOf(scene, "y");
    expect(scene.marks.map(({ shape }) => (shape.kind === "box" ? round(value(shape.y)) : null))).toEqual([20, 20, 20, 20, 20, 20]);
  });

  it("puts every age into its ten years", () => {
    const scene = chart("Age\n21\n24\n25\n29\n31\n33\n34\n35\n38\n42\n47\n55\n61\n64\n68\n70", "histogram");
    const [x, y] = [scaleOf(scene, "x"), scaleOf(scene, "y")];
    // Between 20 and 70 the borders lie 10 apart, and 70 itself belongs to the last bar.
    expect(scene.marks.map(({ shape }) => (shape.kind === "box" ? [round(x(shape.x), 0), round(x(shape.x + shape.w), 0), round(y(shape.y))] : null))).toEqual([[20, 30, 4], [30, 40, 5], [40, 50, 2], [50, 60, 1], [60, 70, 4]]);
  });
});

it("a heatmap is darker the higher the number, and empty where there is none", () => {
  const scene = chart("Day\tA\tB\tC\nMon\t0\t5\t10\nTue\t2.5\t\t7.5", "heatmap");
  const light = (col: number, row: number) => {
    const fill = markOf(scene, col, row)?.fill ?? "";
    return [1, 3, 5].reduce((sum, at) => sum + parseInt(fill.slice(at, at + 2), 16), 0);
  };
  // 0, 2.5, 5, 7.5, 10.
  const shades = [light(1, 0), light(1, 1), light(2, 0), light(3, 1), light(3, 0)];
  expect(shades).toEqual([...shades].sort((a, b) => b - a));
  expect(new Set(shades).size).toBe(5);
  expect(markOf(scene, 2, 1)).toBeUndefined();
});

describe("a slope chart", () => {
  const scene = chart("Shop\t2024\t2025\nQuay\t12.55\t20\nHill\t40\t30\nPier\t\t25", "slope");

  it("prints every number with the decimals of its own column", () => {
    const texts = nodes(scene.svg).flatMap((node) => (node.tag === "text" && node.text ? [node.text] : []));
    expect(texts).toEqual(expect.arrayContaining(["12.55", "40.00", "20", "30"]));
    expect(scene.warnings).toEqual(["Left out, because one of two numbers is missing: Pier."]);
  });

  it("has one scale for both sides", () => {
    const height = (text: string) => Number(nodes(scene.svg).find((node) => node.tag === "text" && node.text === text)?.attrs.y);
    // The way from 40 to 30 is as long as that from 30 to 20.
    expect(height("30") - height("40.00")).toBeCloseTo(height("20") - height("30"), 0);
  });
});

it("a waterfall adds up 10, 20 and 30 to 60", () => {
  const scene = chart("Step\tSum\nTea\t10\nCake\t20\nJam\t30", "waterfall");
  expect([0, 1, 2, -1].map((row) => bar(scene, 1, row))).toEqual([[0, 10], [10, 30], [30, 60], [0, 60]]);
  expect(scene.warnings).toEqual(["“Jam” is also the sum of the rows above it, but is drawn as one more step."]);
  // 10 + 15 = 25, 25 − 4 = 21, 21 − 6 = 15. The rows that only say so are not added once more.
  const sums = chart("Step\tSum\nTea\t10\nCake\t15\nSubtotal\t25\nRent\t-4\nWages\t-6\nTotal\t15", "waterfall");
  expect(sums.marks.map((mark) => bar(sums, 1, mark.row))).toEqual([[0, 10], [10, 25], [21, 25], [15, 21], [0, 15]]);
});

describe("small multiples", () => {
  const TWO = "Month\tA\tB\nJan\t10\t100\nFeb\t20\t50\nMar\t30\t10";
  const heights = (scene: Scene, col: number) => [0, 1, 2].map((row) => markOf(scene, col, row)?.tip.y ?? NaN);

  it("share one scale, so that 10 is as high here as there", () => {
    const scene = chart(TWO, "multiples");
    const [a, b] = [heights(scene, 1), heights(scene, 2)];
    expect(a[0]).toBeCloseTo(b[2], 1);
    // From 100 to 50 is five times as far as from 20 to 10.
    expect((b[1] - b[0]) / (a[0] - a[1])).toBeCloseTo(5, 1);
  });

  it("have a scale of their own when they are asked to", () => {
    const a = heights(chart(TWO, "multiples", { sameScale: false }), 1);
    expect((a[0] - a[1]) / (a[1] - a[2])).toBeCloseTo(1, 1);
    expect(a[0] - a[2]).toBeGreaterThan((heights(chart(TWO, "multiples"), 1)[0] - heights(chart(TWO, "multiples"), 1)[2]) * 2);
  });
});
