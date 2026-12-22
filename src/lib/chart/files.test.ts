import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { MAX_FILE_BYTES, decodeText, isWorkbook, readDataFile } from "./files";

const file = (name: string, ...parts: BlobPart[]) => new File(parts, name);

/** Two bytes for each character, the way Excel writes "Unicode text". */
function utf16(text: string, big: boolean): Uint8Array {
  const bytes = new Uint8Array(text.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < text.length; i++) view.setUint16(i * 2, text.charCodeAt(i), !big);
  return bytes;
}

describe("the bytes of a text file", () => {
  const text = "Café\tUmsatz\nMünchen\t1.284,50 €";

  it("are read in the encodings that Excel writes", () => {
    expect(decodeText(new TextEncoder().encode(text))).toBe(text);
    expect(decodeText(utf16(`\uFEFF${text}`, false))).toBe(text);
    expect(decodeText(utf16(`\uFEFF${text}`, true))).toBe(text);
  });

  it("are recognised as UTF-16 without a mark at the start", () => {
    expect(decodeText(utf16(text, false))).toBe(text);
    expect(decodeText(utf16(text, true))).toBe(text);
  });

  it("fall back to the old code page of Windows", () => {
    // M ü n c h e n ; C a f é
    expect(decodeText(new Uint8Array([0x4d, 0xfc, 0x6e, 0x63, 0x68, 0x65, 0x6e, 0x3b, 0x43, 0x61, 0x66, 0xe9]))).toBe("München;Café");
  });
});

describe("a data file", () => {
  it("becomes rows of text", async () => {
    const [sheet] = await readDataFile(file("boats.csv", "Boat,Crew\r\n\"Gull, the second\",4\r\n\r\nHeron,6\r\n"));
    expect(sheet).toEqual({ name: "boats.csv", rows: [["Boat", "Crew"], ["Gull, the second", "4"], ["Heron", "6"]], total: 3, wide: 2 });
  });

  it("says so when it is empty, too large or something else", async () => {
    await expect(readDataFile(file("nothing.csv", " \n\n"))).rejects.toThrow("That file is empty.");
    await expect(readDataFile(file("photo.csv", new Uint8Array([1, 2, 0, 0, 3, 0, 0, 0, 250])))).rejects.toThrow("That does not look like a text or spreadsheet file.");
    const large = file("large.csv", "a,b");
    Object.defineProperty(large, "size", { value: MAX_FILE_BYTES + 1 });
    await expect(readDataFile(large)).rejects.toThrow("That file is larger than 25 MB.");
  });

  it("may be a workbook, whose cells arrive as they look in it", async () => {
    const book = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([["Port", "Fish", "Fee"], ["Hull", 1200, 0.45], ["Whitby", 800, 0.3]]);
    sheet.B2.z = "#,##0";
    sheet.C2.z = "0%";
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([[]]), "Empty");
    XLSX.utils.book_append_sheet(book, sheet, "Landings");
    const bytes = XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const sheets = await readDataFile(file("fish.xlsx", bytes));
    expect(sheets).toHaveLength(1);
    expect(sheets[0]).toMatchObject({ name: "Landings", rows: [["Port", "Fish", "Fee"], ["Hull", "1,200", "45%"], ["Whitby", "800", "0.3"]] });
  });

  it("is known as a workbook by its name", () => {
    expect(["a.xlsx", "a.XLS", "a.ods", "a.xlsm"].every(isWorkbook)).toBe(true);
    expect(["a.csv", "xlsx", "a.xlsx.txt"].some(isWorkbook)).toBe(false);
  });
});
