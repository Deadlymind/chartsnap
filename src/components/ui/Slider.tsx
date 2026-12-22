"use client";
import { useId, useState, type CSSProperties } from "react";

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** Printed after the number: "%", "px". */
  unit?: string;
  onChange: (value: number) => void;
  disabled?: boolean;
  hint?: string;
}

/** A slider with a number field beside it. The field takes any number and keeps it inside the limits when it is left. */
export function Slider({ label, value, min, max, step = 1, unit, onChange, disabled, hint }: Props) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const fit = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  const tidy = (v: number) => Number(v.toFixed(4));
  return (
    <div className="slider" data-off={disabled || undefined}>
      <label htmlFor={id}>{label}</label>
      <span className="slider-field">
        <input
          className="input"
          role="spinbutton"
          inputMode="decimal"
          autoComplete="off"
          aria-label={label}
          aria-valuenow={tidy(value)}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuetext={unit ? `${tidy(value)} ${unit}` : undefined}
          value={typed ?? String(tidy(value))}
          disabled={disabled}
          onChange={(event) => {
            const text = event.currentTarget.value;
            setTyped(text);
            const next = Number(text.replace(",", "."));
            if (text.trim() && Number.isFinite(next) && next >= min && next <= max) onChange(tidy(fit(next)));
          }}
          onBlur={() => {
            const next = Number((typed ?? "").replace(",", "."));
            if (typed?.trim() && Number.isFinite(next)) onChange(tidy(fit(next)));
            setTyped(null);
          }}
          onKeyDown={(event) => {
            const way = event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0;
            if (way === 0) return;
            event.preventDefault();
            setTyped(null);
            onChange(tidy(fit(value + way * step * (event.shiftKey ? 10 : 1))));
          }}
        />
        {unit ? <span aria-hidden="true">{unit}</span> : null}
      </span>
      <input
        id={id}
        className="range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-describedby={hint ? `${id}-hint` : undefined}
        style={{ "--at": `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
        onChange={(event) => onChange(tidy(Number(event.currentTarget.value)))}
      />
      {hint ? (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
