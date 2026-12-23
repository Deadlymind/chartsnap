"use client";
import { Download } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { draw, readDoc } from "@/lib/chart/draw";
import { pngBlob } from "@/lib/chart/export";
import { PRESETS } from "@/lib/chart/house";
import { FONTS } from "@/lib/chart/render";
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
/** The styles that are not there for the sake of older charts. */
const STYLES = PRESETS.filter((style) => style.id !== "snap");

export function Sizes() {
  const { doc } = useDesk();
  const lang = useLocale();
  const [style, setStyle] = useState(STYLES[0]);
  const measure = useMeasure(style.look.font);
  const [busy, setBusy] = useState<string | null>(null);
  const styled = useMemo(() => ({ ...doc, spec: { ...doc.spec, ...style.look } }), [doc, style]);
  const reading = useMemo(() => readDoc(styled, lang), [styled, lang]);
  const scenes = useMemo(
    () =>
      SIZES.map((size) => {
        const patch: Partial<ChartSpec> = { width: size.width, height: size.height, sizePreset: size.id };
        return { size, scene: draw(reading, measure, patch) };
      }),
    [reading, measure],
  );

  const download = async (index: number) => {
    const { size, scene } = scenes[index];
    setBusy(size.id);
    try {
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
        <p>This is the umbrella chart from the top, with whatever you did to it. Put it in another house style, and every sheet follows.</p>
      </header>
      <fieldset className="looks">
        <legend>House style</legend>
        <div>
          {STYLES.map((one) => (
            <label key={one.id} style={{ fontFamily: one.look.font === "franklin" ? undefined : FONTS[one.look.font].stack }}>
              <input type="radio" name="look" checked={one === style} onChange={() => setStyle(one)} />
              <span>{one.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <ul className="formats">
        {scenes.map(({ size, scene }, i) => (
          <li key={size.id} style={{ "--share": size.width / TOTAL } as React.CSSProperties}>
            <div className="leaf" style={{ aspectRatio: `${size.width} / ${size.height}` }}>
              <ChartView scene={scene} font={style.look.font} readable={false} motion={260} moves={[doc, style]} />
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

      <div className="last">
        <p>From the editor it also leaves as SVG with real text and its font inside, as a PDF, as a piece of HTML that shows values on hover, and as a cleaned table in CSV.</p>
        <Link href="/editor/" className="btn" data-tone="main" data-size="large" onClick={() => handOver(styled)}>
          Open this in the editor
        </Link>
      </div>
    </section>
  );
}
