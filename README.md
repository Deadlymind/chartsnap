# ChartSnap

![The front page of ChartSnap: the headline "Umbrella sales doubled after March" in heavy black letters over a table of eight numbers and a column chart, with the columns from April on in coral](.github/screenshot.jpg)

**[chartsnap.deadlymind.com](https://chartsnap.deadlymind.com)**

The graphics desk of a newspaper, for people who only have a spreadsheet. Paste a table and ChartSnap draws it, finds what is worth saying about it and writes that over the chart: "Umbrella sales doubled after March". Change a number and the headline changes with it. The numbers never leave your device, and there is no account.

## What it does

- **Headlines from the data.** Turning points, trends, jumps, records, outliers, shares, crossings, relations: ChartSnap calculates them, ranks them and puts each one into a sentence with its proof. One click makes it the title, colours what it is about and draws the evidence. It is arithmetic, not a language model, so the same table always gives the same sentences.
- **A second look at your own words.** Write the headline yourself and ChartSnap remembers what the numbers said at the time. When they change and no longer back it, a wavy pencil line asks whether it still holds.
- **Fourteen kinds of chart**, ranked for the table in front of you, each with a reason: column, bar, line, area, combo, pie, donut, scatter, bubble, histogram, heatmap, slope, waterfall and small multiples.
- **Numbers the way people write them.** `1.250,50 €`, `(340)`, `4.1M`, `14.03.25`, `Q3 2025` and `n/a` are read for what they mean. Where a table leaves it open, as with `1.250` or `3/4/2025`, ChartSnap says how it read it, and one click changes that.
- **Data in** from the clipboard, from CSV, TSV, XLSX, XLSM, XLS and ODS files, or typed into the sheet below the chart. Sort, filter, transpose, add and remove.
- **Trends**: a straight line with its equation and R², or a moving average.
- **House styles.** Fonts, colours, margins, grid and the weight of the headline as one style: save it, use it on the next chart, pass it on as a small file. Six are built in.
- **Notes on the chart**: lines, ranges, marked points and text, moved with the mouse or the arrow keys.
- **Files out**: SVG with real text and its font inside, PNG up to four times the size, a PDF with one page as large as the chart, a page with nothing but the chart on it for the printer, an image on the clipboard, an HTML embed with tooltips that loads nothing from anywhere, and the cleaned table as CSV. Or send the chart straight to another Loadout app.
- **Readable by everybody.** Bars start at zero, the default colours are safe for colour-blind readers, every chart comes with a written description and a table, and the arrow keys walk through its values.

It works with mouse, touch and keyboard (press `?` for the shortcuts, Ctrl K for all commands), in light and dark, in 20 languages, and without a connection once it has been opened. The chart you were working on is still there on your next visit.

A table can have 5,000 rows and 60 columns, a file 25 MB. That is far more than a chart can show and far less than a database: ChartSnap is for making a point, not for searching millions of rows.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and this new one. The button in the header changes between them, and a cookie remembers the choice. The branch `new-design` holds the finished state of the new design, [`main`](https://github.com/Deadlymind/chartsnap/tree/main) the classic one. `.github/workflows/publish.yml` on `main` builds both and publishes them together, and `src/design/` explains how the change works. Charts saved in the classic design appear in this one too, which reads them there and never changes them.

## Privacy

The app is a folder of static files. There is no server that could receive a table, no account and no statistics. The one cookie there is remembers the design if you change it. Saved charts, the draft and house styles stay in the storage of your browser until you delete them, one by one or all at once on the [privacy page](https://chartsnap.deadlymind.com/privacy/).

## How it is built

[Next.js](https://nextjs.org) as a static export, React, TypeScript and plain CSS. There is no chart library: everything between the pasted text and the finished picture is in `src/lib/chart`, as plain functions with unit tests. [SheetJS](https://sheetjs.com) reads spreadsheet files and is only loaded for one.

```
src/lib/chart/            Reading tables, numbers and dates, samples, saving, export
src/lib/chart/findings/   What the numbers say, and whether a headline still holds
src/lib/chart/render/     Layout and drawing of the fourteen kinds
src/components/home/      The front page: one table that every section shares
src/components/editor/    The workspace: paper, sheet, inspector and dialogs
src/components/chart/     A drawing on the page: moving, pointing and measuring text
src/app/                  Pages, metadata and languages
src/kit/                  Shared by all Loadout apps: files, undo, drafts, commands
e2e/                      Tests that use the built site in a real browser
```

Parts that may be worth a look:

- **`src/lib/chart/findings/`** scores every story a table could tell, from a turning point to two lines that cross, and says it with the right preposition: in March, on 17 March, at 16:00.
- **`src/lib/chart/morph.ts`** reads every mark of two drawings as the same number of points in the same order, so that a column can become the stretch of a line, a dot or a slice of a donut.
- **`src/lib/chart/render/placing.ts`** looks for the place of a label where it covers the least of the chart.
- **`src/lib/chart/fits.ts`** ranks the kinds of chart from the shape of the table alone.
- **`src/lib/chart/draw.ts`** has no idea where it runs. The same function draws the front page on the server, the paper in the editor, the thumbnails and the exported file.

## Development

Node.js 22 or newer.

```bash
npm install
npm run dev      # http://localhost:3000
npm run check    # lint, types, unit tests and the static build in out/
npm run e2e      # the built site in Chrome, after npm run build
```

A push runs the checks on GitHub, and a push to `main` publishes the site.

ChartSnap is part of [Loadout](https://deadlymind.com/en/loadout), a set of free tools that run in the browser.
