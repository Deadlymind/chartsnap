import Link from "next/link";
import {
  Accessibility,
  ArrowRight,
  ClipboardPaste,
  Code,
  Download,
  FileSpreadsheet,
  Hash,
  Highlighter,
  ImageDown,
  Layers,
  Lock,
  MousePointerClick,
  Palette,
  Ruler,
  Save,
  ShieldCheck,
  Table2,
  Type,
  WandSparkles,
} from "lucide-react";
import { StaticChart } from "@/components/landing/static-chart";
import { Button } from "@/components/ui/button";
import { faqs } from "@/lib/faq";
import { siteConfig } from "@/lib/site";
import type { ChartSpec } from "@/lib/chart/types";

const features = [
  { icon: ClipboardPaste, title: "Paste from any spreadsheet", text: "Copy cells from Excel, Google Sheets or Numbers and paste. Tabs, commas and semicolons are detected for you." },
  { icon: FileSpreadsheet, title: "Open CSV and Excel files", text: "CSV, TSV, XLSX, XLS and ODS open on your device, with a worksheet picker for workbooks." },
  { icon: Hash, title: "Reads numbers the way you write them", text: "1,234.5 and 1.234,5, currencies, percentages, brackets for negatives and dates in a dozen formats." },
  { icon: Table2, title: "An editable grid", text: "Fix a cell, change a column's type, transpose rows and columns, sort and filter, all without leaving the page." },
  { icon: Layers, title: "Eleven chart types", text: "Column, bar, line, area, combo, pie, donut, scatter, bubble, histogram and heatmap, with stacked and 100% options." },
  { icon: WandSparkles, title: "Good defaults built in", text: "Bars start at zero, lines are labelled at their ends, numbers are rounded sensibly and there is no chart junk to remove." },
  { icon: Palette, title: "Colour-blind-safe palettes", text: "Categorical, sequential and diverging palettes, a light and a dark chart theme, and a colour picker per series." },
  { icon: Highlighter, title: "Annotations", text: "Add a target line, shade a period, ring one value or drop in a text note to say what matters." },
  { icon: Ruler, title: "Sizes that reflow", text: "16:9 slide, square post, wide blog image, A4 half page or any custom size. Text and spacing scale with the canvas." },
  { icon: Type, title: "Titles, notes and number formats", text: "Title, subtitle, source note, axis titles, decimals, separators, prefix, suffix and compact 1.2k labels." },
  { icon: Accessibility, title: "Tooltips and a data table", text: "Hover or use the arrow keys to read any value, and switch to a real table view for screen readers." },
  { icon: Save, title: "Saved in your browser", text: "Keep charts in local storage, reopen them later and duplicate one to make a variation." },
];

const steps = [
  { icon: ClipboardPaste, title: "Add your data", text: "Paste cells, open a file or type into the grid. The header row and number formats are detected." },
  { icon: MousePointerClick, title: "Pick and polish", text: "Choose the chart type and the columns to plot, then set the title, colours, labels and size." },
  { icon: Download, title: "Export", text: "Download SVG or PNG, copy the image, grab an embed snippet or save the cleaned data as CSV." },
];

const small: Partial<ChartSpec> = { width: 560, height: 380, title: "", subtitle: "", source: "", textScale: 1.1, annotations: [] };

const gallery: { sample: string; label: string; patch?: Partial<ChartSpec> }[] = [
  { sample: "bakery", label: "Column, sorted", patch: small },
  { sample: "survey", label: "100% stacked bar", patch: small },
  { sample: "revenue", label: "Line with end labels", patch: small },
  { sample: "revenue", label: "Stacked area", patch: { ...small, type: "area", stack: "stacked" } },
  { sample: "quarters", label: "Combo with a second axis", patch: small },
  { sample: "channels", label: "Donut", patch: small },
  { sample: "campaigns", label: "Bubble", patch: small },
  { sample: "scores", label: "Histogram", patch: small },
  { sample: "tickets", label: "Heatmap", patch: small },
];

const defaults = [
  "Bar and area axes always start at zero, so lengths can be compared honestly.",
  "Lines are named at their ends, so nobody has to match colours against a legend.",
  "Value labels appear only where they fit, and are never clipped by their own bar.",
  "Axis numbers are rounded to tidy steps and shortened to 12k or 3.4M when they get long.",
  "Gridlines are faint, there are no borders, shadows or 3D effects, and text is never drawn in a pale series colour.",
  "The default palette keeps neighbouring series apart for readers with colour-blindness.",
];

const exportsList = [
  { icon: Download, title: "SVG", text: "Clean vector markup with real text, ready to edit in Figma, Illustrator, Inkscape or PowerPoint." },
  { icon: ImageDown, title: "PNG at 1x to 4x", text: "Sharp on retina screens, in slides and in print. Transparent backgrounds are kept." },
  { icon: ClipboardPaste, title: "Copy image", text: "Put the chart on your clipboard and paste it straight into a document or chat." },
  { icon: Code, title: "Embed snippet", text: "Self-contained HTML with hover tooltips. It loads nothing from anywhere else." },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: siteConfig.name,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Any (web browser)",
  description: siteConfig.description,
  url: siteConfig.url,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  featureList: features.map((f) => f.title),
};

const brandButton = "h-11 bg-brand px-5 text-base text-brand-foreground hover:bg-brand/90";

