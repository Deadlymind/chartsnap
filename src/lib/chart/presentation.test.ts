import { afterEach, describe, expect, it } from "vitest";
import { setDictionary } from "@/i18n";
import { chartTypeName, dataRows, leftOut, presentData, sampleText } from "./presentation";
import { findSample, sampleDoc } from "./samples";

afterEach(() => setDictionary("en", {}));

const umbrellas = findSample("umbrellas");
if (!umbrellas) throw new Error("The sample is gone.");
const { data } = sampleDoc(umbrellas);

describe("sample tables in another language", () => {
  it("write their dates the way the language does", () => {
    expect(["Mar", "Mar 2025", "March 2024", "Q3 2024", "Wednesday"].map((text) => sampleText(text, "en"))).toEqual(["Mar", "Mar 2025", "March 2024", "Q3 2024", "Wednesday"]);
    expect(["Mar", "March 2024", "Wednesday"].map((text) => sampleText(text, "de"))).toEqual(["Mär", "März 2024", "Mittwoch"]);
    expect(sampleText("March 2024", "ar")).toMatch(/2024$/);
  });

  it("change what is shown, never what was typed", () => {
    setDictionary("de", { Month: "Monat" });
    expect(presentData(data, "de").data.cells.slice(0, 4).map(([first]) => first)).toEqual(["Monat", "Jan", "Feb", "Mär"]);
    const cells = data.cells.map((row, i) => (i === 3 ? ["Mar", "45"] : row));
    const typed = { ...data, cells, seeded: data.seeded?.map((row, i) => (i === 3 ? [false, false] : row)) };
    expect(presentData(typed, "de").data.cells[3][0]).toBe("Mar");
  });
});

describe("words about a table", () => {
  it("count its rows without the header, and name what did not fit", () => {
    expect(dataRows(data)).toBe("8 rows");
    expect(leftOut({ rows: [], total: 5201, wide: 2 })).toBe("Only the first 5,000 rows are used. The table has 5,200 rows.");
    expect(leftOut({ rows: [], total: 10, wide: 72 })).toBe("Only the first 60 columns are used. The table has 72 columns.");
    expect(leftOut({ rows: [], total: 10, wide: 2 })).toBeUndefined();
  });

  it("call a kind of chart by its full name", () => {
    expect((["column", "histogram", "slope", "multiples"] as const).map(chartTypeName)).toEqual(["Column chart", "Histogram", "Slope chart", "Small multiples"]);
  });
});
