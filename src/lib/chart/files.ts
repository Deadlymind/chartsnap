import { t } from "@/i18n";
import { parseDelimited } from "./parse";

export interface LoadedSheet {
  name: string;
  rows: string[][];
}

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const ACCEPT = ".csv,.tsv,.tab,.txt,.xlsx,.xlsm,.xls,.ods";

/**
 * Reads a CSV/TSV/text file or a spreadsheet into rows of text. Spreadsheet cells come through as
 * they are displayed (so $1,200 and 45% keep their meaning) and are then parsed like pasted data.
 * The spreadsheet reader is loaded only when one is opened.
 */
export async function readDataFile(file: File): Promise<LoadedSheet[]> {
  if (file.size > MAX_FILE_BYTES) throw new Error(t("That file is larger than 25 MB."));
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  if (["xlsx", "xlsm", "xls", "ods"].includes(ext)) {
    const XLSX = await import("xlsx");
    const buffer = await file.arrayBuffer();
    let book;
    try {
      book = XLSX.read(buffer, { dateNF: "yyyy-mm-dd" });
    } catch {
      throw new Error(t("That file could not be read."));
    }
    const sheets = book.SheetNames.map((name) => {
      const grid = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name], { header: 1, raw: false, defval: "", blankrows: false });
      return { name, rows: grid.map((row) => row.map((cell) => (cell === null || cell === undefined ? "" : String(cell).trim()))) };
    }).filter((s) => s.rows.some((r) => r.some((c) => c !== "")));
    if (sheets.length === 0) throw new Error(t("That workbook has no data in it."));
    return sheets;
  }
  const text = await file.text();
  if (text.includes("\u0000")) throw new Error(t("That does not look like a text or spreadsheet file."));
  const rows = parseDelimited(text);
  if (rows.length === 0) throw new Error(t("That file is empty."));
  return [{ name: file.name, rows }];
}
