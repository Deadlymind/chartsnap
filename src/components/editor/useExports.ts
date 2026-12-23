"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { copy, fileName, save, toast } from "@/kit";
import { embedSnippet, maxPngScale, pdfBlob, pngBlob, svgFile } from "@/lib/chart/export";
import { datasetToCsv } from "@/lib/chart/parse";
import type { Scene } from "@/lib/chart/render";
import type { Dataset, FontId } from "@/lib/chart/types";

export interface Exports {
  /** A file is being made. */
  busy: boolean;
  /** The largest PNG this browser can draw, as a multiple of the chart's size. */
  most: number;
  /** What the main button saves: twice the size, so that it stays sharp on every screen. */
  usual: number;
  /** A safe file name with this ending. */
  file: (ending: string, scale?: number) => string;
  png: (scale: number) => Promise<void>;
  svg: () => Promise<void>;
  pdf: () => Promise<void>;
  csv: () => void;
  copyImage: () => Promise<boolean>;
  copySvg: () => Promise<boolean>;
  snippet: () => Promise<string>;
  /** The picture as a file, for another app. */
  picture: () => Promise<File[]>;
}

/** Everything that leaves the desk. */
export function useExports(scene: Scene, ds: Dataset, font: FontId, title: string): Exports {
  const [busy, setBusy] = useState(false);
  /** Known at once, before the buttons are drawn again: a double click makes one file. */
  const making = useRef(false);
  const most = maxPngScale(scene);
  const usual = Math.min(2, most);
  const file = (ending: string, scale = 1) => fileName(`${title.slice(0, 74)}${scale > 1 ? `@${scale}x` : ""}`, ending, "chart");

  const snippet = useCallback(() => embedSnippet(scene, font), [scene, font]);

  // A page that is printed to a PDF lends the file its name.
  useEffect(() => {
    let own = "";
    const lend = () => {
      own = document.title;
      document.title = title;
    };
    const back = () => {
      document.title = own;
    };
    window.addEventListener("beforeprint", lend);
    window.addEventListener("afterprint", back);
    return () => {
      window.removeEventListener("beforeprint", lend);
      window.removeEventListener("afterprint", back);
    };
  }, [title]);

  /** Makes one file at a time, and explains itself when that does not work out. */
  const run = async (make: () => Promise<[blob: Blob, name: string]>) => {
    if (making.current) return;
    making.current = true;
    setBusy(true);
    try {
      save(...(await make()));
    } catch (error) {
      toast.error(t("The file could not be made."), { description: error instanceof Error ? error.message : undefined });
    } finally {
      making.current = false;
      setBusy(false);
    }
  };

  return {
    busy,
    most,
    usual,
    file,
    png: (scale) => run(async () => [await pngBlob(scene, scale, font), file("png", scale)]),
    svg: () => run(async () => [new Blob([await svgFile(scene, font)], { type: "image/svg+xml;charset=utf-8" }), file("svg")]),
    pdf: () => run(async () => [await pdfBlob(scene, font, title), file("pdf")]),
    // Excel reads the file as UTF-8 only when it starts with this mark.
    csv: () => save(new Blob(["\uFEFF", datasetToCsv(ds)], { type: "text/csv;charset=utf-8" }), file("csv")),
    copyImage: () => copy(pngBlob(scene, usual, font), t("Image copied")),
    copySvg: async () => copy(await svgFile(scene, font), t("SVG code copied")),
    snippet,
    picture: async () => [new File([await pngBlob(scene, usual, font)], file("png"), { type: "image/png" })],
  };
}
