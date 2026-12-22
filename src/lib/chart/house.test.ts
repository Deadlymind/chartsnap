import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PRESETS, loadStyles, lookOf, readStylesFile, sameLook, storeStyles, stylesFile } from "./house";
import { defaultSpec } from "./types";

/** Enough of a browser's storage. */
function storage() {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
}

const look = { ...lookOf(defaultSpec()), font: "georgia" as const, palette: "own", ownColors: ["#112233", "#445566"], margin: 1.4 };

describe("a house style file", () => {
  it("brings a style to another browser", () => {
    const [style, ...others] = readStylesFile(stylesFile([{ id: "x", name: "Harbour news", look }])) ?? [];
    expect(others).toEqual([]);
    expect(style.name).toBe("Harbour news");
    expect(style.id).not.toBe("x");
    expect(sameLook(style.look, look)).toBe(true);
  });

  it("is refused when it is something else", () => {
    for (const text of ["", "not json", "[]", "null", "5", '{"styles":[]}', '{"styles":[{"name":"","look":{"font":"arial"}}]}', '{"styles":[{"name":"No look"}]}', '{"name":"cars","look":{"wheels":4}}']) expect(readStylesFile(text), text).toBeNull();
  });

  it("may hold nonsense in some places, which the desk's own look replaces", () => {
    const file = JSON.stringify({ styles: [{ name: " Mixed ", look: { font: "comic", margin: 900, textScale: "large", palette: "blues", ownColors: ["red"], theme: "page", rule: false } }] });
    const [style] = readStylesFile(file) ?? [];
    expect(style.name).toBe("Mixed");
    expect(style.look).toEqual({ ...PRESETS[0].look, palette: "blues", rule: false });
  });
});

describe("own styles", () => {
  beforeEach(() => vi.stubGlobal("window", { localStorage: storage(), addEventListener: () => {}, removeEventListener: () => {} }));
  afterEach(() => vi.unstubAllGlobals());

  it("stay in this browser until they are removed", () => {
    expect(loadStyles()).toEqual([]);
    expect(storeStyles([{ id: "a", name: "Harbour news", look }])).toBe(true);
    expect(loadStyles()).toEqual([{ id: "a", name: "Harbour news", look }]);
    storeStyles([]);
    expect(loadStyles()).toEqual([]);
  });

  it("say so when the browser has no room for them", () => {
    vi.stubGlobal("window", { localStorage: { getItem: () => null, setItem: () => { throw new Error("full"); }, removeItem: () => {} } });
    expect(storeStyles([{ id: "a", name: "Harbour news", look }])).toBe(false);
  });
});

it("every style that comes with the app is a whole look", () => {
  for (const style of PRESETS) expect(Object.values(style.look).every((value) => value !== undefined)).toBe(true);
  expect(new Set(PRESETS.map((style) => style.id)).size).toBe(PRESETS.length);
});
