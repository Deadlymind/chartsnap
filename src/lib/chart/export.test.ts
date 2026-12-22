import { describe, expect, it } from "vitest";
import { draw, readDoc } from "./draw";
import { embedPage, embedSnippet, maxPngScale, svgCode, svgFile, svgInteractive } from "./export";
import { sampleRows, thumbnail } from "./thumb";
import { findSample, sampleDoc } from "./samples";
import { estimateWidth } from "./svg";
import { CHART_TYPES } from "./types";
import { asKind } from "./examples";

const umbrellas = findSample("umbrellas");
if (!umbrellas) throw new Error("The sample is gone.");
const doc = sampleDoc(umbrellas);
const scene = draw(readDoc(doc, "en"), estimateWidth);

describe("the SVG file", () => {
  it("holds real text and nothing the page needs only for itself", async () => {
    const svg = svgCode(scene);
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(svg).toContain(">Umbrella sales doubled after March</text>");
    expect(svg).not.toMatch(/ data-/);
    expect(svgInteractive(scene)).toMatch(/ data-h/);
    // Without a page there is no font to put inside, and the file is still whole.
    expect(await svgFile(scene, "franklin")).toBe(svg);
  });

  it("closes every tag it opens", () => {
    for (const { id } of CHART_TYPES) {
      const open: string[] = [];
      for (const [, close, tag, rest] of svgCode(draw(readDoc(asKind(doc, id), "en"), estimateWidth)).matchAll(/<(\/?)([a-zA-Z]+)([^>]*)>/g)) {
        if (close) expect(open.pop()).toBe(tag);
        else if (!rest.endsWith("/")) open.push(tag);
      }
      expect(open).toEqual([]);
    }
  });
});

describe("the embed code", () => {
  it("brings a script that runs and the values it shows", async () => {
    const snippet = await embedSnippet(scene, "arial");
    const [, values, script] = /<script type="application\/json">(.*?)<\/script>\s*<script>([\s\S]*?)<\/script>/.exec(snippet) ?? [];
    expect(() => new Function(script)).not.toThrow();
    const read = JSON.parse(values) as { title: string; rows: unknown[] }[];
    expect(read).toHaveLength(scene.hits.length);
    expect(read[0].title).toContain("Jan");
  });

  it("does not let a table end the script", async () => {
    const cells = doc.data.cells.map((row, i) => (i === 1 ? ["</script><script>alert(1)</script>", "5"] : row));
    const trick = draw(readDoc({ ...doc, data: { ...doc.data, cells, seeded: undefined } }, "en"), estimateWidth);
    const snippet = await embedSnippet(trick, "arial");
    expect(snippet.match(/<\/script>/g)).toHaveLength(2);
    expect(snippet).not.toContain("<script>alert");
  });

  it("stands in a page of its own", () => {
    const page = embedPage("<figure></figure>", 'Tea < coffee & "cake"');
    expect(page).toContain("<title>Tea &lt; coffee &amp; \"cake\"</title>");
    expect(page).toMatch(/^<!doctype html>\n<html lang="en" dir="ltr">/);
  });
});

it("a PNG never grows larger than a canvas can", () => {
  expect(maxPngScale({ width: 1280, height: 720 })).toBe(4);
  expect(maxPngScale({ width: 4000, height: 4000 })).toBe(2);
  expect(maxPngScale({ width: 5000, height: 200 })).toBe(3);
});

describe("thumbnails", () => {
  it("hold only marks, for every kind", () => {
    const { ds, spec } = readDoc(doc, "en");
    for (const { id } of CHART_TYPES) {
      const picture = thumbnail(ds, { ...spec, ...asKind(doc, id).spec }, 60, 40);
      if (picture) expect(picture).not.toContain("<text");
    }
  });

  it("of a long table are made from a part of it", () => {
    const { ds } = readDoc(doc, "en");
    const long = { ...ds, rowCount: 3000, at: Array.from({ length: 3000 }, (_, i) => i), columns: ds.columns.map((c) => ({ ...c, raw: Array.from({ length: 3000 }, () => "1"), keys: undefined, num: Array.from({ length: 3000 }, (_, i) => i), time: [] })) };
    const small = sampleRows(long);
    expect(small.rowCount).toBe(60);
    expect(small.columns[1].num[59]).toBe(2950);
    expect(sampleRows(ds)).toBe(ds);
  });
});
