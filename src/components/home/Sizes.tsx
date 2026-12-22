"use client";
import { Download } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { draw, readDoc } from "@/lib/chart/draw";
import { pngBlob } from "@/lib/chart/export";
import { handOver } from "@/lib/chart/storage";
import { SIZE_PRESETS, type ChartSpec } from "@/lib/chart/types";
import { useLocale } from "@/use-locale";
import { ChartView } from "../chart/ChartView";
import { useMeasure } from "../chart/measure";
import { useDesk } from "./Desk";
import "./sizes.css";

const SIZES = SIZE_PRESETS.filter((size) => size.id !== "custom");
/** Together they fill the row, so the widths on the page are to scale. */
const TOTAL = SIZES.reduce((sum, size) => sum + size.width, 0);

export function Sizes() {
  const { doc } = useDesk();
  const lang = useLocale();
  const measure = useMeasure();
  const [busy, setBusy] = useState<string | null>(null);
  const reading = useMemo(() => readDoc(doc, lang), [doc, lang]);
  const scenes = useMemo(
    () =>
      SIZES.map((size) => {
        const patch: Partial<ChartSpec> = { width: size.width, height: size.height, sizePreset: size.id };
        return { size, scene: draw(reading, measure, { ...patch, theme: "page" }), patch };
      }),
    [reading, measure],
  );

  const download = async (index: number) => {
    const { size, patch } = scenes[index];
    setBusy(size.id);
    try {
      const scene = draw(reading, measure, patch);
      save(await pngBlob(scene, 1, reading.spec.font), fileName(`${reading.spec.title} ${size.width}x${size.height}`, "png", "chart"));
    } catch (error) {
      toast.error(t("The picture could not be made."), { description: error instanceof Error ? error.message : undefined });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="sizes" id="features" aria-labelledby="sizes">
      <header>
        <h2 id="sizes">Your chart, set for every page</h2>
        <p>This is the umbrella chart from the top, with whatever you did to it. The words keep their size while the room around them changes.</p>
      </header>
      <ul className="formats">
        {scenes.map(({ size, scene }, i) => (
          <li key={size.id} style={{ "--share": size.width / TOTAL } as React.CSSProperties}>
            <div className="proof" style={{ aspectRatio: `${size.width} / ${size.height}` }}>
              <ChartView scene={scene} font="franklin" readable={false} />
            </div>
            <p>
              <strong>{size.label}</strong>
              <span>{size.hint}</span>
            </p>
            <button type="button" className="btn" data-size="small" disabled={busy === size.id} onClick={() => void download(i)}>
              <Download size={16} strokeWidth={2} aria-hidden="true" />
              Download PNG
            </button>
          </li>
        ))}
      </ul>

      <div className="trade">
        <div>
          <h3>What goes in</h3>
          <ul>
            <li>Cells copied from Excel, Google Sheets or Numbers</li>
            <li>CSV, TSV, XLSX, XLS and ODS files up to 25 MB</li>
            <li>Numbers written as 1,234.5 or 1.234,5, with currencies, percent signs or 1.2k</li>
          </ul>
        </div>
        <div>
          <h3>What the desk does with it</h3>
          <ul>
            <li>Finds trends, turning points, outliers and crossings, and writes them as headlines</li>
            <li>Ranks fourteen kinds of chart for your table and says why</li>
            <li>Keeps your house style: font, colours and margins</li>
          </ul>
        </div>
        <div>
          <h3>What comes out</h3>
          <ul>
            <li>SVG with real text and the font inside the file</li>
            <li>PNG at up to four times the size</li>
            <li>A piece of HTML that shows values on hover, and the cleaned table as CSV</li>
          </ul>
        </div>
        <p className="last">
          <Link href="/editor/" className="btn" data-tone="main" data-size="large" onClick={() => handOver(doc)}>
            Open this in the editor
          </Link>
        </p>
      </div>
    </section>
  );
}
