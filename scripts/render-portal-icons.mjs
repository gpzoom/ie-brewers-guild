#!/usr/bin/env node
/**
 * Renders the Home Screen icons for the Member Portal app
 * (public/portal-app/*.png) from src/assets/logo.svg, centered on black.
 * Uses playwright-core with the system Chrome (no browser download).
 *
 *   node scripts/render-portal-icons.mjs
 */
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const svg = readFileSync(join(root, "src/assets/logo.svg"), "utf8");
const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

const sizes = [
  ["apple-touch-icon.png", 180],
  ["icon-192.png", 192],
  ["icon-512.png", 512],
];

const browser = await chromium.launch({ executablePath: CHROME });
try {
  for (const [name, size] of sizes) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    // The logo fills its own black square; a small margin keeps it clear of
    // the rounded corners iOS and Android cut.
    const inset = Math.round(size * 0.08);
    await page.setContent(
      `<html><body style="margin:0;background:#000;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center">
        <img src="${dataUrl}" style="width:${size - inset * 2}px;height:${size - inset * 2}px"></body></html>`,
    );
    await page.waitForFunction(() => document.images[0]?.complete);
    await page.screenshot({ path: join(root, "public/portal-app", name) });
    await page.close();
    console.log(`wrote public/portal-app/${name} (${size}×${size})`);
  }
} finally {
  await browser.close();
}
