import type { Metadata } from "next";
import { Header } from "@/components/shell/Header";
import { FitChart } from "@/components/chart/FitChart";
import { SAMPLES, sampleDoc } from "@/lib/chart/samples";

export const metadata: Metadata = {
  title: "Chart maker",
  description: "Paste data or open a CSV or Excel file, pick a chart type, style it and export SVG, PNG or an embed snippet. Everything runs in your browser.",
  alternates: { canonical: "/editor/" },
};

export default function EditorPage() {
  return (
    <>
      <Header />
      <main id="main">
        <h1 className="sr">ChartSnap chart maker</h1>
        <div style={{ height: 600 }}>
          <FitChart doc={sampleDoc(SAMPLES[0])} start={{ width: 1200, height: 600 }} readable />
        </div>
      </main>
    </>
  );
}