/** Viewfinder corners around the hero chart: the "snap" in ChartSnap. */
function Corners() {
  const corner = "absolute size-6 border-brand";
  return (
    <div aria-hidden="true" className="pointer-events-none absolute -inset-3 hidden sm:block">
      <span className={`${corner} top-0 left-0 rounded-tl-xl border-t-2 border-l-2`} />
      <span className={`${corner} top-0 right-0 rounded-tr-xl border-t-2 border-r-2`} />
      <span className={`${corner} bottom-0 left-0 rounded-bl-xl border-b-2 border-l-2`} />
      <span className={`${corner} right-0 bottom-0 rounded-br-xl border-r-2 border-b-2`} />
    </div>
  );
}

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="bg-graph pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)]" />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-4 pt-16 pb-20 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:pt-24">
          <div className="space-y-7">
            <div className="inline-flex items-center gap-2 rounded-full border bg-background/80 px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs">
              <ShieldCheck className="size-3.5 text-brand" /> Free · No sign-up · Your data stays on your device
            </div>
            <h1 className="text-4xl leading-[1.04] font-bold tracking-tight text-balance sm:text-5xl lg:text-6xl">
              Paste your data. <span className="text-brand">Snap a clean chart.</span>
            </h1>
            <p className="max-w-xl text-lg text-pretty text-muted-foreground">
              ChartSnap turns spreadsheet cells, CSV and Excel files into clear, well-made charts right in your browser, then
              exports them as SVG, PNG or an embeddable snippet.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className={brandButton}>
                <Link href="/editor/">
                  Make a chart <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 px-5 text-base">
                <Link href="/editor/?sample=quarters">Try a sample</Link>
              </Button>
            </div>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <Lock className="size-4" /> No uploads
              </li>
              <li className="flex items-center gap-1.5">
                <Layers className="size-4" /> 11 chart types
              </li>
              <li className="flex items-center gap-1.5">
                <Download className="size-4" /> SVG, PNG, HTML
              </li>
            </ul>
          </div>
          <div className="relative">
            <Corners />
            <StaticChart
              sample="revenue"
              patch={{ width: 960, height: 620, textScale: 1.1 }}
              className="overflow-hidden rounded-xl border bg-card shadow-xl shadow-black/5 dark:shadow-black/40"
            />
          </div>
        </div>
      </section>

      {/* Steps */}
      <section className="border-y bg-muted/30">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">From cells to chart in three steps</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="rounded-2xl border bg-card p-6">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-lg bg-brand-soft text-brand">
                    <s.icon className="size-5" />
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">{`Step ${i + 1}`}</span>
                </div>
                <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Chart types */}
      <section id="chart-types" className="scroll-mt-16">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">A chart type for every question</h2>
            <p className="mt-3 text-muted-foreground">
              These examples are drawn by the same engine as the editor, from the bundled sample data (fictional figures). Open
              any of them and swap in your own numbers.
            </p>
          </div>
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {gallery.map((g) => (
              <li key={g.label}>
                <Link
                  href={`/editor/?sample=${g.sample}`}
                  className="group block overflow-hidden rounded-2xl border bg-card transition-shadow outline-none hover:shadow-lg focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <StaticChart sample={g.sample} patch={g.patch} />
                  <span className="flex items-center justify-between border-t px-4 py-3 text-sm font-medium">
                    {g.label}
                    <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-16 border-y bg-muted/30">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Everything you need, nothing to install</h2>
            <p className="mt-3 text-muted-foreground">A full chart maker that runs in a browser tab and never asks for an account.</p>
          </div>
          <ul className="mt-10 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <li key={f.title} className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                  <f.icon className="size-5" />
                </span>
                <div>
                  <h3 className="font-semibold">{f.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{f.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Defaults */}
      <section>
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:items-center">
          <div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Defaults that follow good charting practice</h2>
            <p className="mt-3 text-muted-foreground">
              Most chart tools make you undo their decoration. ChartSnap starts from a chart a careful designer would ship, and
              lets you change anything you disagree with.
            </p>
            <ul className="mt-6 space-y-3">
              {defaults.map((d) => (
                <li key={d} className="flex gap-3 text-sm leading-relaxed">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" />
                  {d}
                </li>
              ))}
            </ul>
          </div>
          <StaticChart sample="bakery" patch={{ width: 880, height: 600, textScale: 1.1 }} className="overflow-hidden rounded-2xl border bg-card shadow-sm" />
        </div>
      </section>

      {/* Export */}
      <section className="border-y bg-muted/30">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Export that matches the preview, pixel for pixel</h2>
            <p className="mt-3 text-muted-foreground">
              The preview, the SVG, the PNG and the embed all come from one drawing, so what you see is exactly what you get.
            </p>
          </div>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {exportsList.map((e) => (
              <li key={e.title} className="rounded-2xl border bg-card p-5">
                <e.icon className="size-5 text-brand" />
                <h3 className="mt-3 font-semibold">{e.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{e.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* FAQ teaser */}
      <section>
        <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Questions, answered</h2>
          <dl className="mt-8 divide-y rounded-2xl border">
            {faqs.slice(0, 4).map((f) => (
              <div key={f.q} className="px-5 py-5">
                <dt className="font-semibold">{f.q}</dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.a}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 text-sm">
            <Link href="/faq/" className="font-medium text-brand underline-offset-4 hover:underline">
              {`Read all ${faqs.length} questions`}
            </Link>
          </p>
        </div>
      </section>

      {/* CTA */}
      <section className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Your next chart is a paste away</h2>
            <p className="mt-2 text-muted-foreground">No account, no watermark, no upload. Just open the editor and start.</p>
          </div>
          <Button asChild size="lg" className={brandButton}>
            <Link href="/editor/">
              Make a chart <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}
