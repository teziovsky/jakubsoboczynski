import type { Page } from "@playwright/test";

/** Real browser windows the cockpit is designed for, smallest first. */
export const cockpitWindows = [
  { width: 1280, height: 700 },
  { width: 1440, height: 780 },
  { width: 1536, height: 730 },
  { width: 1920, height: 950 },
  { width: 2560, height: 1300 },
];

export const sectionIds = ["wayfold", "doswiadczenie", "narzedzia", "pomoc", "kontakt"];

export async function openCockpit(page: Page, size: { width: number; height: number }, path = "/") {
  await page.setViewportSize(size);
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
}
