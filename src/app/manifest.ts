import { appManifest } from "@/kit/manifest";
import { siteConfig } from "@/lib/site";

export const dynamic = "force-static";

export default function manifest() {
  return appManifest("chartsnap", {
    description: siteConfig.description,
    themeColor: "#e7eef4",
    backgroundColor: "#e7eef4",
    shortcuts: [{ name: "Make a chart", url: "/editor/" }],
  });
}
