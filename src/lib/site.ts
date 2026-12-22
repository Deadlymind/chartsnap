export const siteConfig = {
  name: "ChartSnap",
  tagline: "Free online chart maker",
  description:
    "Turn pasted or uploaded data into clean bar, line, area, combo, pie, scatter, histogram and heatmap charts in your browser. Export SVG, PNG or an embeddable snippet. Free, no sign-up, and your data never leaves your device.",
  /** Set NEXT_PUBLIC_SITE_URL at build time to your production URL. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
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
  ],
};

export const navLinks = [
  { href: "/#features", label: "Features" },
  { href: "/#chart-types", label: "Chart types" },
  { href: "/faq/", label: "FAQ" },
  { href: "/privacy/", label: "Privacy" },
];
