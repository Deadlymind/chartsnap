"use client";
import { Download, Ellipsis, Plus, RefreshCw, Trash2, Upload, X } from "lucide-react";
import { useDeferredValue, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { PRESETS, lookOf, ownStyles, readStylesFile, sameLook, storeStyles, stylesFile, type HouseStyle } from "@/lib/chart/house";
import { PALETTES, getPalette, seriesColors } from "@/lib/chart/palettes";
import { FONTS, buildScene } from "@/lib/chart/render";
import { serialize } from "@/lib/chart/svg";
import { sampleRows } from "@/lib/chart/thumb";
import { uid, type ChartSpec, type FontId, type Separators } from "@/lib/chart/types";
import { useMeasure } from "../../chart/measure";
import { Check, Choice, Colour, Group, Select, Text, type Option } from "../../ui/fields";
import { Menu } from "../../ui/Menu";
import { Slider } from "../../ui/Slider";
import { useWork } from "../work";

const NONE: HouseStyle[] = [];
const MOST_COLOURS = 12;
const fonts = Object.entries(FONTS).map(([value, font]): Option<FontId> => ({ value: value as FontId, label: font.label }));
const SEPARATORS: Option<Separators>[] = ["1,234.5", "1.234,5", "1 234,5", "1 234.5", "1\u2019234.5", "12,34,567.8", "1234.5"].map((value) => ({ value: value as Separators, label: value }));

/** The visitor's own chart, once in every style, to be put on with one click. */
function HouseStyles() {
  const { ds, spec, told, set } = useWork();
  const own = useSyncExternalStore(ownStyles.watch, ownStyles.get, () => NONE);
  const measure = useMeasure(spec.font);
  const [name, setName] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const late = useDeferredValue(told);
  const styles = [...PRESETS, ...own];
  const now = lookOf(spec);
  const current = styles.find((style) => sameLook(style.look, now));

  const pictures = useMemo(() => {
    const few = sampleRows(ds);
    return new Map([...PRESETS, ...own].map(({ id, look }) => [id, { __html: serialize(buildScene(few, { ...late, ...look }, measure).svg, { interactive: false }) }]));
  }, [ds, late, own, measure]);

  const store = (next: HouseStyle[], done: string) => {
    if (storeStyles(next)) toast.success(done, { id: "styles", action: { label: "Undo", onClick: () => storeStyles(own) } });
    else toast.error("Could not save. Your browser's storage for this site is full or switched off.");
  };
  const keep = () => {
    const label = name.trim() || t("My style {n}", { n: own.length + 1 });
    store([...own, { id: uid(), name: label, look: now }], t("Style saved in this browser"));
    setName("");
  };
  const send = (list: HouseStyle[], title: string) => save(new Blob([stylesFile(list)], { type: "application/json" }), fileName(title, "json", "house-style"));
  const read = async (picked: File | undefined) => {
    if (!picked) return;
    const found = readStylesFile(await picked.text());
    if (found) store([...own, ...found], t("Added {names}", { names: found.map((style) => style.name).join(", ") }));
    else toast.error("There is no house style in that file.", { description: "Pick a .json file that ChartSnap has exported." });
  };

  return (
    <Group
      title="House style"
      action={
        own.length > 0 ? (
          <button type="button" className="link" onClick={() => send(own, t("House styles"))}>
            Export all
          </button>
        ) : undefined
      }
    >
      <ul className="styles" data-wide="">
        {styles.map((style) => {
          const mine = own.includes(style);
          return (
            <li key={style.id} data-on={style === current || undefined}>
              <button type="button" aria-pressed={style === current} onClick={() => set({ ...style.look })}>
                <span className="mini" dangerouslySetInnerHTML={pictures.get(style.id)} aria-hidden="true" />
                <span translate={mine ? "no" : undefined}>{style.name}</span>
              </button>
              {mine ? (
                <Menu className="icon" aria-label={t("Options for {name}", { name: style.name })} face={<Ellipsis size={16} strokeWidth={2} aria-hidden="true" />}>
                  <button type="button" onClick={() => store(own.map((one) => (one === style ? { ...one, look: now } : one)), t("Style updated"))}>
                    <RefreshCw size={18} strokeWidth={2} aria-hidden="true" />
                    <span>Replace with the look of this chart</span>
                  </button>
                  <button type="button" onClick={() => send([style], style.name)}>
                    <Download size={18} strokeWidth={2} aria-hidden="true" />
                    <span>Export</span>
                  </button>
                  <button type="button" onClick={() => store(own.filter((one) => one !== style), t('Deleted "{name}"', { name: style.name }))}>
                    <Trash2 size={18} strokeWidth={2} aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </Menu>
              ) : null}
            </li>
          );
        })}
      </ul>
      <form
        className="save-style"
        data-wide=""
        onSubmit={(event) => {
          event.preventDefault();
          keep();
        }}
      >
        <Text label="Save this look as" value={name} placeholder="Name of the style" onChange={setName} />
        <button type="submit" className="btn small">
          Save
        </button>
      </form>
      <div data-wide="">
        <button type="button" className="btn small" onClick={() => file.current?.click()}>
          <Upload size={16} strokeWidth={2} aria-hidden="true" />
          Import a style
        </button>
        <input
          ref={file}
          type="file"
          hidden
          accept=".json,application/json"
          aria-label="Import a style"
          onChange={(event) => {
            void read(event.currentTarget.files?.[0]);
            event.currentTarget.value = "";
          }}
        />
      </div>
    </Group>
  );
}

/** Colours in a strip, the way they stand side by side on a chart. */
const Strip = ({ colours }: { colours: string[] }) => (
  <span className="strip" aria-hidden="true">
    {colours.map((colour, i) => (
      <i key={i} style={{ background: colour }} />
    ))}
  </span>
);

function Colours() {
  const { spec, set } = useWork();
  const own = spec.palette === "own";
  const list = spec.ownColors;
  const start = () => (list.length > 0 ? list : getPalette(spec.palette).kind === "categorical" ? getPalette(spec.palette).colors : seriesColors(spec, 6));
  const choices = [...PALETTES.map(({ id, name, colors, dark, note }) => ({ id, name, colours: spec.theme === "dark" && dark ? dark : colors, note })), { id: "own", name: "Your own colours", colours: start(), note: "The first colour marks what the headline is about." }];
  const change = (next: string[], label?: string) => set({ ownColors: next }, label);
  return (
    <Group
      title="Colours"
      action={
        Object.keys(spec.colors).length > 0 ? (
          <button type="button" className="link" onClick={() => set({ colors: {} })}>
            Reset series colours
          </button>
        ) : undefined
      }
    >
      <Choice
        label="Background"
        value={spec.transparent ? "clear" : spec.theme === "dark" ? "dark" : "light"}
        options={[
          { value: "light", label: "Light" },
          { value: "dark", label: "Dark" },
          { value: "clear", label: "None" },
        ]}
        onChange={(value) => set(value === "clear" ? { transparent: true } : { transparent: false, theme: value })}
      />
      {spec.transparent ? <Check label="Light words, for a dark page" checked={spec.theme === "dark"} onChange={(on) => set({ theme: on ? "dark" : "light" })} /> : null}
      <fieldset className="field palettes" data-wide="">
        <legend>Palette</legend>
        {choices.map(({ id, name, colours, note }) => (
          <label key={id} title={note}>
            <input type="radio" name="palette" value={id} checked={spec.palette === id} onChange={() => set({ palette: id, colors: {}, ...(id === "own" ? { ownColors: start() } : {}) })} />
            <Strip colours={colours.slice(0, 8)} />
            <span>{name}</span>
          </label>
        ))}
      </fieldset>
      {own ? (
        <ul className="own-colours" data-wide="">
          {list.map((colour, i) => (
            <li key={i}>
              <Colour label={t("Colour {n}", { n: i + 1 })} value={colour} onChange={(value) => change(list.map((one, k) => (k === i ? value : one)), `own-${i}`)} />
              <button type="button" className="icon" aria-label={t("Remove colour {n}", { n: i + 1 })} disabled={list.length <= 1} onClick={() => change(list.filter((_, k) => k !== i))}>
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="btn small" disabled={list.length >= MOST_COLOURS} onClick={() => change([...list, "#667c92"])}>
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              Add a colour
            </button>
          </li>
        </ul>
      ) : null}
    </Group>
  );
}

const percent = (share: number) => Math.round(share * 100);

/** Everything about the chart that has nothing to do with its numbers. */
export function LookPanel() {
  const { ds, spec, set } = useWork();
  const { number, type } = spec;
  const format = (patch: Partial<ChartSpec["number"]>, label?: string) => set({ number: { ...number, ...patch } }, label);
  const first = ds.columns[spec.series[0] ?? -1];
  const bars = ["column", "bar", "combo", "histogram", "waterfall", "multiples"].includes(type);
  return (
    <>
      <HouseStyles />
      <Colours />
      <Group title={t("Type")}>
        <Select wide label="Font" value={spec.font} options={fonts.map((font) => ({ ...font, own: true }))} onChange={(font) => set({ font })} />
        <Slider label="Text size" min={70} max={150} unit="%" value={percent(spec.textScale)} onChange={(value) => set({ textScale: value / 100 }, "text-size")} />
        <Slider label="Headline size" min={60} max={220} unit="%" value={percent(spec.titleScale)} onChange={(value) => set({ titleScale: value / 100 }, "title-size")} />
        <Choice
          label="Headline weight"
          value={spec.titleWeight >= 800 ? "900" : spec.titleWeight >= 600 ? "700" : "400"}
          options={[
            { value: "400", label: "Regular" },
            { value: "700", label: "Bold" },
            { value: "900", label: "Black" },
          ]}
          onChange={(weight) => set({ titleWeight: Number(weight) })}
        />
        <Check label="A heavy rule above the headline" checked={spec.rule} onChange={(rule) => set({ rule })} />
      </Group>
      <Group title="Numbers">
        <Select
          label="Decimals"
          value={String(number.decimals)}
          options={["auto", "0", "1", "2", "3", "4"].map((value) => ({ value, label: value === "auto" ? "Automatic" : value }))}
          onChange={(value) => format({ decimals: value === "auto" ? "auto" : Number(value) })}
        />
        <Select label="Separators" value={number.separators} options={SEPARATORS} onChange={(separators) => format({ separators })} />
        <Text label="Prefix" value={number.prefix} placeholder={first?.prefix ? t("From data: {unit}", { unit: first.prefix.trim() }) : "$"} onChange={(prefix) => format({ prefix }, "prefix")} />
        <Text label="Suffix" value={number.suffix} placeholder={first?.suffix ? t("From data: {unit}", { unit: first.suffix.trim() }) : "%"} onChange={(suffix) => format({ suffix }, "suffix")} />
        <Choice
          label="Shorten large numbers"
          value={number.compact}
          options={[
            { value: "auto", label: "Automatic" },
            { value: "on", label: "Always" },
            { value: "off", label: "Never" },
          ]}
          onChange={(compact) => format({ compact })}
        />
      </Group>
      <Group title="Labels and lines">
        <Choice
          label="Data labels"
          value={spec.labels}
          options={[
            { value: "auto", label: "Automatic" },
            { value: "on", label: "Show" },
            { value: "off", label: "Hide" },
          ]}
          onChange={(labels) => set({ labels })}
        />
        {type === "column" || type === "bar" ? (
          <Choice
            label="Place of the labels"
            value={spec.labelAt}
            options={[
              { value: "end", label: "At the end" },
              { value: "foot", label: "At the foot" },
            ]}
            onChange={(labelAt) => set({ labelAt })}
          />
        ) : null}
        <Select
          label="Legend"
          value={spec.legend}
          options={[
            { value: "auto", label: "Automatic" },
            { value: "top", label: "Top" },
            { value: "bottom", label: "Bottom" },
            { value: "right", label: "Right" },
            { value: "none", label: "None" },
          ]}
          onChange={(legend) => set({ legend })}
        />
        <Select
          label="Gridlines"
          value={spec.grid}
          options={[
            { value: "auto", label: "Automatic" },
            { value: "horizontal", label: "Horizontal" },
            { value: "vertical", label: "Vertical" },
            { value: "both", label: "Both" },
            { value: "none", label: "None" },
          ]}
          onChange={(grid) => set({ grid })}
        />
        <Choice
          label="Numbers of the axis"
          value={spec.axisLabels}
          options={[
            { value: "on", label: "On the lines" },
            { value: "beside", label: "Beside the chart" },
          ]}
          onChange={(axisLabels) => set({ axisLabels })}
        />
        <Slider label="Margins" min={0} max={300} unit="%" value={percent(spec.margin)} onChange={(value) => set({ margin: value / 100 }, "margin")} />
        {bars ? (
          <>
            <Slider label="Width of the bars" hint="0 draws slim bars that never grow wide." min={0} max={100} unit="%" value={percent(spec.barShare)} onChange={(value) => set({ barShare: value / 100 }, "bars")} />
            <Check label="Round ends" checked={spec.round} onChange={(round) => set({ round })} />
          </>
        ) : null}
        <Check label="Neutral greys instead of blue-greys" checked={spec.ink === "neutral"} onChange={(on) => set({ ink: on ? "neutral" : "news" })} />
      </Group>
    </>
  );
}
