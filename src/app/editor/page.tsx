import type { Metadata } from "next";
import { Editor } from "@/components/editor/Editor";
import { Header } from "@/components/shell/Header";

export const metadata: Metadata = {
  title: "Chart maker",
  description: "Paste data or open a CSV or Excel file, pick a chart type, style it and export SVG, PNG or an embed snippet. Everything runs in your browser.",
  alternates: { canonical: "/editor/" },
};

export default function EditorPage() {
  return (
    <>
      <Header />
      <Editor />
    </>
  );
}
