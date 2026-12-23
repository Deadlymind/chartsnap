import type { Metadata } from "next";
import { Drawer } from "@/components/text/Drawer";
import { DesignNote } from "@/design/DesignSwitch";
import "@/components/text/text.css";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "ChartSnap turns your data into charts entirely in your browser. No uploads, no accounts, no database and no tracking.",
  alternates: { canonical: "/privacy/" },
};

const sections: { title: string; body: string[]; cookie?: boolean }[] = [
  {
    title: "The short version",
    body: ["ChartSnap never receives your data. Everything you paste, type or open is read and drawn by code running inside your own browser tab. We have no servers that process data, no database and no user accounts."],
  },
  {
    title: "What happens to your data",
    body: [
      "When you paste cells or open a CSV or spreadsheet file, your browser reads it from your device using the standard Clipboard and File APIs. Parsing, charting and exporting all happen on your device.",
      "SVG, PNG, PDF, HTML and CSV exports are generated locally and saved through your browser's normal download mechanism. Copying an image places it on your own clipboard.",
      "Files you open are never modified.",
      "When you send a file to another Loadout app, your browser hands it from one tab to the other on your device. It does not travel over the internet.",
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
    cookie: true,
    body: [
      "ChartSnap does not use tracking or advertising cookies. Your browser stores your language and theme preferences, the chart you are working on, the charts you save and your house styles. You can reload the page without losing your work.",
      "Saved charts include the data you entered for them. They stay on this device and are never synced or sent anywhere. You can delete single charts from the list of saved charts, or everything at once on this page.",
      "The two designs of ChartSnap keep separate lists. A chart you save in the classic design appears here as well, and deleting it here does not delete it there. Clearing the saved work on this page empties both.",
    ],
  },
  {
    title: "Clipboard access",
    body: ["Pasting with Ctrl+V or ⌘V only hands ChartSnap what you paste. Copy buttons write to your clipboard when you press them. The clipboard is never read in the background."],
  },
  {
    title: "Embedded charts",
    body: [
      "The embed code ChartSnap produces is self-contained: the chart is inline SVG with a small inline script for tooltips. It does not load anything from ChartSnap or from any third party, and it does not track the people who view it. Note that the values behind the chart are included in the snippet so the tooltips can show them.",
    ],
  },
  {
    title: "Third parties",
    body: ["No third-party analytics, advertising or tracking scripts are loaded by the application. Spreadsheet files are read with an open-source library (SheetJS) that is bundled with the site and runs locally."],
  },
  {
    title: "Working offline",
    body: [
      "Once the chart maker has loaded you can disconnect from the internet and keep working. This is a simple way to verify that nothing is sent anywhere.",
      "On your first visit the browser puts a copy of the app on your device, so it also opens without a connection. The copy holds the program and nothing about you.",
    ],
  },
  { title: "Changes to this policy", body: ["If this policy changes, the updated version will be published on this page with a new revision date."] },
];

export default function PrivacyPage() {
  return (
    <div className="page">
      <header>
        <h1>Your numbers stay with you</h1>
        <p>Last updated: 23 December 2026</p>
      </header>
      <div className="print-run">
        <section>
          {sections.map((s) => (
            <div key={s.title}>
              <h2>{s.title}</h2>
              {s.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
              {s.cookie ? <DesignNote /> : null}
            </div>
          ))}
        </section>
        <Drawer />
      </div>
    </div>
  );
}
