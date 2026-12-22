export const siteConfig = {
  name: "ChartSnap",
  tagline: "Free online chart maker",
  description: "Paste a table and get a chart with a headline written from your own numbers. Fourteen kinds of chart, exported as SVG, PNG or an embed. Free, no sign-up, and your data never leaves your device.",
  /** Set NEXT_PUBLIC_SITE_URL at build time to your production URL. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  source: "https://github.com/Deadlymind/chartsnap",
  keywords: [
    "chart maker",
    "free chart maker",
    "graph maker online",
    "bar chart maker",
    "line graph maker",
    "pie chart maker",
    "csv to chart",
    "excel to chart",
    "svg chart export",
    "scatter plot maker",
    "histogram maker",
    "waterfall chart maker",
    "slope chart maker",
  ],
};

export const navLinks = [
  { href: "/editor/", label: "Make a chart" },
  { href: "/#chart-types", label: "Chart types" },
  { href: "/faq/", label: "FAQ" },
  { href: "/privacy/", label: "Privacy" },
];

/** Where the command palette can go. */
export const pages = [
  { href: "/", title: "Home" },
  { href: "/editor/", title: "Make a chart" },
  { href: "/faq/", title: "FAQ" },
  { href: "/privacy/", title: "Privacy" },
];

/** The name of the unfinished chart in this browser's storage. */
export const DRAFT = "editor";
