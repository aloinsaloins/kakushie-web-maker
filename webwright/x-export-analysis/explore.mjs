import { chromium } from '@playwright/test'
import { resolve } from 'node:path'

const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1800 } })
  await page.goto('https://kakushie-maker.netlify.app/')
  console.log('title:', await page.title())
  console.log('inputs-before:', await page.locator('input').evaluateAll(nodes => nodes.map(node => ({ id: node.id, type: node.type, value: node.value, accept: node.accept, name: node.name }))))
  const fileInput = page.locator('input[type=file]').first()
  await fileInput.setInputFiles(resolve('webwright/x-export-analysis/fixtures/controlled-quadrants.png'))
  await page.waitForTimeout(1500)
  console.log('buttons:', await page.locator('button').evaluateAll(nodes => nodes.map(node => ({ id: node.id, text: node.textContent?.trim(), disabled: node.disabled, className: node.className })).filter(item => item.text)))
  console.log('inputs-after:', await page.locator('input').evaluateAll(nodes => nodes.map(node => ({ id: node.id, type: node.type, value: node.value, checked: node.checked, name: node.name }))))
  console.log('selects:', await page.locator('select').evaluateAll(nodes => nodes.map(node => ({ id: node.id, value: node.value, html: node.innerText }))))
  console.log('canvases:', await page.locator('canvas').evaluateAll(nodes => nodes.map(node => ({ id: node.id, className: node.className, width: node.width, height: node.height, rect: node.getBoundingClientRect().toJSON() }))))
  await page.screenshot({ path: 'webwright/x-export-analysis/explore-after-upload.png' })
} finally {
  await browser.close()
}
