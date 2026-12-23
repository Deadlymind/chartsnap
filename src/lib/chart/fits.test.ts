import { describe, expect, it } from "vitest";
import { blankDoc, datasetOf, takeTable } from "./document";
import { rankFits } from "./fits";
import { tableOf } from "./parse";
import { SAMPLES, findSample, sampleDoc } from "./samples";
import { switchType } from "./switch";
import { CHART_TYPES, type ChartType } from "./types";

const rank = (text: string) => {
  const { doc } = takeTable(blankDoc(), tableOf(text));
  return rankFits(datasetOf(doc.data), doc.spec);
};
const best = (text: string) => rank(text)[0].type;
const rows = (count: number, line: (i: number) => string) => Array.from({ length: count }, (_, i) => line(i)).join("\n");

describe("which chart fits", () => {
  it.each<[ChartType, string]>([
    ["column", "Team\tPoints\nReds\t12\nBlues\t19\nGreens\t7\nWhites\t15"],
    ["bar", "Question\tVotes\nWhere should the new bench go?\t12\nWho has the key to the shed?\t19\nShould the pond get a fountain?\t7"],
    ["line", `Date\tVisitors\n${rows(20, (i) => `2025-01-${String(i + 1).padStart(2, "0")}\t${100 + i * 3}`)}`],
    ["waterfall", "Item\tAmount\nTickets\t900\nHall\t-400\nCakes\t120\nBand\t-250"],
    ["slope", "Town\t2015\t2025\nYork\t20\t31\nLeeds\t44\t40\nHull\t18\t25"],
    ["histogram", `Runner\tMinutes\n${rows(60, (i) => `R${i}\t${40 + ((i * 7) % 23)}`)}`],
    ["scatter", `Minutes\tDecisions\n${rows(12, (i) => `${[30, 10, 90, 45, 15, 120, 60, 75, 110, 40, 50, 20][i]}\t${[7, 9, 3, 6, 8, 1, 4, 3, 2, 7, 6, 8][i]}`)}`],
    ["line", `Depth\tPressure\n${rows(10, (i) => `${i * 10}\t${1 + i * 0.98}`)}`],
    ["heatmap", "Day\tMorning\tMidday\tEvening\tNight\nMonday\t14\t18\t9\t3\nTuesday\t12\t17\t8\t2\nWednesday\t11\t16\t9\t4\nThursday\t12\t17\t8\t3\nFriday\t11\t15\t7\t4"],
  ])("puts %s first", (type, text) => {
    expect(best(text)).toBe(type);
  });

  it("ranks every kind once and says why", () => {
    for (const sample of SAMPLES) {
      const doc = sampleDoc(sample);
      const fits = rankFits(datasetOf(doc.data), doc.spec);
      expect(fits.map((fit) => fit.type).sort()).toEqual(CHART_TYPES.map((kind) => kind.id).sort());
      expect(fits.every((fit) => fit.reason.length > 10 && fit.score >= 0 && fit.score <= 100)).toBe(true);
      expect(fits.map((fit) => fit.score)).toEqual(fits.map((fit) => fit.score).sort((a, b) => b - a));
    }
  });

  it("warns of pies with too many slices or negative parts", () => {
    const pie = (text: string) => rank(text).find((fit) => fit.type === "pie");
    const trees = ["Ash", "Birch", "Cedar", "Elm", "Fir", "Hazel", "Larch", "Oak", "Yew"];
    expect(pie(`Tree\tVotes\n${trees.map((tree, i) => `${tree}\t${i + 1}`).join("\n")}`)?.reason).toBe("More than seven slices are hard to compare.");
    expect(pie("Name\tGain\nA\t5\nB\t-2\nC\t3")?.reason).toBe("Parts of a whole cannot be negative.");
  });

  it.each<[ChartType, string, string]>([
    ["bar", "Rows in an order read better from left to right.", "Age\tVisitors\n18–24\t30\n25–34\t10\n35–44\t90"],
    ["area", "One amount from row to row: the filled area shows how much.", "Age\tVisitors\n18–24\t30\n25–34\t10\n35–44\t90"],
    ["pie", "A few parts of one whole.", "Fruit\tShare\nPears\t40%\nApples\t35%\nFigs\t25%"],
    ["pie", "The numbers are not parts of one whole.", "Fruit\tScore\nPears\t40%\nApples\t85%\nFigs\t25%"],
    ["donut", "A circle shows only one of the columns.", "Meeting\tMinutes\tDecisions\nA\t30\t7\nB\t10\t9\nC\t90\t3"],
    ["combo", "The numbers differ much in size, so one column gets its own axis.", "Meeting\tMinutes\tDecisions\nA\t30\t7\nB\t10\t9\nC\t90\t3"],
    ["combo", "The columns have different units, so one gets its own axis.", "Fruit\tShare\tPrice\nPears\t40%\t€3\nApples\t85%\t€4\nFigs\t25%\t€3"],
  ])("says of %s what is true of this table: %s", (type, reason, text) => {
    expect(rank(text).find((fit) => fit.type === type)?.reason).toBe(reason);
  });

  it("asks about the data and not about the chart on screen", () => {
    const sample = findSample("campaigns");
    if (!sample) throw new Error("The sample is gone.");
    const doc = sampleDoc(sample);
    const ds = datasetOf(doc.data);
    const asColumn = { ...doc.spec, ...switchType(doc.spec, ds, "column") };
    expect(rankFits(ds, asColumn).map((fit) => fit.type)).toEqual(rankFits(ds, doc.spec).map((fit) => fit.type));
  });
});

describe("switching the kind of chart", () => {
  const plan = (id: string) => {
    const sample = findSample(id);
    if (!sample) throw new Error(`No sample ${id}.`);
    const doc = sampleDoc(sample);
    return { ds: datasetOf(doc.data), spec: doc.spec };
  };

  it("to a pie and back brings every column back", () => {
    const { ds, spec } = plan("shop");
    const pie = { ...spec, ...switchType(spec, ds, "pie") };
    const back = { ...pie, ...switchType(pie, ds, "line") };
    expect(back.series).toEqual(spec.series);
  });

  it("to a scatter takes numbers for both axes and the names for the dots", () => {
    const { ds, spec } = plan("campaigns");
    const column = { ...spec, ...switchType(spec, ds, "column") };
    expect(ds.columns[column.x ?? -1].type).toBe("text");
    const scatter = { ...column, ...switchType(column, ds, "scatter") };
    expect([scatter.x, scatter.label]).toEqual([1, 0]);
    expect(scatter.series).not.toContain(1);
  });

  it("to bubbles never plots the size as a height as well", () => {
    const { ds, spec } = plan("campaigns");
    const column = { ...spec, ...switchType(spec, ds, "column") };
    const bubble = { ...column, ...switchType(column, ds, "bubble") };
    expect(bubble.size).not.toBeNull();
    expect(bubble.series).not.toContain(bubble.size);
  });

  it("to small multiples shares a scale only among like and like", () => {
    const meetings = plan("meetings");
    expect(switchType({ ...meetings.spec, series: [1, 2] }, meetings.ds, "multiples").sameScale).toBe(false);
    const shop = plan("shop");
    expect(switchType(shop.spec, shop.ds, "multiples").sameScale).toBe(true);
  });

  it("to a chart that compares brings company for a single column", () => {
    const { ds, spec } = plan("shop");
    const alone = { ...spec, type: "line" as const, series: [2] };
    for (const type of ["slope", "multiples", "heatmap", "combo"] as const) expect({ ...alone, ...switchType(alone, ds, type) }.series.length).toBeGreaterThan(1);
  });
});
