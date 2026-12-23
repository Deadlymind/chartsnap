export const faqs: { q: string; a: string }[] = [
  {
    q: "Is ChartSnap really free?",
    a: "Yes. ChartSnap is free to use with no account, no watermark on exports, no limit on the number of charts and no paid tier. There are no ads.",
  },
  {
    q: "Is my data uploaded anywhere?",
    a: "No. Your data is parsed, charted and exported by your own browser. Nothing you paste, type or open is sent to a server, and there is no database or analytics. Once the page has loaded you can go offline and keep working.",
  },
  {
    q: "How does it write the headline?",
    a: "It calculates. ChartSnap looks for a turning point, a trend, the largest jump, an outlier, a share, a crossing of two lines and more, and turns each one it finds into a sentence with the numbers behind it. There is no artificial intelligence and no guessing: the same table always gives the same headlines.",
  },
  {
    q: "Can I write my own headline?",
    a: "Yes. Type over it and the chart keeps your words. If the numbers change later and no longer say the same, the editor asks you whether the headline still holds. The other findings stay in the Headline tab, where you can put one on the chart as a title or as a note, or go back to a headline that follows the numbers.",
  },
  {
    q: "How do I get my data in?",
    a: "Copy cells from Excel, Google Sheets or Numbers and paste them on the front page or anywhere in the editor. You can also open a CSV, TSV, XLSX, XLS or ODS file, drop one on the page, or type straight into the sheet. Tabs, commas, semicolons and pipes are detected automatically, and so is the header row.",
  },
  {
    q: "Does it understand 1.234,5 as well as 1,234.5?",
    a: "Yes. ChartSnap looks at all the numbers in your data to work out whether the decimal mark is a point or a comma, and reads thousands separators, spaces, currency symbols, percent signs, negative numbers in brackets and suffixes such as 1.2k. When your data leaves it open how a number such as 1.250 is meant, it tells you how it read it, and one click changes that. Cells it could not read are shown in red.",
  },
  {
    q: "Which chart types can I make?",
    a: "Fourteen: column, bar, line, area, combo with an optional second axis, pie, donut, scatter, bubble, histogram, heatmap, slope, waterfall and small multiples. Columns, bars and areas can be stacked, also to 100%. Columns, lines, areas and points can have a trend line with its equation, or a moving average.",
  },
  {
    q: "What can I export?",
    a: "SVG with real, editable text for vector tools such as Figma, Illustrator, Inkscape or PowerPoint. PNG at 1x, 2x, 3x or 4x for crisp slides and print. PDF with one page as large as the chart. Printing puts nothing but the chart on the paper, and your browser can save that as a PDF with text you can select. You can copy the image straight to the clipboard, get a self-contained HTML snippet with hover tooltips to embed on a web page, download the cleaned data as CSV, and send the file on to another Loadout app.",
  },
  {
    q: "Will the exported file look like the preview?",
    a: "Yes. The preview, the SVG, PNG and PDF files and the embed are all produced from the same drawing, so sizes, labels and colours match exactly. The letters of the default font are put inside the file, so it looks the same on a computer that does not have it.",
  },
  {
    q: "Are the default colours colour-blind safe?",
    a: "The default palette is ordered so that neighbouring series stay distinguishable with the common forms of colour-blindness, and the Okabe-Ito and Tol palettes are included too. ChartSnap also labels lines directly and offers a data table view, so colour is never the only way to tell series apart.",
  },
  {
    q: "Why do bar charts always start at zero?",
    a: "The length of a bar is what the eye compares, so cutting the axis makes small differences look large. ChartSnap always starts bar and area axes at zero. Line and scatter charts compare positions rather than lengths, so they may zoom in on the range of the data, and you can force zero with one switch.",
  },
  {
    q: "Should I use a second axis?",
    a: "Only when bars and lines measure different things, such as revenue in dollars and margin in percent. Two axes can suggest relationships that are not there, because where the lines cross depends on the scales. ChartSnap names both axes for you so it is clear which series belongs to which side, and you can switch the second axis off on the Chart tab.",
  },
  {
    q: "What is a house style?",
    a: "The look of a chart without its data: font, colours, margins, grid and the weight of the headline. Save one, use it on the next chart with one click, and export it as a small file for a colleague. Six styles are built in.",
  },
  {
    q: "Where are my saved charts kept?",
    a: "In your browser's local storage on this device. They are not synced anywhere, so they will not appear on another computer, and clearing your browsing data for this site deletes them. Export the SVG or the CSV for anything you need to keep.",
  },
  {
    q: "How much data can it handle?",
    a: "Up to 5,000 rows and 60 columns, and files up to 25 MB. Charts are for showing a point, so a few dozen rows usually read best. Filter and sort rows above the sheet to focus on what matters.",
  },
  {
    q: "Can I use the charts commercially?",
    a: "Yes. The charts you make are yours, for reports, presentations, websites, print or anything else. No attribution is required.",
  },
  {
    q: "Does it work on a phone or tablet?",
    a: "Yes. The layout adapts to small screens and the controls work by touch. A laptop or desktop is more comfortable for typing data and fine-tuning a chart.",
  },
];
