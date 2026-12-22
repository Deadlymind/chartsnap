import Link from "next/link";
import { FitChart } from "@/components/chart/FitChart";
import { Footer } from "@/components/shell/Footer";
import { Header } from "@/components/shell/Header";
import { missing } from "@/lib/chart/lessons";
import "@/components/text/text.css";

export const metadata = {
  title: { absolute: "Page not found · ChartSnap" },
  robots: { index: false },
};

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="main" className="lost">
        <h1>This page could not be found</h1>
        <div className="plate">
          <FitChart doc={missing} start={{ width: 560, height: 260 }} px={15} />
        </div>
        <p>The link may be broken, or the page may have moved.</p>
        <div className="row">
          <Link href="/editor/" className="btn" data-tone="main">
            Make a chart
          </Link>
          <Link href="/" className="btn">
            Go to the front page
          </Link>
        </div>
      </main>
      <Footer />
    </>
  );
}
