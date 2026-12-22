"use client";
import { useId, useState, type ReactNode } from "react";

export interface Option<T extends string> {
  value: T;
  label: string;
  /** A name out of the visitor's table, which is never translated. */
  own?: boolean;
}

/** A group of settings under a heading. */
export function Group({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section className="group" aria-labelledby={id}>
      <header>
        <h3 id={id}>{title}</h3>
        {action}
      </header>
      {children}
    </section>
  );
}

interface FieldProps {
  label: string;
  hint?: string;
  /** Takes the whole width of a row with two fields. */
  wide?: boolean;
}

export function Select<T extends string>({ label, hint, wide, value, options, onChange, disabled }: FieldProps & { value: T; options: Option<T>[]; onChange: (value: T) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="field" data-wide={wide || undefined}>
      <label htmlFor={id}>{label}</label>
      <select id={id} className="select" value={value} disabled={disabled} aria-describedby={hint ? `${id}-hint` : undefined} onChange={(event) => onChange(event.currentTarget.value as T)}>
        {options.map((option) => (
          <option key={option.value} value={option.value} translate={option.own ? "no" : undefined}>
            {option.label}
          </option>
        ))}
      </select>
      {hint ? (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface TextProps extends FieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** More than one line. */
  rows?: number;
  numeric?: boolean;
  invalid?: boolean;
  disabled?: boolean;
  onBlur?: () => void;
}

/** A text field. What stands in it belongs to the visitor, so it is never translated. */
export function Text({ label, hint, wide, value, onChange, placeholder, rows, numeric, invalid, disabled, onBlur }: TextProps) {
  const id = useId();
  const shared = { id, value, placeholder, disabled, onBlur, dir: "auto" as const, "aria-invalid": invalid || undefined, "aria-describedby": hint ? `${id}-hint` : undefined };
  return (
    <div className="field" data-wide={wide || undefined}>
      <label htmlFor={id}>{label}</label>
      {rows ? (
        <textarea {...shared} className="area" rows={rows} onChange={(event) => onChange(event.currentTarget.value)} />
      ) : (
        <input {...shared} className="input" autoComplete="off" inputMode={numeric ? "decimal" : undefined} onChange={(event) => onChange(event.currentTarget.value)} />
      )}
      {hint ? (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** A number that may be left empty. It is taken over when it makes sense and stays as typed until then. */
export function NumberField({ label, hint, wide, value, onChange, placeholder, min = -Infinity, max = Infinity, disabled }: FieldProps & { value: number | null; onChange: (value: number | null) => void; placeholder?: string; min?: number; max?: number; disabled?: boolean }) {
  const [typed, setTyped] = useState<string | null>(null);
  const read = (text: string) => (text.trim() === "" ? null : Number(text.replace(/\s/g, "").replace(",", ".")));
  const wrong = typed !== null && Number.isNaN(read(typed));
  return (
    <Text
      label={label}
      hint={hint}
      wide={wide}
      numeric
      disabled={disabled}
      placeholder={placeholder}
      invalid={wrong}
      value={typed ?? (value === null ? "" : String(value))}
      onChange={(text) => {
        setTyped(text);
        const next = read(text);
        if (next === null) onChange(null);
        else if (Number.isFinite(next) && next >= min && next <= max) onChange(next);
      }}
      onBlur={() => {
        const next = typed === null ? null : read(typed);
        if (next !== null && Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next)));
        setTyped(null);
      }}
    />
  );
}

export function Choice<T extends string>({ label, hint, value, options, onChange, disabled, hideLabel }: FieldProps & { value: T; options: Option<T>[]; onChange: (value: T) => void; disabled?: boolean; hideLabel?: boolean }) {
  const id = useId();
  return (
    <fieldset className="field" data-wide="" disabled={disabled} aria-describedby={hint ? `${id}-hint` : undefined}>
      <legend className={hideLabel ? "sr" : undefined}>{label}</legend>
      <div className="choice">
        {options.map((option) => (
          <label key={option.value}>
            <input type="radio" name={id} value={option.value} checked={option.value === value} onChange={() => onChange(option.value)} />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      ) : null}
    </fieldset>
  );
}

export function Check({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="tick">
      <input id={id} type="checkbox" className="check" checked={checked} disabled={disabled} aria-describedby={hint ? `${id}-hint` : undefined} onChange={(event) => onChange(event.currentTarget.checked)} />
      <label htmlFor={id}>{label}</label>
      {hint ? (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const isHex = (text: string) => /^#?[0-9a-f]{6}$/i.test(text.trim());

/** A colour well with its code beside it. */
export function Colour({ label, value, onChange, code = true }: { label: string; value: string; onChange: (value: string) => void; code?: boolean }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <span className="colour">
      <input type="color" aria-label={label} title={label} value={value} onChange={(event) => onChange(event.currentTarget.value)} />
      {code ? (
        <input
          className="input"
          translate="no"
          dir="ltr"
          spellCheck={false}
          aria-label={label}
          aria-invalid={typed !== null && !isHex(typed) ? true : undefined}
          value={typed ?? value}
          onChange={(event) => {
            const text = event.currentTarget.value;
            setTyped(text);
            if (isHex(text)) onChange(`#${text.trim().replace("#", "").toLowerCase()}`);
          }}
          onBlur={() => setTyped(null)}
        />
      ) : null}
    </span>
  );
}
