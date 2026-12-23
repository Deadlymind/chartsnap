import { locale, rtl, t } from "@/i18n";
import { picture } from "@/kit/picture";
import { fontRules } from "./fonts";
import { pdfOf } from "./pdf";
import type { Scene } from "./render";
import { serialize, type SvgNode } from "./svg";
import type { FontId } from "./types";

const textOf = (node: SvgNode): string => (node.text ?? "") + node.children.map(textOf).join("");

/** The drawing with the letters it needs inside. */
async function withFont(scene: Scene, font: FontId): Promise<SvgNode> {
  const rules = await fontRules(font, textOf(scene.svg));
  if (!rules) return scene.svg;
  return { ...scene.svg, children: [{ tag: "style", attrs: {}, children: [], text: rules }, ...scene.svg.children] };
}

/** The chart as a clean SVG file: real text, no hover targets, readable indentation. */
export function svgCode(scene: Scene): string {
  return serialize(scene.svg, { interactive: false, pretty: true });
}

/** The same with its font inside. */
export async function svgFile(scene: Scene, font: FontId): Promise<string> {
  return serialize(await withFont(scene, font), { interactive: false, pretty: true });
}

/** The same markup the preview shows, with hover targets kept. */
export function svgInteractive(scene: Scene): string {
  return serialize(scene.svg, { interactive: true });
}

/** Largest PNG scale that stays inside what browsers can draw on a canvas. */
export function maxPngScale(scene: Pick<Scene, "width" | "height">): number {
  let scale = 4;
  while (scale > 1 && (scene.width * scale > 16000 || scene.height * scale > 16000 || scene.width * scene.height * scale * scale > 120_000_000)) scale -= 1;
  return scale;
}

/** Draws the SVG at `scale` times its size and hands the canvas on. */
async function drawn<T>(scene: Scene, scale: number, font: FontId, make: (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) => Promise<T>): Promise<T> {
  const url = URL.createObjectURL(new Blob([await svgFile(scene, font)], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    img.src = url;
    try {
      // Resolves once the picture, with the font inside it, is ready to be drawn.
      await img.decode();
    } catch {
      throw new Error(t("The chart could not be drawn as an image."));
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(scene.width * scale);
    canvas.height = Math.round(scene.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error(t("This browser cannot draw the image."));
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await make(canvas, ctx).catch(() => {
      throw new Error(t("The image is too large for this browser."));
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const pngBlob = (scene: Scene, scale: number, font: FontId): Promise<Blob> => drawn(scene, scale, font, (canvas) => picture(canvas));

/** Enough for a sharp print, and still a size that phones can draw. */
const PDF_SCALE = 3;
const PDF_PIXELS = 16_000_000;

/** The chart on one page of its own size. */
export function pdfBlob(scene: Scene, font: FontId, title: string): Promise<Blob> {
  const { width, height } = scene;
  const scale = Math.min(PDF_SCALE, Math.sqrt(PDF_PIXELS / (width * height)));
  return drawn(scene, scale, font, async (canvas, ctx) => new Blob(await pdfOf(ctx.getImageData(0, 0, canvas.width, canvas.height), { width, height }, title), { type: "application/pdf" }));
}

const TOOLTIP_SCRIPT = `(function(){var f=document.currentScript.parentNode,s=f.querySelector("svg"),h=JSON.parse(f.querySelector('script[type="application/json"]').textContent),t=document.createElement("div");t.style.cssText="position:absolute;pointer-events:none;display:none;z-index:2;background:#0f2233;color:#fff;font:13px/1.45 'Libre Franklin',system-ui,-apple-system,Segoe UI,sans-serif;font-variant-numeric:tabular-nums;padding:8px 10px;max-width:260px";f.appendChild(t);function e(x){return String(x).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}s.addEventListener("pointermove",function(v){var el=v.target.closest&&v.target.closest("[data-h]"),d=el&&h[+el.getAttribute("data-h")];if(!d){t.style.display="none";return}t.innerHTML='<div dir="auto" style="font-weight:600;margin-bottom:2px">'+e(d.title)+"</div>"+d.rows.map(function(r){return'<div style="display:flex;gap:14px;justify-content:space-between"><span>'+(r.color?'<i style="display:inline-block;width:8px;height:8px;margin-inline-end:6px;background:'+e(r.color)+'"></i>':"")+"<bdi>"+e(r.label)+"</bdi></span><bdi>"+e(r.value)+"</bdi></div>"}).join("");t.style.display="block";var b=f.getBoundingClientRect(),x=v.clientX-b.left+14,y=v.clientY-b.top+14;if(x+t.offsetWidth>b.width)x=v.clientX-b.left-t.offsetWidth-14;t.style.left=Math.max(0,x)+"px";t.style.top=y+"px"});s.addEventListener("pointerleave",function(){t.style.display="none"})})();`;

/** A self-contained snippet: the inline SVG plus a small script for hover tooltips. No external requests. */
export async function embedSnippet(scene: Scene, font: FontId): Promise<string> {
  const svg = serialize(await withFont(scene, font), { interactive: true }).replace('style="', 'style="display:block;width:100%;height:auto;');
  const hits = JSON.stringify(scene.hits.map((h) => ({ title: h.title, rows: h.rows }))).replace(/</g, "\\u003c");
  return `<figure class="chartsnap-embed" lang="${locale()}" dir="${rtl() ? "rtl" : "ltr"}" style="position:relative;margin:0 auto;max-width:${scene.width}px">\n${svg}\n<script type="application/json">${hits}</script>\n<script>${TOOLTIP_SCRIPT}</script>\n</figure>`;
}

export function embedPage(snippet: string, title: string): string {
  const safe = title.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<!doctype html>\n<html lang="${locale()}" dir="${rtl() ? "rtl" : "ltr"}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${safe}</title>\n</head>\n<body style="margin:24px;background:#ffffff">\n${snippet}\n</body>\n</html>\n`;
}
