import { Corrections } from "@/components/home/Corrections";
import { DailyPlot } from "@/components/home/DailyPlot";
import { DeskProvider } from "@/components/home/Desk";
import { Hero } from "@/components/home/Hero";
import { Readings } from "@/components/home/Readings";
import { Sizes } from "@/components/home/Sizes";
import { siteConfig } from "@/lib/site";

const about = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: siteConfig.name,
  url: siteConfig.url,
  description: siteConfig.description,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Any",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

export default function HomePage() {
  return (
    <DeskProvider>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(about) }} />
      <Hero />
      <Corrections />
      <DailyPlot />
      <Readings />
      <Sizes />
    </DeskProvider>
  );
}
