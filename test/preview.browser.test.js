import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { resolve, extname } from 'node:path'
import { readFileSync } from 'node:fs'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'

const fixture = readFileSync(new URL('./fixtures/showcase.crv', import.meta.url), 'utf8')
const root = resolve(new URL('..', import.meta.url).pathname)
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }
const server = createServer((request, response) => {
  if (request.url === '/favicon.ico') { response.writeHead(204).end(); return }
  if (request.url === '/editor/figures/preview.png') {
    response.writeHead(200, { 'Content-Type': 'image/png' }).end(readFileSync(resolve(root, 'images/icon.png')))
    return
  }
  const path = resolve(root, `.${decodeURIComponent(new URL(request.url, 'http://localhost').pathname)}`)
  if (!path.startsWith(root + '/')) { response.writeHead(403).end(); return }
  try {
    const body = readFileSync(path)
    response.writeHead(200, { 'Content-Type': mime[extname(path)] || 'application/octet-stream' }).end(body)
  }
  catch { response.writeHead(404).end() }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const host = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || (!process.env.CI && existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined), headless: true })
try {
  for (const mode of ['dark', 'light']) {
    await test(`${mode} preview renders the showcase`, async () => {
      const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
      const errors = []
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
      page.on('pageerror', error => errors.push(error.message))
      page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`) })
      await page.addInitScript(({ text, dark }) => {
        document.addEventListener('DOMContentLoaded', () => {
          document.documentElement.classList.toggle('dark', dark)
          document.documentElement.style.cssText = dark
          ? '--orca-background:#171b20;--orca-foreground:#e8edf1;--orca-card:#242a30;--orca-border:#48525b;--orca-primary:#78bca9;--orca-muted-foreground:#abb4bd;'
          : '--orca-background:#ffffff;--orca-foreground:#182027;--orca-card:#f7f9fa;--orca-border:#cdd5da;--orca-primary:#276d5b;--orca-muted-foreground:#66747d;'
        })
        window.orca = {
          on() {},
          document: { onDidChange(cb) { setTimeout(() => cb({ version: 1, content: { kind: 'text', text } }), 50) } },
        }
      }, { text: fixture, dark: mode === 'dark' })
      await page.goto(`${host}/editor/preview.html`)
      await page.locator('.preview-mermaid svg').waitFor({ timeout: 15000 })
      await page.locator('.chart canvas').waitFor()
      await page.locator('.katex').first().waitFor()
      assert.equal(await page.locator('html').getAttribute('data-theme'), mode)
      assert.equal(await page.locator('#problems:not([hidden]), .preview-error, .preview-diagram-error').count(), 0)
      assert.ok(await page.locator('.preview-copy-code').count() >= 4)
      assert.deepEqual(errors, [])
      await page.close()
    })
  }
  await test('document classes and data attributes do not turn content into diagrams', async () => {
    const text = [
      '::: graph {.chart}', 'Kept text', ':::', '',
      '::: panel {.preview-mermaid}', 'Kept panel', ':::', '',
      '```js {.mermaid}', 'const kept = 1', '```', '',
      '```mermaid {#carve-mermaid-1}', 'graph TD', ' A-->B', '```', '',
      '```chart {data-source=survey}', '{"type":"bar","data":{"labels":["A"],"datasets":[{"data":[1]}]}}', '```',
    ].join('\n')
    const page = await browser.newPage()
    await page.addInitScript(text => {
      window.orca = {
        on(name, cb) { if (name === 'theme') window.changeTheme = cb },
        document: { onDidChange(cb) { setTimeout(() => cb({ version: 1, content: { kind: 'text', text } }), 50) } },
      }
    }, text)
    await page.goto(`${host}/editor/preview.html`)
    const check = async () => {
      await page.locator('#carve-mermaid-1 svg').waitFor({ timeout: 15000 })
      await page.locator('.chart[data-source=survey] canvas').waitFor({ timeout: 15000 })
      await page.locator('pre.mermaid code .hljs-keyword').waitFor({ timeout: 15000 })
      assert.equal(await page.locator('.graph.chart').innerText(), 'Kept text')
      assert.equal(await page.locator('.panel.preview-mermaid').innerText(), 'Kept panel')
      assert.equal(await page.locator('.preview-diagram-error').count(), 0)
    }
    await check()
    await page.evaluate(async () => {
      document.documentElement.classList.add('dark')
      await window.changeTheme()
    })
    await check()
    await page.close()
  })
} finally {
  await browser.close()
  server.close()
}
