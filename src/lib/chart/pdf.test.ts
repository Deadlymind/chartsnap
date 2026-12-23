import { describe, expect, it } from "vitest";
import { pdfOf } from "./pdf";

/** Three pixels in two rows: white, coral, white over blue, white, clear. */
const PIXELS = [
  [255, 255, 255, 255], [211, 67, 40, 255], [255, 255, 255, 255],
  [18, 88, 176, 255], [255, 255, 255, 255], [0, 0, 0, 0],
];
const drawing = (rows: number[][]) => ({ width: 3, height: rows.length / 3, data: new Uint8ClampedArray(rows.flat()) });

async function file(rows: number[][], title: string) {
  const parts = await pdfOf(drawing(rows), { width: 1280, height: 720 }, title);
  const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
  return { bytes, text: Array.from(bytes, (byte) => String.fromCharCode(byte)).join("") };
}
/** The unpacked stream of an object. */
async function stream(bytes: Uint8Array<ArrayBuffer>, text: string, id: number): Promise<number[]> {
  const from = text.indexOf("stream\n", text.indexOf(`${id} 0 obj`)) + 7;
  const length = Number(/\/Length (\d+)/.exec(text.slice(text.indexOf(`${id} 0 obj`)))?.[1]);
  const packed = new Blob([bytes.slice(from, from + length)]).stream().pipeThrough(new DecompressionStream("deflate"));
  return [...new Uint8Array(await new Response(packed).arrayBuffer())];
}

describe("a PDF file", () => {
  it("has one page as large as the chart: 1280 × 720 pixels are 960 × 540 points", async () => {
    const { text } = await file(PIXELS, "Rain");
    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text).toContain("/MediaBox [0 0 960 540]");
    expect(text).toContain("/Count 1");
    expect(text.endsWith("%%EOF\n")).toBe(true);
  });

  it("finds each of its objects where its table says", async () => {
    const { text } = await file(PIXELS, "Rain");
    const table = Number(/startxref\n(\d+)/.exec(text)?.[1]);
    expect(text.slice(table, table + 4)).toBe("xref");
    const places = [...text.slice(table).matchAll(/^(\d{10}) 00000 n /gm)].map((match) => Number(match[1]));
    expect(places).toHaveLength(7);
    places.forEach((place, i) => expect(text.slice(place, place + 7)).toBe(`${i + 1} 0 obj`));
    expect(text).toContain("/Size 8 ");
  });

  it("keeps every pixel, and what is clear stays clear", async () => {
    const { bytes, text } = await file(PIXELS, "Rain");
    expect(await stream(bytes, text, 5)).toEqual(PIXELS.flatMap((pixel) => pixel.slice(0, 3)));
    expect(await stream(bytes, text, 7)).toEqual(PIXELS.map((pixel) => pixel[3]));
    // Without a clear pixel it needs no mask.
    const solid = await file(PIXELS.slice(0, 3), "Rain");
    expect(solid.text).not.toContain("/SMask");
    expect(solid.text).toContain("/Size 7 ");
  });

  it("carries its headline in any language as its title", async () => {
    // Four digits for each letter: G, r, ö, ß, e, a space and 図, after the mark that says so.
    expect((await file(PIXELS, "Größe 図")).text).toContain("/Title <FEFF0047007200F600DF0065002056F3>");
  });
});
