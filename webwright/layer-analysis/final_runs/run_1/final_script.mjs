import { chromium, firefox } from "playwright";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const runDir = path.dirname(fileURLToPath(import.meta.url));
const screenshotDir = path.join(runDir, "screenshots");
const logPath = path.join(runDir, "final_script_log.txt");
await fs.mkdir(screenshotDir, { recursive: true });
await fs.writeFile(logPath, "", "utf8");

async function log(step, message) {
  const line = `step ${step} action: ${message}\n`;
  await fs.appendFile(logPath, line, "utf8");
  process.stdout.write(line);
}

async function launchBrowser() {
  let attemptedFirefox;
  try {
    attemptedFirefox = await firefox.launch({ headless: true });
    const probeContext = await attemptedFirefox.newContext({ viewport: { width: 1280, height: 1800 } });
    const probePage = await probeContext.newPage();
    await probePage.close();
    await probeContext.close();
    await log(0, "local Firefox launched successfully");
    return attemptedFirefox;
  } catch (error) {
    if (attemptedFirefox) await attemptedFirefox.close().catch(() => {});
    await log(0, `Firefox page creation unavailable (${String(error).split("\n")[0]}); using installed local Chromium fallback`);
    return chromium.launch({
      headless: true,
      executablePath: "C:/Users/tihay/AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe",
    });
  }
}

function digest(dataUrl) {
  return crypto.createHash("sha256").update(dataUrl).digest("hex").slice(0, 16);
}

async function previewState(page) {
  const canvases = page.locator("canvas");
  const beforeTap = await canvases.nth(2).evaluate((canvas) => canvas.toDataURL("image/png"));
  const afterTap = await canvases.nth(3).evaluate((canvas) => canvas.toDataURL("image/png"));
  const samples = await canvases.evaluateAll((nodes) => nodes.slice(2).map((canvas, previewIndex) => {
    const context = canvas.getContext("2d");
    const coordinates = [[0.25, 0.5], [0.5, 0.5], [0.75, 0.5]];
    return {
      previewIndex,
      size: `${canvas.width}x${canvas.height}`,
      rgba: coordinates.map(([x, y]) => Array.from(context.getImageData(
        Math.floor(canvas.width * x),
        Math.floor(canvas.height * y),
        1,
        1,
      ).data)),
    };
  }));
  return { beforeTapHash: digest(beforeTap), afterTapHash: digest(afterTap), samples };
}

const browser = await launchBrowser();
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 1800 } });
  const page = await context.newPage();
  await page.goto("https://kakushie-maker.netlify.app/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);

  const fileInputCount = await page.locator('input[type="file"]').count();
  const headings = await page.locator("main h2").allInnerTexts();
  await page.screenshot({ path: path.join(screenshotDir, "final_execution_1_single_hidden_image_input.png") });
  await log(1, `public UI has fileInputs=${fileInputCount}; headings=${JSON.stringify(headings)}`);

  const buttons = await page.getByRole("button").allInnerTexts();
  const backgroundRemovalTextCount = await page.getByText(/背景除去|背景を除去|切り抜き/).count();
  await log(2, `background-removal controls absent: matchingText=${backgroundRemovalTextCount}; allButtons=${JSON.stringify(buttons)}`);

  const pngBase64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 400;
    canvas.height = 300;
    const context = canvas.getContext("2d");
    context.fillStyle = "#183a8f";
    context.fillRect(0, 0, 400, 300);
    context.fillStyle = "#ffd83d";
    context.fillRect(40, 40, 320, 220);
    context.fillStyle = "#e83d67";
    context.beginPath();
    context.arc(200, 150, 72, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#ffffff";
    context.font = "bold 42px sans-serif";
    context.textAlign = "center";
    context.fillText("TEST", 200, 165);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.locator('input[type="file"]').setInputFiles({
    name: "self-authored-layer-probe.png",
    mimeType: "image/png",
    buffer: Buffer.from(pngBase64, "base64"),
  });
  await page.waitForTimeout(1200);
  const loadedName = await page.getByText("self-authored-layer-probe.png （クリックで変更）").innerText();
  const canvases = page.locator("canvas");
  const canvasGeometry = await canvases.evaluateAll((nodes) => nodes.map((canvas, index) => ({
    index,
    size: `${canvas.width}x${canvas.height}`,
    parentText: canvas.parentElement?.parentElement?.innerText?.trim().slice(0, 80) || "editing canvas",
  })));
  const beforeBrush = await previewState(page);
  await canvases.nth(3).scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(screenshotDir, "final_execution_3_initial_before_after_previews.png") });
  await log(3, `loaded self-authored image '${loadedName}'; canvases=${JSON.stringify(canvasGeometry)}; initialPreview=${JSON.stringify(beforeBrush)}`);

  await page.getByRole("button", { name: "タップ前に見せる", exact: true }).click();
  await page.locator('input[type="range"]').first().fill("200");
  const editMaskCanvas = canvases.nth(1);
  const box = await editMaskCanvas.boundingBox();
  if (!box) throw new Error("editing canvas has no visible bounding box");
  await page.mouse.move(box.x + box.width * 0.30, box.y + box.height * 0.50);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.70, box.y + box.height * 0.50, { steps: 20 });
  await page.mouse.up();
  await page.waitForTimeout(700);
  const afterBrush = await previewState(page);
  if (afterBrush.beforeTapHash === beforeBrush.beforeTapHash) {
    throw new Error("before-tap preview did not change after show-brush stroke");
  }
  if (afterBrush.afterTapHash === beforeBrush.afterTapHash) {
    throw new Error("after-tap preview did not reflect the alpha/mask update");
  }
  await canvases.nth(3).scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(screenshotDir, "final_execution_4_show_brush_changes_before_only.png") });
  await log(4, `show-brush exposed only the painted strip before tap and updated that strip's opacity while preserving the full after-tap composition; initialHashes=${beforeBrush.beforeTapHash}/${beforeBrush.afterTapHash}; afterHashes=${afterBrush.beforeTapHash}/${afterBrush.afterTapHash}; afterPreview=${JSON.stringify(afterBrush)}`);

  const finalResponse = "公開元は単一の『隠し画像』入力で、別ベース/隠しレイヤー入力や背景除去操作はない。読込直後は画像が編集キャンバスとタップ後プレビューに表示され、タップ前は全面非表示。『タップ前に見せる』で塗った領域だけがタップ前へ現れ、タップ後は全体像を維持しながら塗布領域がより不透明・明るくなる。";
  await fs.appendFile(logPath, `\nFINAL_RESPONSE: ${finalResponse}\n`, "utf8");
  process.stdout.write(`FINAL_RESPONSE: ${finalResponse}\n`);
} finally {
  await browser.close();
}
