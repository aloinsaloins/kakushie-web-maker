import { chromium } from "playwright";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs/promises";

const workspace = path.dirname(fileURLToPath(import.meta.url));
const screenshots = path.join(workspace, "screenshots");
await fs.mkdir(screenshots, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Users/tihay/AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe",
});
const context = await browser.newContext({ viewport: { width: 1280, height: 1800 } });
const page = await context.newPage();
await page.goto("https://kakushie-maker.netlify.app/", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1500);
console.log("URL:", page.url());
console.log("TITLE:", await page.title());
console.log("ARIA:\n", await page.locator("body").ariaSnapshot());
await page.screenshot({ path: path.join(screenshots, "explore_1_home.png") });
console.log("INPUTS:", await page.locator("input").count());
console.log("BUTTONS:", await page.getByRole("button").allInnerTexts());
console.log("LINKS:", await page.getByRole("link").allInnerTexts());
const selfAuthoredPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
await page.locator('input[type="file"]').setInputFiles({
  name: "webwright-self-authored-test.png",
  mimeType: "image/png",
  buffer: selfAuthoredPng,
});
await page.waitForTimeout(1500);
console.log("AFTER UPLOAD ARIA:\n", await page.locator("main").ariaSnapshot());
await page.screenshot({ path: path.join(screenshots, "explore_2_after_upload.png") });
await browser.close();
