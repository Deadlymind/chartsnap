import { describe, expect, it } from "vitest";
import { balanceText, truncate, wrapText } from "./svg";

/** Every letter is as wide as its size, so a width is a number of letters. */
const letters = (text: string) => Array.from(text).length;
const wrap = (text: string, room: number, lines = 3) => wrapText(text, room, 1, 400, letters, lines);

describe("breaking a text into lines", () => {
  it("breaks between words, keeps line breaks, and breaks a word only when it is wider than the line", () => {
    expect(wrap("Umbrella sales doubled", 14)).toEqual(["Umbrella sales", "doubled"]);
    expect(wrap("one\ntwo three", 20)).toEqual(["one", "two three"]);
    expect(wrap("see example.com/long now", 8)).toEqual(["see", "example.", "com/lon…"]);
    expect(wrap("see example.com/long now", 8, 4)).toEqual(["see", "example.", "com/long", "now"]);
  });

  it("knows the words of languages that are written without spaces", () => {
    expect(wrap("三月之后，雨伞销量翻了一番", 7)).toEqual(["三月之后，雨伞", "销量翻了一番"]);
    expect(wrap("三月之后，雨伞销量翻了一番", 4)[1]).not.toMatch(/^，/);
    for (const room of [4, 5, 6, 7, 8, 9]) for (const line of wrap("傘の売上は「3月」以降に2倍になった", room, 9)) {
      expect(line, `${room} letters`).not.toMatch(/^[はのに」]/);
      expect(line, `${room} letters`).not.toMatch(/[「2]$/);
    }
    expect(wrap("ChartSnap 는 표를 읽는다", 12)).toEqual(["ChartSnap 는", "표를 읽는다"]);
  });

  it("puts a space back only where there was one", () => {
    const text = "雨伞 销量 in 2025年 doubled";
    expect(wrap(text, 99)).toEqual([text]);
    expect(wrap("三月之后，雨伞销量翻了一番", 99)).toEqual(["三月之后，雨伞销量翻了一番"]);
  });

  it("evens out the lines of a headline", () => {
    expect(balanceText("The biggest jump came in April this year", 33, 1, 800, letters)).toEqual(["The biggest jump came", "in April this year"]);
    expect(balanceText("Short", 33, 1, 800, letters)).toEqual(["Short"]);
  });
});

describe("shortening a text", () => {
  it("ends it with an ellipsis that fits", () => {
    expect(truncate("Umbrella sales", 8, 1, 400, letters)).toBe("Umbrell…");
    expect(truncate("Umbrella", 8, 1, 400, letters)).toBe("Umbrella");
  });
});
