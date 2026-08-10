import { chromium } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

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
await page.waitForTimeout(1200);

console.log("URL:", page.url());
console.log("TITLE:", await page.title());
console.log("INITIAL ARIA:\n", await page.locator("main").ariaSnapshot());
console.log("FILE INPUTS:", await page.locator('input[type="file"]').count());
console.log("BUTTONS:", await page.getByRole("button").allInnerTexts());
console.log("BACKGROUND REMOVAL TEXT COUNT:", await page.getByText(/背景除去|背景を除去|切り抜き/).count());

const pngBase64 = await page.evaluate(() => {
  const canvas = document.createElement("canvas");
  canvas.width = 400;
  canvas.height = 300;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#183a8f";
  ctx.fillRect(0, 0, 400, 300);
  ctx.fillStyle = "#ffd83d";
  ctx.fillRect(40, 40, 320, 220);
  ctx.fillStyle = "#e83d67";
  ctx.beginPath();
  ctx.arc(200, 150, 72, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 42px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("TEST", 200, 165);
  return canvas.toDataURL("image/png").split(",")[1];
});
await page.locator('input[type="file"]').setInputFiles({
  name: "self-authored-layer-probe.png",
  mimeType: "image/png",
  buffer: Buffer.from(pngBase64, "base64"),
});
await page.waitForTimeout(1200);

console.log("AFTER LOAD ARIA:\n", await page.locator("main").ariaSnapshot());
console.log("CANVASES:", await page.locator("canvas").evaluateAll((nodes) => nodes.map((c, index) => ({
  index,
  width: c.width,
  height: c.height,
  rect: c.getBoundingClientRect().toJSON(),
  parentText: c.parentElement?.parentElement?.innerText?.slice(0, 160),
}))));
console.log("SLIDERS:", await page.locator('input[type="range"]').evaluateAll((nodes) => nodes.map((el) => ({
  id: el.id,
  min: el.min,
  max: el.max,
  value: el.value,
}))));
const sampleCanvases = () => page.locator("canvas").evaluateAll((nodes) => nodes.map((c, index) => {
  const ctx = c.getContext("2d");
  const points = [[0.5, 0.5], [0.25, 0.5], [0.75, 0.5]];
  return {
    index,
    samples: points.map(([x, y]) => Array.from(ctx.getImageData(Math.floor(c.width * x), Math.floor(c.height * y), 1, 1).data)),
  };
}));
console.log("SAMPLES BEFORE BRUSH:", await sampleCanvases());
await page.locator("canvas").last().scrollIntoViewIfNeeded();
await page.screenshot({ path: path.join(screenshots, "explore_after_load_previews.png") });

await page.getByRole("button", { name: "タップ前に見せる", exact: true }).click();
await page.locator('input[type="range"]').first().fill("200");
const editCanvas = page.locator("canvas").nth(1);
const box = await editCanvas.boundingBox();
await page.mouse.move(box.x + box.width * 0.30, box.y + box.height * 0.50);
await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.70, box.y + box.height * 0.50, { steps: 20 });
await page.mouse.up();
await page.waitForTimeout(700);
console.log("SAMPLES AFTER BRUSH:", await sampleCanvases());
await page.locator("canvas").last().scrollIntoViewIfNeeded();
await page.screenshot({ path: path.join(screenshots, "explore_after_show_brush.png") });

await browser.close();
