import type { Metadata } from "next";
import Link from "next/link";
import { faqs } from "@/lib/faq";
import "@/components/text/text.css";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Answers about ChartSnap, the free in-browser chart maker: privacy, data formats, number detection, chart types, exports and saved charts.",
  alternates: { canonical: "/faq/" },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
};

export default function FaqPage() {
  return (
    <div className="page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <header>
        <h1>Letters to the desk</h1>
        <p>
          Questions people ask about making charts here, and short answers. <Link href="/editor/">Make a chart</Link>
        </p>
      </header>
      <div className="letters">
        {faqs.map((f) => (
          <article key={f.q}>
            <h2>{f.q}</h2>
            <p>{f.a}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
