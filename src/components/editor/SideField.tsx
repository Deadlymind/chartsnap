"use client";
import { useState } from "react";
import { MAX_SIDE } from "@/lib/chart/types";

/** One side of the paper, written on its dimension line. It is taken over with Enter or on leaving the field. */
export function SideField({ label, value, min, onChange }: { label: string; value: number; min: number; onChange: (value: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const keep = () => {
    const next = Math.round(Number(typed));
    if (typed?.trim() && Number.isFinite(next)) onChange(Math.min(MAX_SIDE, Math.max(min, next)));
    setTyped(null);
  };
  return (
    <input
      aria-label={label}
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
