import { locale, rtl, t } from "@/i18n";
import type { Scene } from "./render";
import { serialize } from "./svg";

/** The chart as a clean SVG file: real text, no hover targets, readable indentation. */
export function svgFile(scene: Scene): string {
  return serialize(scene.svg, { interactive: false, pretty: true });
}

/** The same markup the preview shows, with hover targets kept. */
export function svgInteractive(scene: Scene): string {
  return serialize(scene.svg, { interactive: true });
}

/** Largest PNG scale that stays inside what browsers can draw on a canvas. */
export function maxPngScale(scene: Scene): number {
  let scale = 4;
  while (scale > 1 && (scene.width * scale > 16000 || scene.height * scale > 16000 || scene.width * scene.height * scale * scale > 120_000_000)) scale -= 1;
  return scale;
}

/** Rasterises the SVG at `scale` times its size. */
export async function pngBlob(scene: Scene, scale: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svgFile(scene)], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    img.decoding = "async";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(t("The chart could not be drawn as an image.")));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(scene.width * scale);
    canvas.height = Math.round(scene.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error(t("This browser cannot draw the image."));
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(t("The image is too large for this browser.")))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

const TOOLTIP_SCRIPT = `(function(){var f=document.currentScript.parentNode,s=f.querySelector("svg"),h=JSON.parse(f.querySelector('script[type="application/json"]').textContent),t=document.createElement("div");t.style.cssText="position:absolute;pointer-events:none;display:none;z-index:2;background:#191919;color:#fff;font:12px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;padding:8px 10px;border-radius:6px;box-shadow:0 4px 14px rgba(0,0,0,.25);max-width:260px";f.appendChild(t);function e(x){return String(x).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}s.addEventListener("pointermove",function(v){var el=v.target.closest&&v.target.closest("[data-h]"),d=el&&h[+el.getAttribute("data-h")];if(!d){t.style.display="none";return}t.innerHTML='<div dir="auto" style="font-weight:600;margin-bottom:2px">'+e(d.title)+"</div>"+d.rows.map(function(r){return'<div style="display:flex;gap:14px;justify-content:space-between"><span>'+(r.color?'<i style="display:inline-block;width:8px;height:8px;border-radius:2px;margin-inline-end:6px;background:'+e(r.color)+'"></i>':"")+"<bdi>"+e(r.label)+"</bdi></span><bdi>"+e(r.value)+"</bdi></div>"}).join("");t.style.display="block";var b=f.getBoundingClientRect(),x=v.clientX-b.left+14,y=v.clientY-b.top+14;if(x+t.offsetWidth>b.width)x=v.clientX-b.left-t.offsetWidth-14;t.style.left=Math.max(0,x)+"px";t.style.top=y+"px"});s.addEventListener("pointerleave",function(){t.style.display="none"})})();`;

/** A self-contained snippet: the inline SVG plus a small script for hover tooltips. No external requests. */
export function embedSnippet(scene: Scene): string {
  const svg = svgInteractive(scene).replace("<svg ", '<svg style="display:block;width:100%;height:auto" ');
  const hits = JSON.stringify(scene.hits.map((h) => ({ title: h.title, rows: h.rows }))).replace(/</g, "\\u003c");
  return `<figure class="chartsnap-embed" lang="${locale()}" dir="${rtl() ? "rtl" : "ltr"}" style="position:relative;margin:0 auto;max-width:${scene.width}px">\n${svg}\n<script type="application/json">${hits}</script>\n<script>${TOOLTIP_SCRIPT}</script>\n</figure>`;
}

export function embedPage(scene: Scene, title: string): string {
  const safe = title.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<!doctype html>\n<html lang="${locale()}" dir="${rtl() ? "rtl" : "ltr"}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${safe}</title>\n</head>\n<body style="margin:24px;background:#ffffff">\n${embedSnippet(scene)}\n</body>\n</html>\n`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const downloadText = (text: string, filename: string, mime: string) => downloadBlob(new Blob([text], { type: `${mime};charset=utf-8` }), filename);

export function slugify(name: string): string {
  const slug = (s: string) => s.toLowerCase().normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug(name) || slug(t("Chart")) || "chart";
}
