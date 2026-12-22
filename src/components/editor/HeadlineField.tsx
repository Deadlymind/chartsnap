"use client";
import { useEffect, useRef, type CSSProperties } from "react";
import { FONTS } from "@/lib/chart/render";
import type { ChartSpec } from "@/lib/chart/types";

interface Props {
  spec: ChartSpec;
  /** Where the headline stands on the paper, and its size in hundredths of the paper's width. */
  style: CSSProperties;
  size: number;
  onKeep: (text: string) => void;
  onCancel: () => void;
}

/** The headline as a field, in the place and the letters it has on the chart. */
export function HeadlineField({ spec, style, size, onKeep, onCancel }: Props) {
  const field = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);
  const finish = (keep: boolean) => {
    if (done.current) return;
    done.current = true;
    const text = (field.current?.value ?? "").replace(/\s+/g, " ").trim();
    if (keep && text !== spec.title.trim()) onKeep(text);
    else onCancel();
  };
  return (
    <textarea
      ref={field}
      className="headline-field"
      aria-label="Headline"
      data-user-content=""
      dir="auto"
      defaultValue={spec.title}
      style={{ ...style, fontFamily: spec.font === "franklin" ? "var(--franklin)" : FONTS[spec.font].stack, fontWeight: spec.titleWeight, fontSize: `${size}cqw`, lineHeight: spec.titleWeight >= 800 ? 1.1 : 1.22 }}
      onBlur={() => finish(true)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          finish(true);
        } else if (event.key === "Escape") {
          event.stopPropagation();
          finish(false);
        }
      }}
    />
  );
}
