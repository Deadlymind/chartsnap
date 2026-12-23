/** A PDF with one page and one picture on it, as large as the page. The print window makes one too, but asks for a printer first. */

/** A pixel on a page is three quarters of a point. */
const POINT = 0.75;

export interface Pixels {
  width: number;
  height: number;
  /** Red, green, blue and opacity, row by row. */
  data: Uint8ClampedArray;
}

const ascii = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));
/** Any language fits into a text in hexadecimal. */
const hexText = (text: string) => `<FEFF${Array.from({ length: text.length }, (_, i) => text.charCodeAt(i).toString(16).padStart(4, "0")).join("").toUpperCase()}>`;

/** Squeezes the pixels, which are mostly paper. An old browser writes them as they are. */
async function squeeze(bytes: Uint8Array<ArrayBuffer>): Promise<{ bytes: Uint8Array<ArrayBuffer>; filter: string }> {
  if (typeof CompressionStream === "undefined") return { bytes, filter: "" };
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
  return { bytes: new Uint8Array(await new Response(stream).arrayBuffer()), filter: " /Filter /FlateDecode" };
}

export async function pdfOf({ width, height, data }: Pixels, page: { width: number; height: number }, title: string): Promise<Uint8Array<ArrayBuffer>[]> {
  const count = width * height;
  const colours = new Uint8Array(count * 3);
  const cover = new Uint8Array(count);
  let clear = false;
  for (let i = 0; i < count; i++) {
    colours[i * 3] = data[i * 4];
    colours[i * 3 + 1] = data[i * 4 + 1];
    colours[i * 3 + 2] = data[i * 4 + 2];
    cover[i] = data[i * 4 + 3];
    clear ||= cover[i] < 255;
  }
  const image = await squeeze(colours);
  const mask = clear ? await squeeze(cover) : null;
  const [w, h] = [page.width * POINT, page.height * POINT];
  const picture = (space: string, filter: string, length: number, more = "") =>
    `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /${space} /BitsPerComponent 8${filter}${more} /Length ${length} >>`;
  const draw = `q ${w} 0 0 ${h} 0 0 cm /Chart Do Q`;
  const objects: [head: string, stream?: Uint8Array<ArrayBuffer>][] = [
    ["<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>"],
    ["<< /Type /Pages /Kids [3 0 R] /Count 1 >>"],
    [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Chart 5 0 R >> >> /Contents 4 0 R >>`],
    [`<< /Length ${draw.length} >>`, ascii(draw)],
    [picture("DeviceRGB", image.filter, image.bytes.length, mask ? " /SMask 7 0 R" : ""), image.bytes],
    [`<< /Title ${hexText(title)} /Producer (ChartSnap) >>`],
    ...(mask ? [[picture("DeviceGray", mask.filter, mask.bytes.length), mask.bytes] as [string, Uint8Array<ArrayBuffer>]] : []),
  ];

  const parts: Uint8Array<ArrayBuffer>[] = [];
  let at = 0;
  const write = (piece: string | Uint8Array<ArrayBuffer>) => {
    const bytes = typeof piece === "string" ? ascii(piece) : piece;
    parts.push(bytes);
    at += bytes.length;
  };
  // The second line tells mail programs that this is no text.
  write("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
  const places = objects.map(([head, stream], i) => {
    const place = at;
    write(`${i + 1} 0 obj\n${head}\n`);
    if (stream) {
      write("stream\n");
      write(stream);
      write("\nendstream\n");
    }
    write("endobj\n");
    return place;
  });
  const table = at;
  write(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${places.map((place) => `${String(place).padStart(10, "0")} 00000 n \n`).join("")}`);
  write(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  return parts;
}
