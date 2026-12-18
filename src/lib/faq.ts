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
    q: "How do I get my data in?",
    a: "Copy cells from Excel, Google Sheets or Numbers and paste them into the grid or the Paste data box. You can also open a CSV, TSV, XLSX, XLS or ODS file, or type straight into the grid. Tabs, commas, semicolons and pipes are detected automatically, and so is the header row.",
  },
  {
    q: "Does it understand 1.234,5 as well as 1,234.5?",
    a: "Yes. ChartSnap looks at all the numbers in your data to work out whether the decimal mark is a point or a comma, and reads thousands separators, spaces, currency symbols, percent signs, negative numbers in brackets and suffixes such as 1.2k. If it guesses wrong you can set the number format yourself on the Data tab. Cells it could not read as numbers are shown in red.",
  },
  {
    q: "Which chart types can I make?",
    a: "Column and bar charts (grouped, stacked or 100% stacked), line charts, area charts (overlapping, stacked or 100% stacked), combo charts with bars and lines and an optional second axis, pie and donut charts, scatter and bubble charts, histograms and heatmap tables.",
  },
  {
    q: "What can I export?",
    a: "SVG with real, editable text for vector tools such as Figma, Illustrator, Inkscape or PowerPoint. PNG at 1x, 2x, 3x or 4x for crisp slides and print. You can copy the image straight to the clipboard, get a self-contained HTML snippet with hover tooltips to embed on a web page, and download the cleaned data as CSV.",
  },
  {
    q: "Will the exported file look like the preview?",
    a: "Yes. The preview, the SVG file, the PNG and the embed are all produced from the same drawing, so sizes, labels and colours match exactly. Charts use fonts that are already on most computers, so the SVG looks the same when you open it elsewhere.",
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
    q: "Where are my saved charts kept?",
    a: "In your browser's local storage on this device. They are not synced anywhere, so they will not appear on another computer, and clearing your browsing data for this site deletes them. Export the SVG or the CSV for anything you need to keep.",
  },
  {
    q: "How much data can it handle?",
    a: "Up to 5,000 rows and 60 columns, and files up to 25 MB. Charts are for showing a point, so a few dozen rows usually read best. Filter and sort rows on the Data tab to focus on what matters.",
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
