import type { NextConfig } from "next";

/**
 * ChartSnap runs entirely in the browser, so it is built as a static export: `next build` writes
 * plain HTML, CSS and JavaScript to `out/`, which any file host can serve.
 */
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
