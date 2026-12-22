import { parseDelimited, trimGrid, type Trimmed } from "./parse";

export interface LoadedSheet extends Trimmed {
  name: string;
}

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const ACCEPT = ".csv,.tsv,.tab,.txt,.xlsx,.xlsm,.xls,.ods";

export const isWorkbook = (name: string) => /\.(xlsx|xlsm|xls|ods)$/i.test(name);

/**
 * Bytes to text. Excel saves "Unicode text" as UTF-16 and plain CSV in the old code page of Windows,
 * so a file that is no valid UTF-8 is read as Windows-1252 instead of showing question marks.
 */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  // UTF-16 without a mark: every second byte of plain text is zero.
  const start = bytes.subarray(0, 400);
  let odd = 0;
  let even = 0;
  start.forEach((b, i) => {
    if (b !== 0) return;
    if (i % 2 === 1) odd++;
    else even++;
  });
  if (start.length >= 8 && odd > start.length * 0.3 && even < start.length * 0.05) return new TextDecoder("utf-16le").decode(bytes);
  if (start.length >= 8 && even > start.length * 0.3 && odd < start.length * 0.05) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/**
 * Reads a CSV/TSV/text file or a spreadsheet into rows of text. When it cannot, the error says why in
 * plain English, which is the key of its translation. Spreadsheet cells come through as
 * they are displayed (so $1,200 and 45% keep their meaning) and are then parsed like pasted data.
 * The spreadsheet reader is loaded only when one is opened.
 */
export async function readDataFile(file: File): Promise<LoadedSheet[]> {
  if (file.size > MAX_FILE_BYTES) throw new Error("That file is larger than 25 MB.");
  if (isWorkbook(file.name)) {
    const XLSX = await import("xlsx");
    const buffer = await file.arrayBuffer();
    let book;
    try {
      book = XLSX.read(buffer, { dateNF: "yyyy-mm-dd" });
    } catch {
      throw new Error("It may be damaged, or locked with a password. Save it again as XLSX or CSV and open that copy.");
    }
    const sheets = book.SheetNames.map((name) => {
      const grid = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name], { header: 1, raw: false, defval: "", blankrows: false });
      return { name, ...trimGrid(grid.map((row) => row.map((cell) => (cell === null || cell === undefined ? "" : String(cell))))) };
    }).filter((s) => s.rows.length > 0);
    if (sheets.length === 0) throw new Error("That workbook has no data in it.");
    return sheets;
  }
  const text = decodeText(new Uint8Array(await file.arrayBuffer()));
  if (text.includes("\u0000")) throw new Error("That does not look like a text or spreadsheet file.");
  const sheet = trimGrid(parseDelimited(text, undefined, false));
  if (sheet.rows.length === 0) throw new Error("That file is empty.");
  return [{ name: file.name, ...sheet }];
}
