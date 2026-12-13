import type { Locator, Page } from "@playwright/test";
import sharp from "sharp";

type Rgb = readonly [number, number, number];

const channel = (value: number) => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]: Rgb) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/**
 * Worst contrast between a text and what is painted behind it: the text is made transparent, its box is
 * captured, and the text color is compared with the 1% of pixels closest to it in luminance. Only pixels in the
 * line boxes of its text nodes count: not the empty end of a short last line, nor the padding of a link.
 *
 * Blind spots: a glyph that reaches outside its line box (a tight line-height, an italic overhang) is not
 * sampled there; text drawn by a pseudo-element counts only when the element has no real text of its own, as
 * its pixels lie outside the line boxes of the text nodes.
 */
export async function contrastBehindText(page: Page, locator: Locator): Promise<number> {
  const { box, lines, color } = await locator.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const { x, y, width, height } = range.getBoundingClientRect();
    // The boxes of the text itself, line by line; the padding of a link inside the text is not behind it.
    const lines: { left: number; top: number; right: number; bottom: number }[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const piece = document.createRange();
      piece.selectNodeContents(node);
      for (const { left, top, right, bottom } of piece.getClientRects()) lines.push({ left, top, right, bottom });
    }
    // The canvas turns any CSS color into sRGB bytes.
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("No 2d context");
    context.fillStyle = getComputedStyle(element).color;
    context.fillRect(0, 0, 1, 1);
    return { box: { x, y, width, height }, lines, color: [...context.getImageData(0, 0, 1, 1).data] };
  });
  const [r = 0, g = 0, b = 0, alpha = 255] = color;
  if (alpha < 255) throw new Error("Translucent text colors are not supported");

  await locator.evaluate((element) => element.setAttribute("data-contrast-probe", ""));
  const style = await page.addStyleTag({
    // An underline in its own color is part of the text, not of what lies behind it.
    content: `[data-contrast-probe], [data-contrast-probe] * {
      color: transparent !important; fill: transparent !important; transition: none !important;
      text-decoration-color: transparent !important;
    }`,
  });
  const shot = await page.screenshot({ clip: box, animations: "disabled" });
  await style.evaluate((element) => (element as Element).remove());
  await locator.evaluate((element) => element.removeAttribute("data-contrast-probe"));

  const { data, info } = await sharp(shot).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const text = luminance([r, g, b]);
  // Pixels of the capture per CSS pixel (2 on a Retina screen).
  const scale = info.width / box.width;
  const inLine = (px: number, py: number) => {
    if (lines.length === 0) return true;
    const cx = box.x + (px + 0.5) / scale;
    const cy = box.y + (py + 0.5) / scale;
    return lines.some(({ left, top, right, bottom }) => cx >= left && cx <= right && cy >= top && cy <= bottom);
  };
  const ratios: number[] = [];
  for (let i = 0; i < data.length; i += info.channels) {
    const pixel = i / info.channels;
    if (!inLine(pixel % info.width, Math.floor(pixel / info.width))) continue;
    ratios.push(contrast(text, luminance([data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0])));
  }
  ratios.sort((x, y) => x - y);
  const worst = ratios.slice(0, Math.max(1, Math.ceil(ratios.length / 100)));
  return worst.reduce((sum, ratio) => sum + ratio, 0) / worst.length;
}
