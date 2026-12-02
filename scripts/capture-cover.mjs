import { chromium } from 'playwright'
import { existsSync, readFileSync } from 'node:fs'

const text = readFileSync('test/fixtures/showcase.crv', 'utf8')
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined) })
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 })
  await page.addInitScript(text => {
    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.classList.add('dark')
      document.documentElement.style.cssText = '--orca-background:#171b20;--orca-foreground:#e8edf1;--orca-card:#242a30;--orca-border:#48525b;--orca-primary:#78bca9;--orca-muted-foreground:#abb4bd;'
    })
    window.orca = {
      on() {},
      document: { onDidChange(cb) { setTimeout(() => cb({ version: 1, content: { kind: 'text', text } }), 50) } },
    }
  }, text)
  await page.goto(`${process.env.COVER_URL}/editor/preview.html`)
  await page.locator('.preview-mermaid svg').waitFor({ timeout: 15000 })
  await page.locator('.chart canvas').waitFor()
  await page.locator('.katex').first().waitFor()
  await page.screenshot({ path: 'images/cover.png' })
} finally { await browser.close() }
