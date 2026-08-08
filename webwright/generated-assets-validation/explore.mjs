import { chromium } from '@playwright/test'

const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1800 } })
  await page.goto('http://127.0.0.1:4175')
  console.log('title:', await page.title())
  console.log('url:', page.url())
  console.log('controls:', await page.locator('button, input').evaluateAll(items => items.map(item => ({ id: item.id, type: item.getAttribute('type'), text: item.textContent?.trim() })).filter(item => item.id)))
} finally {
  await browser.close()
}
