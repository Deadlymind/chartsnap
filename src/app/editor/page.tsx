import type { Metadata } from "next";
import { Suspense } from "react";
import { EditorLoader } from "@/components/editor/editor-loader";
import { SiteHeader } from "@/components/site/site-header";

export const metadata: Metadata = {
  title: "Chart maker",
  description:
    "Paste data or open a CSV or Excel file, pick a chart type, style it and export SVG, PNG or an embed snippet. Everything runs in your browser.",
  alternates: { canonical: "/editor/" },
};

export default function EditorPage() {
  return (
    <>
      <SiteHeader tool />
      <main className="flex flex-1 flex-col">
        <h1 className="sr-only">ChartSnap chart maker</h1>
        <Suspense>
          <EditorLoader />
        </Suspense>
      </main>
    </>
  );
}
