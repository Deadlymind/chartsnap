import { afterEach, describe, expect, it } from "vitest";
import { setDictionary } from "@/i18n";
import { areWeekdays, labelsInOrder, spellAll } from "./calendar";

afterEach(() => setDictionary("en", {}));

describe("months and weekdays in a sentence", () => {
  it("are written in full", () => {
    expect(spellAll(["Jan", "Feb.", "Mar 2025", "Sept"])).toEqual(["January", "February", "March 2025", "September"]);
    expect(spellAll(["Mon", "Tue", "Wed"])).toEqual(["Monday", "Tuesday", "Wednesday"]);
    expect(spellAll(["Jan", "Feb", "Mar", "Total"])).toEqual(["January", "February", "March", "Total"]);
  });

  it("are written in the language of the page, whatever the table speaks", () => {
    setDictionary("de", {});
    expect(spellAll(["Jan", "Feb", "Mär", "Mai"])).toEqual(["Januar", "Februar", "März", "Mai"]);
    expect(spellAll(["Mar", "May", "Oct"])).toEqual(["März", "Mai", "Oktober"]);
    expect(spellAll(["Mo", "Di", "Mi"])).toEqual(["Montag", "Dienstag", "Mittwoch"]);
  });

  it("are told apart by their neighbours", () => {
    expect(spellAll(["Ada", "Jan", "Chidi"])).toEqual(["Ada", "Jan", "Chidi"]);
    setDictionary("fr", {});
    expect(spellAll(["lun.", "mar.", "mer."])).toEqual(["lundi", "mardi", "mercredi"]);
    expect(spellAll(["janv.", "févr.", "mars"])).toEqual(["janvier", "février", "mars"]);
  });
});

describe("labels that carry their own order", () => {
  it("are months, weekdays, numbered steps and quarters", () => {
    for (const labels of [["Nov", "Dec", "Jan"], ["Fri", "Sat", "Sun"], ["Week 1", "Week 2", "Week 3"], ["18–24", "25–34", "65+"], ["Q3 2024", "Q4 2024", "Q1 2025"]]) expect(labelsInOrder(labels)).toBe(true);
    for (const labels of [["Jan", "Mar", "Feb"], ["Oslo", "Lagos", "Vienna"], ["Room 4", "Room 2", "Room 9"]]) expect(labelsInOrder(labels)).toBe(false);
    expect(areWeekdays(["Sat", "Sun"])).toBe(true);
  });
});
