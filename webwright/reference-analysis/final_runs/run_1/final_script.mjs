import { chromium, firefox } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const runDir = path.dirname(fileURLToPath(import.meta.url));
const screenshots = path.join(runDir, "screenshots");
const logPath = path.join(runDir, "final_script_log.txt");
await fs.rm(screenshots, { recursive: true, force: true });
await fs.mkdir(screenshots, { recursive: true });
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
    const probe = await attemptedFirefox.newContext({ viewport: { width: 1280, height: 1800 } });
    const probePage = await probe.newPage();
    await probePage.close();
    await log(0, "local Firefox launched successfully");
    return attemptedFirefox;
  } catch (error) {
    if (attemptedFirefox) await attemptedFirefox.close().catch(() => {});
    const firstLine = String(error).split("\n")[0];
    await log(0, `Firefox page creation unavailable (${firstLine}); use installed local Chromium fallback for evidence capture`);
    return chromium.launch({
      headless: true,
      executablePath: "C:/Users/tihay/AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe",
    });
  }
}

const browser = await launchBrowser();
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 1800 } });
  const page = await context.newPage();
  await page.goto("https://kakushie-maker.netlify.app/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);

  const title = await page.title();
  const stepHeadings = await page.locator("main h2").allInnerTexts();
  await page.screenshot({
    path: path.join(screenshots, "final_execution_1_public_home_and_primary_flow.png"),
  });
  await log(1, `opened public UI '${title}'; visible headings include ${stepHeadings.join(" / ")}`);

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
  const loadedName = await page.getByText("webwright-self-authored-test.png （クリックで変更）").innerText();
  await page.screenshot({
    path: path.join(screenshots, "final_execution_2_self_authored_image_loaded.png"),
  });
  await log(2, `loaded only the in-memory self-authored PNG; UI confirmed '${loadedName}'`);

  const warning = page.getByRole("note");
  await warning.scrollIntoViewIfNeeded();
  const warningText = (await warning.innerText()).replace(/\s+/g, " ").trim();
  const format = await page.locator("select").last().inputValue();
  await page.screenshot({
    path: path.join(screenshots, "final_execution_3_preview_export_warning.png"),
  });
  await log(3, `observed preview/export UI without clicking download or external links; format=${format}; warning=${warningText}`);

  const finalResponse = "公開UIは『画像を選ぶ→隠し方を調整→プレビュー確認→書き出し』の4段階。JPEG/PNG/WebPは40MBまで。PNG8推奨。X投稿はPC版x.comを使い、スマホアプリではJPEG化で仕掛けが消える可能性、反映に1〜2分かかる場合がある。";
  await fs.appendFile(logPath, `\nFINAL_RESPONSE: ${finalResponse}\n`, "utf8");
  process.stdout.write(`FINAL_RESPONSE: ${finalResponse}\n`);
} finally {
  await browser.close();
}
