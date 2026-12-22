// Draws the Open Graph image (public/og.png). Run with: node scripts/make-og.mjs
// Uses sharp, which is installed alongside Next.js. The chart in it is illustrative.
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const font = "Segoe UI, Helvetica Neue, Arial, sans-serif";
const brand = "#0d8a8a";
const bars = [112, 150, 131, 188, 226];
const colors = ["#257de0", "#257de0", "#257de0", "#257de0", "#f47230"];
const chart = bars
  .map((h, i) => {
    const x = 742 + i * 72;
    const y = 446 - h;
    return `<path d="M${x} 446V${y + 8}a8 8 0 0 1 8-8h28a8 8 0 0 1 8 8V446Z" fill="${colors[i]}"/>`;
  })
  .join("");
const grid = [0, 1, 2, 3].map((i) => `<line x1="724" y1="${446 - i * 66}" x2="1104" y2="${446 - i * 66}" stroke="${i === 0 ? "#c2c2c2" : "#e7e7e7"}" stroke-width="2"/>`).join("");
const corner = (x, y, sx, sy) => `<path d="M${x} ${y + sy * 34}V${y + sy * 12}a12 12 0 0 ${sx * sy > 0 ? 1 : 0} ${sx * 12} ${-sy * 12}H${x + sx * 34}" fill="none" stroke="${brand}" stroke-width="5" stroke-linecap="round"/>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <pattern id="graph" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="#0b0b0b" stroke-opacity=".055" stroke-width="1.5"/></pattern>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="130%"><feGaussianBlur in="SourceAlpha" stdDeviation="18"/><feOffset dy="14"/><feComponentTransfer><feFuncA type="linear" slope=".14"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <rect width="1200" height="630" fill="#f7fbfb"/>
  <rect width="1200" height="630" fill="url(#graph)"/>
  <g transform="translate(72 72) scale(2.25)">
    <rect width="32" height="32" rx="8" fill="${brand}"/>
    <path d="M6 11V8.5A2.5 2.5 0 0 1 8.5 6H11M21 6h2.5A2.5 2.5 0 0 1 26 8.5V11M26 21v2.5a2.5 2.5 0 0 1-2.5 2.5H21M11 26H8.5A2.5 2.5 0 0 1 6 23.5V21" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".75"/>
    <rect x="10" y="16" width="3.2" height="6" rx="1" fill="#fff"/><rect x="14.4" y="12.5" width="3.2" height="9.5" rx="1" fill="#fff"/><rect x="18.8" y="9.5" width="3.2" height="12.5" rx="1" fill="#ffd166"/>
  </g>
  <text x="164" y="124" font-family="${font}" font-size="40" font-weight="700" fill="#191919">Chart<tspan fill="${brand}">Snap</tspan></text>
  <text font-family="${font}" font-size="68" font-weight="800" fill="#191919" letter-spacing="-2">
    <tspan x="72" y="282">Paste your data.</tspan>
    <tspan x="72" y="362" fill="${brand}">Snap a clean chart.</tspan>
  </text>
  <text x="72" y="436" font-family="${font}" font-size="25" fill="#555">Free online chart maker for SVG and PNG.</text>
  <text x="72" y="474" font-family="${font}" font-size="25" fill="#555">Runs in your browser. Nothing is uploaded.</text>
  <g font-family="${font}" font-size="21" font-weight="600" fill="#0a6c6c">
    <rect x="72" y="514" width="84" height="44" rx="22" fill="#d6eeee"/><text x="114" y="543" text-anchor="middle">Bar</text>
    <rect x="168" y="514" width="88" height="44" rx="22" fill="#d6eeee"/><text x="212" y="543" text-anchor="middle">Line</text>
    <rect x="268" y="514" width="80" height="44" rx="22" fill="#d6eeee"/><text x="308" y="543" text-anchor="middle">Pie</text>
    <rect x="360" y="514" width="118" height="44" rx="22" fill="#d6eeee"/><text x="419" y="543" text-anchor="middle">Scatter</text>
    <rect x="490" y="514" width="130" height="44" rx="22" fill="#d6eeee"/><text x="555" y="543" text-anchor="middle">Heatmap</text>
  </g>
  <g filter="url(#shadow)"><rect x="692" y="132" width="444" height="366" rx="22" fill="#fff"/></g>
  <rect x="692" y="132" width="444" height="366" rx="22" fill="none" stroke="#e2e8e8" stroke-width="2"/>
  <text x="724" y="184" font-family="${font}" font-size="24" font-weight="700" fill="#191919">Sales hit a record in May</text>
  ${grid}
  ${chart}
  <text x="1054" y="212" text-anchor="middle" font-family="${font}" font-size="20" font-weight="600" fill="#191919">226</text>
  ${corner(668, 108, 1, 1)}${corner(1160, 108, -1, 1)}${corner(668, 522, 1, -1)}${corner(1160, 522, -1, -1)}
</svg>`;

const out = path.join(root, "public", "og.png");
await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(out);
console.log("wrote", path.relative(root, out));
