"use client";
import { useState } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { printCount } from "@/lib/chart/presentation";
import { MAX_SIDE } from "@/lib/chart/types";

/** One side of the paper, written on its dimension line. It is taken over with Enter or on leaving the field. */
export function SideField({ label, value, min, onChange }: { label: string; value: number; min: number; onChange: (value: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const keep = () => {
    // Nobody writes a thousandth of a pixel, so the mark in 1,200 or 1.200 stands between thousands.
    const next = Math.round(Number((typed ?? "").replace(/(\d)[.,'\u2019\s](?=\d{3}(?:\D|$))/g, "$1").replace(",", ".")));
    if (typed?.trim() && Number.isFinite(next)) {
      onChange(Math.min(MAX_SIDE, Math.max(min, next)));
      if (next < min || next > MAX_SIDE) toast(t("This side can be {min} to {max} pixels long.", { min: printCount(min), max: printCount(MAX_SIDE) }), { id: "side" });
    }
    setTyped(null);
  };
  return (
    <input
      role="spinbutton"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={MAX_SIDE}
      title={label}
      inputMode="numeric"
      autoComplete="off"
      dir="ltr"
      value={typed ?? String(value)}
      onChange={(event) => setTyped(event.currentTarget.value)}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={keep}
      onKeyDown={(event) => {
        if (event.key === "Enter") keep();
        else if (event.key === "Escape") setTyped(null);
        else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          event.preventDefault();
          setTyped(null);
          onChange(Math.min(MAX_SIDE, Math.max(min, value + (event.key === "ArrowUp" ? 1 : -1) * (event.shiftKey ? 100 : 10))));
        }
      }}
    />
  );
}
