# ChartSnap

**Live site: [chartsnap.deadlymind.com](https://chartsnap.deadlymind.com)**

A free online chart maker that turns pasted or uploaded data into clean, exportable charts, entirely in the browser. There is no backend, database, authentication, analytics or paid API: data is parsed, drawn and exported on the user's device.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and the new one. The button in the header changes between them, and a cookie remembers the choice. This branch holds the classic design; the new one is in the branch [`new-design`](https://github.com/Deadlymind/chartsnap/tree/new-design). `.github/workflows/publish.yml` builds both and publishes them together, and `src/design/` explains how the change works.

## Features

- **Data in**: paste cells from Excel, Google Sheets or Numbers (tabs, commas, semicolons and pipes are detected), open CSV, TSV, TXT, `.xlsx`, `.xlsm`, `.xls` or `.ods` files up to 25 MB, pick a worksheet, or type into the editable grid.
- **Detection you can correct**: header row, delimiter, number format (`1,234.5` and `1.234,5`), percentages, currencies, `k`/`M`/`B` suffixes, negative numbers in parentheses and dates in many layouts. Each column's type can be set by hand, and cells that do not parse are highlighted.
- **Shape the table**: transpose rows and columns, sort rows, filter rows by condition, add and remove rows and columns.
- **Chart types**: column and bar (grouped, stacked, 100% stacked), line, area (stacked too), combo bar and line with an optional second axis, pie and donut, scatter and bubble, histogram, and a heatmap table.
- **Sensible defaults**: bar axes start at zero, direct labels where there is room, readable number formats, a colour-blind-safe default palette, optional sorted bars, thin gridlines and no chart junk.
- **Styling**: title, subtitle, source note, axis titles, number format (decimals, separators, prefix, suffix, compact `1.2k`), gridlines, legend position, data labels, per-series colours, categorical, sequential and diverging palettes, seven font stacks, text size, light and dark chart themes, transparent background.
- **Annotations**: reference lines, highlighted ranges, highlighted points and free text notes.
- **Canvas sizes**: 16:9 slide, square post, wide blog image, A4 half page, or any custom size. The chart reflows to fit.
- **Accessible preview**: hover and keyboard tooltips (arrow keys move through the data), plus a data table view of exactly what is plotted.
- **Export**: SVG (clean markup, text stays text), PNG at 1x to 4x, copy image to the clipboard, a self-contained HTML embed snippet with tooltips, and the cleaned data as CSV.
- **Saved charts**: stored in `localStorage`; reopen, duplicate and delete them. The chart being edited is restored when the page is reopened.
- **Sample data**: nine sample datasets with fictional figures, one for most chart types.
- **Pages and SEO**: landing page, FAQ (with FAQPage JSON-LD), privacy policy, light and dark mode, Open Graph image, `sitemap.xml`, `robots.txt` and a web manifest.

## Tech stack

Next.js 16 (App Router, static export) · TypeScript · Tailwind CSS v4 · shadcn/ui (Radix) · SheetJS · Lucide icons · next-themes · Sonner

Charts are drawn by the project's own SVG code in `src/lib/chart`; there is no charting library.

## Getting started

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Try http://localhost:3000/editor/?sample=revenue to load a sample chart.

### Scripts

| Script                     | What it does                                                             |
| -------------------------- | ------------------------------------------------------------------------ |
| `npm run dev`              | Starts the development server                                            |
| `npm run build`            | Builds the static site into `out/`, then runs `scripts/fix-export.mjs`   |
| `npm start`                | Serves `out/` locally (runs `npx serve`)                                 |
| `npm run lint`             | Runs ESLint                                                              |
| `npm run typecheck`        | Generates route types and runs `tsc --noEmit`                            |
| `npm run check`            | Runs lint, type check and build together                                 |
| `node scripts/make-og.mjs` | Regenerates `public/og.png`                                              |

`scripts/fix-export.mjs` runs after every build. On Windows, Next.js writes the route prefetch files of a static export with backslashes in their names; the script moves them into the folders the browser asks for. It does nothing on other systems.

## Configuration

| Variable               | Purpose                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL` | Your production URL, for example `https://chartsnap.example.com`. Used for canonical URLs, Open Graph, the sitemap and robots.txt. Defaults to `http://localhost:3000`. **Set it at build time.** |

```bash
NEXT_PUBLIC_SITE_URL=https://your-domain.com npm run build
```

On Windows PowerShell:

```powershell
$env:NEXT_PUBLIC_SITE_URL="https://your-domain.com"; npm run build
```

## Deployment

`next.config.ts` sets `output: "export"`, so `npm run build` produces a fully static site in `out/` that any static host can serve. The site uses trailing slashes (`/editor/` maps to `/editor/index.html`), so no rewrites are needed.

### Vercel

1. Import the repository in Vercel. The Next.js preset is detected automatically.
2. Add the `NEXT_PUBLIC_SITE_URL` environment variable.
3. Deploy. Vercel serves the static export.

### Netlify

- Build command: `npm run build`
- Publish directory: `out`
- Environment variable: `NEXT_PUBLIC_SITE_URL`

### Cloudflare Pages

- Framework preset: None
- Build command: `npm run build`
- Build output directory: `out`
- Environment variables: `NEXT_PUBLIC_SITE_URL`, and `NODE_VERSION=20` if needed

### GitHub Pages

Deploy the `out/` folder, for example with the `actions/upload-pages-artifact` and `actions/deploy-pages` actions after running `npm ci && npm run build`. Add an empty `out/.nojekyll` file so the `_next` folder is served.

The site expects to be served from the root of a domain (a custom domain or a `username.github.io` repository). To serve it from a project subpath such as `/chartsnap`, add `basePath: "/chartsnap"` to `next.config.ts`, include the subpath in `NEXT_PUBLIC_SITE_URL`, and update the absolute asset paths in `src/app/manifest.ts` and the sitemap link in `src/components/site/site-footer.tsx`.

### Any other static host (S3, nginx, Apache, …)

Upload the contents of `out/`. Serve `404.html` for unknown paths. For nginx:

```nginx
location / {
  try_files $uri $uri/ $uri.html =404;
}
error_page 404 /404.html;
```

## Project structure

```
scripts/
  fix-export.mjs          Post-build fix for static export prefetch files on Windows
  make-og.mjs             Generates public/og.png
src/
  app/
    (site)/               Landing page, FAQ and privacy (shared header and footer)
    editor/               The chart editor
    layout.tsx            Root layout, metadata, theme and toasts
    sitemap.ts, robots.ts, manifest.ts, icon.svg
  components/
    editor/               Editor: data grid, chart, style and annotation panels, preview, saved charts
    landing/              Sample charts rendered at build time for the landing page
    site/                 Header, footer, logo, theme toggle
    ui/                   shadcn/ui components
  lib/
    chart/
      types.ts            Chart spec, data state and saved document types
      parse.ts            Delimiter, header, number and date detection; sort, filter, transpose
      files.ts            CSV and spreadsheet file reading (SheetJS, loaded on demand)
      format.ts           Number formatting and axis scales
      palettes.ts         Categorical, sequential and diverging palettes
      svg.ts              SVG node tree, serializer and text measuring
      render/             Chart drawing: shared frame, cartesian charts, pie, scatter, histogram, heatmap
      export.ts           SVG, PNG, embed snippet and downloads
      storage.ts          Saved charts in localStorage
      samples.ts          Sample datasets
public/og.png             Open Graph image
```

Every chart is built as a plain tree of SVG nodes by `buildScene(dataset, spec, measure)`. The preview, the SVG file, the PNG and the embed snippet are all serialized from that one tree, which is why an export matches the preview. Sizes derive from the canvas, so the same spec reflows at any width and height.

## Privacy

Nothing a user pastes or opens is sent anywhere. The app is static HTML, CSS and JavaScript. Files are read with the browser File API and exports are generated as local downloads. Saved charts, the chart being edited and the light or dark theme preference are kept in the browser's `localStorage` and never leave the device.

## Limitations

- The grid holds up to 5,000 rows and 60 columns, and files up to 25 MB. Larger tables should be summarised first.
- Spreadsheet cells are read as they are displayed, so a value shown as `3.3%` is plotted as 3.3%, not with its hidden decimals. Formulas are imported as their calculated values.
- Exported SVG and PNG files use the chosen font stack from the viewer's system; fonts are not embedded, so text can look slightly different on another computer.
- PNG export is limited by the browser's maximum canvas size, so very large canvases may not offer 3x or 4x.
- Copying an image to the clipboard needs a browser that supports `ClipboardItem` and a page served over HTTPS or localhost.
- Pie and donut charts fold everything after the ninth slice into "Other". Categorical palettes have a limited number of colours (eight in the default palette) and repeat after that.
- Saved charts live in one browser's storage. Clearing site data removes them, and they do not sync between devices.
