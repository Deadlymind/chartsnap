"use client";
import { useLayoutEffect, useMemo, useRef } from "react";
import { rtl, t } from "@/i18n";
import { SPILLS } from "@/lib/chart/lessons";
import { tiltedPie } from "@/lib/chart/tilt";
import { useLocale } from "@/use-locale";

const W = 300;
const H = 330;
/** Turned so that the first slice lies in front and the second one behind it. */
const FROM = 36;
const TONES = ["--s1", "--s2", "--s4", "--s3"];

export const useTilted = (tilt: number) => useMemo(() => tiltedPie(SPILLS.map((s) => s.share), { cx: W / 2, cy: 178, radius: 122, depth: 58, tilt, from: FROM }), [tilt]);

export function TiltedPie({ tilt, names }: { tilt: number; names: string[] }) {
  useLocale();
  const slices = useTilted(tilt);
  const title = t("Tea is the clear winner");
  const head = useRef<SVGTextElement>(null);
  // A longer sentence is set smaller, so that it ends where the line above it ends.
  useLayoutEffect(() => {
    const fit = () => {
      const text = head.current;
      if (!text) return;
      text.style.fontSize = "";
      const wide = text.getComputedTextLength();
      if (wide > W - 32) text.style.fontSize = `${Math.floor((200 * (W - 32)) / wide) / 10}px`;
    };
    fit();
    void document.fonts.ready.then(fit);
  }, [title]);
  return (
    <svg className="tilted" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
      <rect x="16" y="16" width={W - 32} height="4" fill="var(--ink)" />
      <text ref={head} x={rtl() ? W - 16 : 16} y="44" fontSize="20" fontWeight="900" fill="var(--ink)">
        {title}
      </text>
      {slices.map((slice, i) => (
        <path key={i} d={slice.wall} fill={`color-mix(in oklab, var(${TONES[i]}), #000 32%)`} stroke="var(--paper)" strokeWidth="1" />
      ))}
      {slices.map((slice, i) => (
        <path key={i} d={slice.top} fill={`var(${TONES[i]})`} stroke="var(--paper)" strokeWidth="1.5" />
      ))}
      {slices.map((slice, i) => (
        <text key={i} x={slice.x} y={slice.y + 5} textAnchor="middle" fontSize="13" fontWeight="700" fill={`var(${TONES[i].replace("--s", "--on-s")})`}>
          {t(names[i])}
        </text>
      ))}
    </svg>
  );
}
