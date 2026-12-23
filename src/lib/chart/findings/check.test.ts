import { describe, expect, it } from "vitest";
import { datasetOf, insertColumn, takeTable, writeCells } from "../document";
import { editSpec } from "../presentation";
import { SAMPLES, findSample, sampleDoc } from "../samples";
import { switchType } from "../switch";
import { CHART_TYPES, type ChartDoc } from "../types";
import { doubtOf, factsOf, findStories } from "./index";

const sample = (id: string): ChartDoc => {
  const found = findSample(id);
  if (!found) throw new Error(`No sample ${id}.`);
  return sampleDoc(found);
};
const put = (doc: ChartDoc, row: number, col: number, value: string): ChartDoc => ({ ...doc, data: writeCells(doc.data, row, col, [[value]]) });
const doubt = ({ data, spec }: ChartDoc) => {
  const ds = datasetOf(data);
  return doubtOf(spec, ds, findStories(ds, spec));
};
/** The chart with a headline in somebody's own words, written for the numbers as they are. */
function headed(doc: ChartDoc, title: string): ChartDoc {
  const ds = datasetOf(doc.data);
  const spec = editSpec(doc.spec, { title, story: null });
  return { ...doc, spec: { ...spec, checked: factsOf(title, spec, ds, findStories(ds, spec)) } };
}

describe("a headline that somebody wrote", () => {
  it.each(SAMPLES.map(({ id }) => id))("fits the sample %s as it comes", (id) => {
    expect(doubt(sample(id))).toBeNull();
  });

  it("is left alone while the numbers still say the same", () => {
    const bakery = sample("bakery");
    expect(doubt(put(bakery, 1, 1, "1,900"))).toBeNull();
    expect(doubt(put(bakery, 2, 1, "2,700"))).toBeNull();
    for (const { id } of CHART_TYPES) expect(doubt({ ...bakery, spec: { ...bakery.spec, ...switchType(bakery.spec, datasetOf(bakery.data), id) } }), id).toBeNull();
    expect(doubt(put(sample("revenue"), 3, 2, "$23,000"))).toBeNull();
    expect(doubt(put(headed(sample("umbrellas"), "The rain came in April"), 8, 1, "90"))).toBeNull();
  });

  it("is questioned when another name comes out on top", () => {
    expect(doubt(put(sample("bakery"), 1, 1, "4,100"))?.now?.title).toBe("Sourdough loaf came out on top with 4,100");
  });

  it("is questioned when the story behind it goes away", () => {
    const rain = headed(sample("umbrellas"), "The rain came in April");
    expect(doubt(put(rain, 4, 1, "40"))).not.toBeNull();
    expect(doubt(put(rain, 7, 1, "300"))).not.toBeNull();
  });

  it("is held to the figures it names", () => {
    const record = headed(sample("umbrellas"), "Sales reached 92 in July");
    expect(doubt(put(record, 8, 1, "90"))).toBeNull();
    expect(doubt(put(record, 7, 1, "94"))).not.toBeNull();
  });

  it("is still watched after its columns have moved", () => {
    const wide = { ...sample("bakery"), ...insertColumn(sample("bakery"), 1) };
    expect(doubt(wide)).toBeNull();
    expect(doubt(put(wide, 1, 2, "1,900"))).toBeNull();
    expect(doubt(put(wide, 1, 2, "4,100"))?.now?.title).toContain("4,100");
  });

  it("is questioned as soon as it stands over another table", () => {
    const hats = takeTable(headed(sample("bakery"), "Baguettes come fourth"), { rows: [["Shop", "Hats"], ["Bow Street", "1"], ["High Street", "2"], ["Mill Lane", "9"]] }).doc;
    expect(hats.spec.title).toBe("Baguettes come fourth");
    expect(doubt(hats)?.now?.title).toContain("Mill Lane");
  });

  it("is never questioned when it follows the numbers by itself", () => {
    expect(doubt(put(sample("umbrellas"), 7, 1, "300"))).toBeNull();
  });
});
