import asyncio
from pathlib import Path

from playwright.async_api import async_playwright


WORKSPACE = Path(__file__).parent
SCREENSHOTS = WORKSPACE / "screenshots"
SCREENSHOTS.mkdir(parents=True, exist_ok=True)


async def main() -> None:
    async with async_playwright() as playwright:
        browser = await playwright.firefox.launch(headless=True)
        page = await browser.new_page(viewport={"width": 1280, "height": 1800})
        await page.goto("https://kakushie-maker.netlify.app/", wait_until="domcontentloaded")
        await page.wait_for_timeout(1500)
        print("URL:", page.url)
        print("TITLE:", await page.title())
        print("ARIA:\n", await page.locator("body").aria_snapshot())
        await page.screenshot(path=str(SCREENSHOTS / "explore_1_home.png"))
        print("INPUTS:", await page.locator("input").count())
        print("BUTTONS:", await page.get_by_role("button").all_inner_texts())
        print("LINKS:", await page.get_by_role("link").all_inner_texts())
        await browser.close()


asyncio.run(main())
