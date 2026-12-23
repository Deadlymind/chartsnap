import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { DesignNote } from "@/design/DesignSwitch";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "ChartSnap turns your data into charts entirely in your browser. No uploads, no accounts, no database and no tracking.",
  alternates: { canonical: "/privacy/" },
};

const sections: { title: string; body: string[] }[] = [
  {
    title: "The short version",
    body: [
      "ChartSnap never receives your data. Everything you paste, type or open is read and drawn by code running inside your own browser tab. We have no servers that process data, no database and no user accounts.",
    ],
  },
  {
    title: "What happens to your data",
    body: [
      "When you paste cells or open a CSV or spreadsheet file, your browser reads it from your device using the standard Clipboard and File APIs. Parsing, charting and exporting all happen on your device.",
      "SVG, PNG, HTML and CSV exports are generated locally and saved through your browser's normal download mechanism. Copying an image places it on your own clipboard.",
      "Files you open are never modified.",
    ],
  },
  {
    title: "Data we collect",
    body: [
      "ChartSnap does not collect, store or transmit your data, your charts, file names or any personal information.",
      "The site is delivered as static files. Like any website, the hosting provider that serves those files may keep standard technical access logs (such as IP address, browser type and time of request) for security and reliability. These logs never contain your data.",
    ],
  },
  {
    title: "Cookies and local storage",
    body: [
      "ChartSnap does not use tracking or advertising cookies. Your browser stores your language and theme preferences, the chart you are working on and any charts you save on this device. You can reload the page without losing your work.",
      "Saved charts include the data you entered for them. They stay on this device and are never synced or sent anywhere. You can delete individual charts from the Saved charts list, or remove everything by clearing this site's data in your browser settings.",
    ],
  },
  {
    title: "Clipboard access",
    body: [
      "Pasting with Ctrl+V or ⌘V only hands ChartSnap what you paste. Copy buttons write to your clipboard when you press them. The clipboard is never read in the background.",
    ],
  },
  {
    title: "Embedded charts",
    body: [
      "The embed code ChartSnap produces is self-contained: the chart is inline SVG with a small inline script for tooltips. It does not load anything from ChartSnap or from any third party, and it does not track the people who view it. Note that the values behind the chart are included in the snippet so the tooltips can show them.",
    ],
  },
  {
    title: "Third parties",
    body: [
      "No third-party analytics, advertising or tracking scripts are loaded by the application. Spreadsheet files are read with an open-source library (SheetJS) that is bundled with the site and runs locally.",
    ],
  },
  {
    title: "Working offline",
    body: [
      "Once the chart maker has loaded you can disconnect from the internet and keep working. This is a simple way to verify that nothing is sent anywhere. (Opening an Excel file for the first time loads the spreadsheet reader from the site, so do that once before going offline.)",
    ],
  },
  {
    title: "Changes to this policy",
    body: ["If this policy changes, the updated version will be published on this page with a new revision date."],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="text-sm font-medium text-brand">Privacy</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight">Privacy policy</h1>
      <p className="mt-3 text-sm text-muted-foreground">Last updated: December 22, 2026</p>
      <div className="mt-8 flex items-start gap-3 rounded-2xl border border-brand/30 bg-brand-soft/60 p-5">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand" />
        <p className="text-[15px]">
          <strong>Your data stays on your device.</strong> ChartSnap has no backend: it cannot see, store or share your
          numbers.
        </p>
      </div>
      <div className="mt-10 space-y-10">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="text-xl font-semibold tracking-tight">{s.title}</h2>
            <div className="mt-3 space-y-3 leading-relaxed text-muted-foreground">
              {s.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
              {s.title === "Cookies and local storage" ? <DesignNote /> : null}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
