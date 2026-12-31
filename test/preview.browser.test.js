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
  const fence = (info, ...lines) => ['```' + info, ...lines, '```', ''].join('\n')
  const block = (info, ...lines) => [`::: ${info}`, ...lines, ':::', ''].join('\n')
  const chart = label => `{"type":"bar","data":{"labels":["${label}"],"datasets":[{"data":[1]}]},"options":{"animation":false}}`
  // Opens the preview on a document. The page gets show(text), changeTheme(dark) and the last export.
  async function open(text) {
    const page = await browser.newPage()
    const problems = []
    const requests = []
    page.on('pageerror', error => problems.push(error.message))
    page.on('request', request => { if (!request.url().startsWith(host) && !request.url().startsWith('data:')) requests.push(request.url()) })
    await page.addInitScript(text => {
      let change
      let theme
      window.orca = {
        on(name, cb) { if (name === 'theme') theme = cb },
        document: { onDidChange(cb) { change = cb; setTimeout(() => window.show(text), 50) } },
        files: { async saveAs({ data }) { window.exported = data; return { status: 'saved' } } },
      }
      window.show = text => change({ version: 1, content: { kind: 'text', text } })
      window.changeTheme = dark => { document.documentElement.classList.toggle('dark', dark); return theme() }
    }, text)
    await page.goto(`${host}/editor/preview.html`)
    await page.locator('#doc > *').first().waitFor()
    const exportHtml = async () => {
      await page.locator('body > #toolbar #export-html:enabled').click({ timeout: 15000 })
      await page.waitForFunction(() => window.exported)
      return page.evaluate(() => { const html = window.exported; window.exported = undefined; return html })
    }
    const search = async needle => {
      if (await page.locator('body > #find-bar').isHidden()) await page.keyboard.press('Control+f')
      await page.locator('#find-input').fill(needle)
      return page.locator('body > #find-bar output').textContent()
    }
    return { page, problems, requests, exportHtml, search }
  }

  await test('render notes count the diagnostics the engine left out', async () => {
    const { page } = await open('{{ ch.crv }}\n'.repeat(101))
    assert.equal(await page.locator('#problems-summary').textContent(), '200 render notes (2 more not listed)')
    await page.evaluate(() => window.show('{{ ch.crv }}'))
    await page.getByText('2 render notes', { exact: true }).waitFor()
    await page.close()
  })
  await test('document classes and data attributes do not turn content into diagrams', async () => {
    const { page, problems } = await open([
      block('graph {.chart}', 'Kept text'),
      block('panel {.preview-mermaid}', 'Kept panel'),
      fence('js {.mermaid}', 'const kept = 1'),
      fence('mermaid {#carve-mermaid-1 .wide data-kind=test aria-label="Sales"}', 'graph TD', ' A-->B'),
      fence('chart {data-source=survey}', chart('A')),
      fence('chart {#math-chart .math .display}', chart('B')),
    ].join('\n'))
    const check = async () => {
      await page.locator('#carve-mermaid-1.wide[data-kind=test][aria-label=Sales] svg').waitFor({ timeout: 15000 })
      await page.locator('.chart[data-source=survey] canvas').waitFor({ timeout: 15000 })
      await page.locator('#math-chart canvas').waitFor({ timeout: 15000 })
      await page.locator('pre.mermaid code .hljs-keyword').waitFor({ timeout: 15000 })
      assert.equal(await page.locator('.graph.chart').innerText(), 'Kept text')
      assert.equal(await page.locator('.panel').innerText(), 'Kept panel')
      assert.equal(await page.locator('.preview-diagram-error').count(), 0)
    }
    await check()
    await page.evaluate(() => Promise.all([window.changeTheme(true), window.changeTheme(false), window.changeTheme(true)]))
    await check()
    assert.deepEqual(problems, [])
    await page.close()
  })
  await test('a chart that fails leaves no instance behind', async () => {
    const { page } = await open(fence('chart', chart('A').replace('bar', 'noSuchType')))
    await page.locator('.preview-diagram-error').waitFor({ timeout: 15000 })
    await page.evaluate(() => window.changeTheme(true))
    assert.equal(await page.evaluate(() => Object.keys(Chart.instances).length), 0)
    await page.close()
  })
  await test('export contains the latest edit and its finished charts', async () => {
    const { page, exportHtml } = await open('= Old')
    const main = html => page.evaluate(html => new DOMParser().parseFromString(html, 'text/html').querySelector('main').innerHTML, html)
    const editAndExport = async text => {
      await page.locator('#export-html:enabled').waitFor()
      await page.evaluate(text => { window.show(text); document.getElementById('export-html').click() }, text)
      await page.waitForFunction(() => window.exported)
      return main(await page.evaluate(() => { const html = window.exported; window.exported = undefined; return html }))
    }
    assert.match(await editAndExport('= New'), /<h1>New<\/h1>/)
    await page.evaluate(() => {
      window.show('= Copied')
      navigator.clipboard.writeText = async text => { window.exported = text }
      document.getElementById('copy-html').click()
    })
    await page.waitForFunction(() => window.exported)
    assert.match(await page.evaluate(() => { const html = window.exported; window.exported = undefined; return html }), /<h1>Copied<\/h1>/)

    let release
    const held = new Promise(resolve => { release = resolve })
    await page.route('**/chart.umd.js', async route => { await held; await route.continue() })
    const animated = fence('chart', chart('A').replace(',"options":{"animation":false}', ''))
    await page.evaluate(text => window.show(text), animated)
    await page.locator('#doc .chart').waitFor({ state: 'attached' })
    await page.evaluate(text => { window.show('Other'); window.show(text); document.getElementById('export-html').click() }, animated)
    await page.waitForTimeout(300)
    assert.equal(await page.evaluate(() => window.exported), undefined)
    release()
    await page.waitForFunction(() => window.exported)
    const early = await page.evaluate(() => { const html = window.exported; window.exported = undefined; return html })
    await page.waitForTimeout(1500)
    const image = html => html.match(/<img src="(data:image[^"]+)"/)?.[1]
    assert.ok(image(early))
    assert.equal(image(early), image(await exportHtml()))
    await page.close()
  })
  await test('export draws the chart of a hidden tab and leaves a tooltip out', async () => {
    const text = [':::: tabs', '::: tab "One"', fence('chart', chart('A')), ':::', '::: tab "Two"', fence('chart', chart('B').replace(',"options":{"animation":false}', ',"options":{"plugins":{"tooltip":{"enabled":false,"position":"center"}}}')), ':::', '::::', ''].join('\n')
    const { page, exportHtml } = await open(text)
    await page.waitForFunction(() => window.Chart && Object.keys(Chart.instances).length === 2)
    const images = html => [...html.matchAll(/<img src="([^"]*)"/g)].map(match => match[1])
    // The click comes from the page, so the pointer stays on the chart.
    const exportTwice = async () => {
      await page.evaluate(() => {
        window.files = []
        window.orca.files.saveAs = async ({ data }) => { window.files.push(data); return { status: 'saved' } }
        for (let i = 0; i < 2; i++) document.getElementById('export-html').click()
      })
      await page.waitForFunction(() => window.files.length === 2, null, { timeout: 5000 })
      return page.evaluate(() => window.files)
    }
    const clean = images(await exportHtml())
    assert.equal(clean.length, 2)
    for (const image of clean) assert.match(image, /^data:image\/png/)
    const box = await page.locator('#doc canvas').first().boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.waitForFunction(() => Chart.getChart(document.querySelector('#doc canvas')).tooltip.opacity > 0)
    const twice = await exportTwice()
    for (const html of twice) assert.deepEqual(images(html), clean)
    const second = page.locator('.tabs > input').nth(1)
    await second.evaluate(input => { input.click() })
    await page.waitForFunction(() => { const canvas = document.querySelectorAll('#doc canvas')[1]; return canvas.clientWidth > 0 && canvas.clientWidth === canvas.parentElement.clientWidth })
    await page.close()
  })
  await test('a table chart is drawn and exported above its table, also in a hidden tab', async () => {
    const table = id => [`{#${id} chart=bar}`, '|= Quarter |= North |', '| Q1 | 120 |', '^ Sales', ''].join('\n')
    const { page, problems, exportHtml } = await open([table('sales'), ':::: tabs', '::: tab "One"', 'Text', ':::', '::: tab "Two"', table('hidden'), ':::', '::::', ''].join('\n'))
    await page.waitForFunction(() => window.Chart && Object.keys(Chart.instances).length === 2)
    await page.locator('figure#sales canvas').waitFor()
    assert.equal(await page.locator('figure#sales td').last().innerText(), '120')
    const figures = await page.evaluate(html => [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('figure.chart-figure')]
      .map(figure => [figure.id, figure.querySelector('img')?.src.slice(0, 15), figure.querySelectorAll('table').length]), await exportHtml())
    assert.deepEqual(figures, [['sales', 'data:image/png;', 1], ['hidden', 'data:image/png;', 1]])
    assert.deepEqual(problems, [])
    await page.close()
  })
  await test('series and slices without colors differ and authored colors stay', async () => {
    const table = (type, ...rows) => [`{chart=${type}}`, ...rows, ''].join('\n')
    const colored = '{"type":"bar","data":{"labels":["A"],"datasets":[{"data":[1],"backgroundColor":"#010203"},{"data":[2]}]}}'
    const { page, problems } = await open([
      table('line', '|= Q |= North |= South |', '| Q1 | 1 | 2 |', '| Q2 | 2 | 3 |'),
      table('pie', '|= Fruit |= Sold |', '| Apple | 1 |', '| Pear | 2 |'),
      table('bar', '|= Q |= North |', '| Q1 | 1 |'),
      fence('chart', colored),
    ].join('\n'))
    const colors = () => page.evaluate(() => [...document.querySelectorAll('#doc canvas')].map(canvas => {
      const chart = Chart.getChart(canvas)
      const elements = chart.getSortedVisibleDatasetMetas().flatMap(meta => meta.dataset ? [meta.dataset.options.borderColor] : meta.data.map(item => item.options.backgroundColor))
      return { elements, accent: Chart.defaults.backgroundColor }
    }))
    for (const dark of [false, true]) {
      await page.evaluate(dark => window.changeTheme(dark), dark)
      await page.waitForFunction(() => window.Chart && document.querySelectorAll('#doc canvas').length === 4 && Object.keys(Chart.instances).length === 4)
      await page.waitForTimeout(1200)
      const [line, pie, bar, authored] = await colors()
      assert.equal(new Set(line.elements).size, 2)
      assert.equal(new Set(pie.elements).size, 2)
      assert.deepEqual(bar.elements, [bar.accent])
      assert.deepEqual(authored.elements, ['#010203', authored.accent])
    }
    assert.deepEqual(problems, [])
    await page.close()
  })
  await test('the palette leaves chart settings of the author alone', async () => {
    const two = [{ data: [1, 2] }, { data: [2, 3] }]
    const config = (type, datasets, options) => fence('chart', JSON.stringify({ type, data: { labels: ['A', 'B'], datasets }, options: { animation: false, ...options } }))
    const { page, problems } = await open([
      config('bar', two, { datasets: { bar: { backgroundColor: '#010203' } } }),
      config('pie', [{ data: [1, 2] }], { datasets: { pie: { backgroundColor: ['#010203', '#040506'] } } }),
      config('bar', two, { plugins: false }),
      config('bar', two, { plugins: { colors: false } }),
      config('pie', [{ data: '12' }]),
      config(undefined, [{ type: 'pie', data: [1, 2] }]),
    ].join('\n'))
    await page.waitForFunction(() => window.Chart && Object.keys(Chart.instances).length === 6)
    const charts = await page.evaluate(() => [...document.querySelectorAll('#doc canvas')].map(canvas => {
      const chart = Chart.getChart(canvas)
      return { fills: chart.getSortedVisibleDatasetMetas().map(meta => meta.data.map(item => item.options.backgroundColor)), legend: Boolean(chart.legend) }
    }))
    const accent = await page.evaluate(() => Chart.defaults.backgroundColor)
    assert.deepEqual(charts[0].fills, [['#010203', '#010203'], ['#010203', '#010203']])
    assert.deepEqual(charts[1].fills, [['#010203', '#040506']])
    assert.equal(charts[2].legend, false)
    assert.deepEqual(charts[3].fills, [[accent, accent], [accent, accent]])
    assert.deepEqual(charts[4].fills, [[accent, accent]])
    assert.equal(new Set(charts[5].fills[0]).size, 2)
    assert.equal(await page.locator('.preview-diagram-error').count(), 0)
    assert.deepEqual(problems, [])
    await page.close()
  })
  await test('the palette leaves a color alone wherever Chart.js reads it', async () => {
    const color = '#010203'
    const places = {
      dataset: (type, element, colors) => ({ dataset: colors }),
      'dataset elements': (type, element, colors) => ({ dataset: { elements: { [element]: colors } } }),
      'dataset datasets': (type, element, colors) => ({ dataset: { datasets: { [type]: colors } } }),
      'dataset datasets elements': (type, element, colors) => ({ dataset: { datasets: { [type]: { elements: { [element]: colors } } } } }),
      options: (type, element, colors) => ({ options: colors }),
      'options.elements': (type, element, colors) => ({ options: { elements: { [element]: colors } } }),
      'options.datasets': (type, element, colors) => ({ options: { datasets: { [type]: colors } } }),
      'options.datasets elements': (type, element, colors) => ({ options: { datasets: { [type]: { elements: { [element]: colors } } } } }),
    }
    const cases = [['bar', 'bar'], ['line', 'line'], ['line', 'point'], ['radar', 'line'], ['scatter', 'point'], ['scatter', 'line'], ['bubble', 'point'], ['pie', 'arc'], ['doughnut', 'arc'], ['polarArea', 'arc']]
      .flatMap(([type, element]) => ['backgroundColor', 'borderColor'].flatMap(key => Object.keys(places).map(place => ({ type, element, key, place }))))
    const { page, problems } = await open(cases.map(({ type, element, key, place }) => {
      const { dataset, options } = places[place](type, element, { [key]: color })
      const showLine = type === 'scatter' && element === 'line' ? { showLine: true } : {}
      const datasets = [{ data: [1, 2], ...showLine, ...dataset }, { data: [2, 3], ...showLine, ...dataset }]
      return fence('chart', JSON.stringify({ type, data: { labels: ['A', 'B'], datasets }, options: { animation: false, ...options } }))
    }).join('\n'))
    await page.waitForFunction(count => window.Chart && Object.keys(Chart.instances).length === count, cases.length)
    const drawn = await page.evaluate(cases => [...document.querySelectorAll('#doc canvas')].map((canvas, index) => {
      const { element, key } = cases[index]
      const metas = Chart.getChart(canvas).getSortedVisibleDatasetMetas()
      const items = metas.flatMap(meta => element === 'line' ? [meta.dataset] : meta.data)
      const other = key === 'borderColor' ? 'backgroundColor' : 'borderColor'
      // An arc has a border color of its own, so only its fill can show a palette color.
      const untouched = items.every(item => (element === 'arc' && other === 'borderColor') || item.options[other] === Chart.defaults[other])
      return { colors: [...new Set(items.map(item => item.options[key]))], untouched }
    }), cases)
    assert.deepEqual(drawn.map((result, index) => ({ ...cases[index], ...result })), cases.map(item => ({ ...item, colors: [color], untouched: true })))
    assert.equal(await page.locator('.preview-diagram-error').count(), 0)
    assert.deepEqual(problems, [])
    await page.close()
  })
  await test('colors for chart types and elements that are not drawn keep the palette', async () => {
    const colors = { backgroundColor: '#010203', borderColor: '#010203' }
    const config = (options, dataset, second) => fence('chart', JSON.stringify({ type: 'bar', data: { labels: ['A'], datasets: [{ data: [1], ...dataset }, { data: [2], ...second }] }, options: { animation: false, ...options } }))
    const { page, problems } = await open([
      config({ datasets: { line: colors } }),
      config({ datasets: { line: { elements: { point: colors } } } }),
      config({ datasets: { bar: { elements: { line: colors } } } }),
      config({ elements: { line: colors } }),
      config({}, { elements: { line: colors } }),
      config({ datasets: { line: { elements: { point: colors } } } }, {}, { type: 'line' }),
    ].join('\n'))
    await page.waitForFunction(() => window.Chart && Object.keys(Chart.instances).length === 6)
    const fills = await page.evaluate(() => [...document.querySelectorAll('#doc canvas')].map(canvas => {
      const chart = Chart.getChart(canvas)
      return chart.data.datasets.map((_, index) => chart.getDatasetMeta(index).data[0].options.backgroundColor)
    }))
    const accent = await page.evaluate(() => Chart.defaults.backgroundColor)
    for (const [first, second] of fills.slice(0, 5)) {
      assert.notEqual(first, second)
      assert.ok(![first, second].includes(accent))
    }
    // The line dataset of a mixed chart does draw points.
    assert.deepEqual(fills[5], [accent, '#010203'])
    assert.deepEqual(problems, [])
    await page.close()
  })
  await test('export does not wait for a replaced document', async () => {
    const { page, exportHtml } = await open('Start')
    await page.route('**/chart.umd.js', () => {})
    await page.evaluate(text => window.show(text), fence('chart', chart('A')))
    await page.locator('#doc .chart').waitFor({ state: 'attached' })
    await page.locator('#export-html').click()
    await page.evaluate(() => window.show('= Plain'))
    await page.waitForFunction(() => window.exported)
    assert.match(await page.evaluate(() => { const html = window.exported; window.exported = undefined; return html }), /<h1>Plain<\/h1>/)
    assert.match(await exportHtml(), /<h1>Plain<\/h1>/)
    await page.close()
  })
  await test('export keeps a diagram node that shares the class of the empty hint', async () => {
    const { page, exportHtml } = await open(fence('mermaid', 'graph LR', ' A[First]:::preview-empty --> B[Second]'))
    await page.locator('.preview-mermaid svg').waitFor()
    assert.match(await exportHtml(), /First/)
    await page.close()
  })
  await test('an export fails at once while a failed render leaves an unfinished chart in place', async () => {
    const { page } = await open('Start')
    await page.route('**/chart.umd.js', () => {})
    await page.evaluate(text => window.show(text), fence('chart', chart('A')))
    await page.locator('#doc .chart').waitFor({ state: 'attached' })
    await page.evaluate(() => { window.carveOrca = { renderPreview() { throw new Error('broken') } }; window.show('= New') })
    await page.locator('.preview-error').waitFor()
    await page.locator('#export-html').click()
    await page.getByText('Export failed').waitFor()
    await page.close()
  })
  await test('a failed render does not survive an undo or reach an export', async () => {
    const { page, exportHtml } = await open('= Good')
    await page.locator('#export-html:enabled').waitFor()
    await page.evaluate(() => {
      window.engine = window.carveOrca
      window.carveOrca = { renderPreview() { throw new Error('broken') } }
      window.show('= New')
    })
    await page.locator('.preview-error').waitFor()
    await page.locator('#export-html').click()
    await page.getByText('Export failed').waitFor()
    assert.equal(await page.evaluate(() => window.exported), undefined)
    await page.evaluate(() => { window.carveOrca = window.engine; window.show('= Good') })
    assert.match(await exportHtml(), /<h1>Good<\/h1>/)
    assert.equal(await page.locator('.preview-error').count(), 0)
    await page.close()
  })
  await test('an export after a failed style load tries again', async () => {
    const { page, exportHtml } = await open('= Title')
    await page.route('**/*.css', route => route.abort())
    await page.reload()
    const failed = page.locator('#export-html:enabled[title="Styles could not be loaded"]')
    await failed.waitFor({ timeout: 5000 })
    await failed.click()
    await page.getByText('Export failed').waitFor()
    assert.equal(await page.evaluate(() => window.exported), undefined)
    await page.unroute('**/*.css')
    await page.route('**/preview.css', route => route.fulfill({ status: 503, body: 'Unavailable' }))
    await failed.click()
    await page.waitForTimeout(200)
    assert.equal(await failed.count(), 1)
    assert.equal(await page.evaluate(() => window.exported), undefined)
    await page.unroute('**/preview.css')
    const html = await exportHtml()
    assert.match(html, /<h1>Title<\/h1>/)
    assert.match(html, /\.carve-doc \{/)
    assert.equal(await page.locator('#toolbar [title="Styles could not be loaded"]').count(), 0)
    await page.close()
  })
  await test('export keeps the hint for an empty document out', async () => {
    const { page, exportHtml } = await open('')
    await page.locator('.preview-empty').waitFor()
    assert.match(await exportHtml(), /<main class="carve carve-doc"><\/main>/)
    await page.evaluate(() => window.show(' \t\n'))
    assert.match(await exportHtml(), /<main class="carve carve-doc"><\/main>/)
    assert.equal(await page.locator('.preview-empty').count(), 1)
    await page.evaluate(() => window.show('\u00a0'))
    assert.match(await exportHtml(), /<main class="carve carve-doc"><p>&nbsp;<\/p><\/main>/)
    assert.equal(await page.locator('.preview-empty').count(), 0)
    await page.close()
  })
  await test('math classes on document blocks leave them alone', async () => {
    const { page, problems } = await open([
      block('panel {.math .inline}', '= Title', '', '*bold*'),
      fence('js {.math .display}', 'const x = 1 <1>') + '<1> One\n',
      fence('js', 'const y = 2'),
      fence('math', 'x^2'),
      'And $`a`',
    ].join('\n'))
    await page.locator('.katex').nth(1).waitFor()
    await page.locator('.preview-copy-code').nth(1).waitFor({ state: 'attached' })
    assert.equal(await page.locator('.katex').count(), 2)
    assert.equal(await page.locator('.panel h1').count(), 1)
    assert.equal(await page.locator('.panel strong').innerText(), 'bold')
    assert.equal(await page.locator('pre .callout').count(), 1)
    assert.equal(await page.locator('pre .hljs-keyword').count(), 2)
    assert.deepEqual(problems, [])
    await page.close()
  })
  await test('names of preview controls stay usable in documents', async () => {
    const { page, exportHtml, search } = await open([
      block('panel {.preview-heading-link}', 'First'),
      block('panel {.preview-code-bar}', 'Second'),
      block('panel {.preview-find-match}', '*bold* [link](#copy-html)'),
      block('panel {.preview-code}', '', fence('js', 'const x = 1')),
      block('panel {.diff}', '', fence('js', 'const z = 1')),
      block('panel {.katex}', 'Needle'),
      block('panel {.preview-card}', 'Card'),
      ...['toolbar', 'find-bar', 'outline-list', 'problems', 'copy-html'].map(id => block(`panel {#${id}}`, `Text ${id}`)),
      fence('chart {#a .preview-heading-link}', chart('A')),
      fence('chart {#b}', chart('B').replace('[1]', '[1,5,9]').replace('["B"]', '["B","C","D"]')),
    ].join('\n'))
    await page.locator('.preview-copy-code').nth(1).waitFor({ state: 'attached' })
    await page.locator('#b canvas').waitFor({ timeout: 15000 })
    assert.equal(await page.locator('.preview-copy-code').count(), 2)
    assert.equal(await page.locator('pre .hljs-keyword').count(), 2)
    const styles = await page.locator('#doc .panel').evaluateAll(all => all.map(el => { const s = getComputedStyle(el); return `${s.position} ${s.opacity}` }))
    assert.deepEqual([...new Set(styles)], ['static 1'])
    assert.equal(await page.locator('.panel.preview-card').count(), 1)
    const target = await page.evaluate(() => {
      let seen
      Element.prototype.scrollIntoView = function () { seen = this }
      document.querySelector('#doc a[href="#copy-html"]').click()
      return seen.className
    })
    assert.equal(target, 'panel')
    const drawn = await page.locator('#b canvas').evaluate(canvas => canvas.toDataURL('image/png'))
    const html = await exportHtml()
    const doc = await page.evaluate(html => {
      const parsed = new DOMParser().parseFromString(html, 'text/html')
      return { text: parsed.querySelector('main').textContent, strong: parsed.querySelectorAll('.panel strong').length, link: parsed.querySelectorAll('.panel a').length, image: parsed.querySelector('#b img').src, images: parsed.querySelectorAll('.chart img').length }
    }, html)
    for (const text of ['First', 'Second', 'bold', 'Needle']) assert.ok(doc.text.includes(text), text)
    assert.deepEqual([doc.strong, doc.link, doc.images], [1, 1, 2])
    assert.equal(doc.image, drawn)
    assert.equal(await search('Second'), '1 of 1')
    assert.equal(await search('Needle'), '1 of 1')
    await page.close()
  })
  await test('an invalid Mermaid diagram leaves nothing behind once it is corrected', async () => {
    const { page } = await open(fence('mermaid', 'not a diagram'))
    await page.locator('.preview-diagram-error').waitFor({ timeout: 15000 })
    const outside = () => page.locator('body > :not(#toolbar, #find-bar, #doc, #problems, script)').count()
    assert.equal(await outside(), 0)
    await page.evaluate(text => window.show(text), `= Recovered\n\n${fence('mermaid', 'graph TD', ' A-->B')}`)
    await page.locator('.preview-mermaid svg').waitFor()
    assert.equal(await page.locator('.preview-diagram-error').count(), 0)
    assert.equal(await outside(), 0)
    await page.close()
  })
  await test('a library that failed to load is loaded again by the next render', async () => {
    const { page } = await open('Start')
    await page.route('**/vendor/**', route => route.abort())
    const text = [fence('js', 'const x = 1'), '$`a`', '', fence('mermaid', 'graph TD', ' A-->B'), fence('chart', chart('A'))].join('\n')
    await page.evaluate(text => window.show(text), text)
    await page.locator('.preview-diagram-error').nth(1).waitFor()
    const roles = () => page.locator('.preview-mermaid, .chart').evaluateAll(all => all.map(el => el.getAttribute('role')))
    assert.deepEqual(await roles(), [null, null])
    await page.unroute('**/vendor/**')
    await page.evaluate(() => window.changeTheme(true))
    assert.equal(await page.locator('.preview-diagram-error').count(), 0)
    assert.deepEqual(await roles(), ['img', 'img'])
    await page.evaluate(text => window.show(text), `${text}\nEdited`)
    await page.locator('pre .hljs-keyword').waitFor()
    await page.locator('.katex').waitFor()
    await page.locator('.preview-mermaid svg').waitFor()
    await page.locator('.chart canvas').waitFor()
    assert.equal(await page.locator('.preview-diagram-error').count(), 0)
    assert.equal(await page.locator('head script[src*=mermaid]').count(), 1)
    await page.close()
  })
  await test('outline, find, links and export follow tabs', async () => {
    const text = [
      '= Heading', '', '== Part', '', '[Go](#Hey)', '',
      ':::: tabs', '::: tab "One"', 'First', ':::', '::: tab "Two"', '= Hey', '', 'Hidden', ':::', '::::', '',
    ].join('\n')
    const { page, exportHtml, search } = await open(text)
    await page.locator('.tabs').waitFor()
    const selected = () => page.locator('.tabs > input').evaluateAll(all => all.findIndex(input => input.checked))
    const selectFirst = () => page.locator('.tabs > input').first().evaluate(input => { input.checked = true })
    assert.deepEqual(await page.locator('.preview-outline-item').evaluateAll(all => all.map(el => el.textContent)), ['Heading', 'Part', 'Hey'])
    assert.equal(await page.locator('.preview-heading-link').count(), 3)
    await page.locator('.preview-outline-item').nth(2).evaluate(el => el.click())
    assert.equal(await selected(), 1)
    await selectFirst()
    await page.locator('#doc a[href="#Hey"]').click()
    assert.equal(await selected(), 1)
    await selectFirst()
    assert.equal(await search('Hidden'), '1 of 1')
    assert.equal(await selected(), 1)
    const html = await exportHtml()
    assert.deepEqual(await page.evaluate(html => [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('.tabs > input')].map(input => input.checked), html), [false, true])
    assert.equal(await page.locator('#export-html').textContent(), 'Exported')
    const other = text.slice(text.indexOf('::::')).replace('tabs', 'tabs {#other}').replace('Hey', 'More')
    await page.evaluate(text => window.show(text), `${other}\n${text}\nNew\n`)
    await page.getByText('New', { exact: true }).waitFor()
    const checked = id => page.locator(`.tabs${id} > input`).evaluateAll(all => all.map(input => input.checked))
    assert.deepEqual(await checked('#other'), [true, false])
    assert.deepEqual(await checked(':not(#other)'), [false, true])
    await page.locator('#other > input').nth(1).evaluate(input => { input.checked = true })
    const reordered = [':::: tabs {#other}', '::: tab "Two"', 'B', ':::', '::: tab "Three"', 'C', ':::', '::: tab "One"', 'A', ':::', '::::'].join('\n')
    await page.evaluate(text => window.show(text), reordered)
    await page.getByText('Three').waitFor()
    assert.deepEqual(await checked('#other'), [true, false, false])
    const pair = second => [':::: tabs {#other}', '::: tab "Same"', 'A', ':::', `::: tab "${second}"`, 'B', ':::', '::::'].join('\n')
    await page.evaluate(text => window.show(text), pair('Same'))
    await page.waitForFunction(() => document.querySelectorAll('#other > input').length === 2)
    await page.locator('#other > input').nth(1).evaluate(input => { input.checked = true })
    await page.evaluate(text => window.show(text), pair('Renamed'))
    await page.getByText('Renamed').waitFor()
    assert.deepEqual(await checked('#other'), [false, true])
    await page.close()
  })
  await test('find matches text across formatting and highlighting but not across blocks', async () => {
    const text = ['See *bold* text', '', 'The [answer]{.spoiler .spoiler-revealed} is here', '', '- *One*', '- Two', '', 'a $`x`$ b', '', fence('js', 'const x = 1', 'const xy = 2')].join('\n')
    const { page, exportHtml, search } = await open(text)
    await page.locator('pre .hljs-keyword').nth(1).waitFor()
    await page.locator('.katex').waitFor()
    const before = await page.locator('#doc').innerHTML()
    const found = () => page.locator('.preview-find-match.active').evaluateAll(all => all.map(mark => mark.textContent))
    assert.equal(await search('see bold t'), '1 of 1')
    assert.deepEqual(await found(), ['See ', 'bold', ' t'])
    assert.equal(await search('bold'), '1 of 1')
    assert.equal(await search('const x'), '1 of 2')
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('#find-bar output').textContent(), '2 of 2')
    assert.equal((await found()).join(''), 'const x')
    assert.match(await exportHtml(), /<strong>bold<\/strong>/)
    assert.equal(await search('OneTwo'), '0 results')
    assert.equal(await search('the answer is'), '1 of 1')
    await page.locator('#find-input').fill('')
    assert.equal(await page.locator('#doc').innerHTML(), before)
    await page.close()
  })
  await test('find moves no text and keeps footnote numbers apart', async () => {
    const { page, search } = await open('Page 12[^p] shows *some* text.\n\n[^p]: Note.\n')
    const width = () => page.evaluate(() => { const range = document.createRange(); range.selectNodeContents(document.querySelector('#doc p')); return range.getBoundingClientRect().width })
    const before = await width()
    assert.equal(await search('page 121'), '0 results')
    assert.equal(await search('shows some text'), '1 of 1')
    assert.ok(Math.abs(await width() - before) < 1)
    // A hit keeps the colors that the theme gives every mark.
    const [hit, plain] = await page.evaluate(() => {
      const mark = document.querySelector('#doc').appendChild(document.createElement('mark'))
      return [document.querySelector('.preview-find-match'), mark].map(node => { const { color, backgroundColor } = getComputedStyle(node); return { color, backgroundColor } })
    })
    assert.deepEqual(hit, plain)
    await page.close()
  })
  await test('a hit across formatting is drawn as one box', async () => {
    const { page, search } = await open('See *bold* text and `some code` here, bold.\n')
    const right = () => page.evaluate(() => { const range = document.createRange(); range.selectNodeContents(document.querySelector('#doc p')); return range.getBoundingClientRect().right })
    const before = await right()
    const edges = () => page.locator('.preview-find-match.active').evaluateAll(all => all.map(mark => {
      const style = getComputedStyle(mark)
      if (style.outlineStyle !== 'none') return '2 2 2 2'
      const shadows = [...style.boxShadow.matchAll(/(-?\d+)px (-?\d+)px 0px 0px/g)].map(([, x, y]) => [Number(x), Number(y)])
      return [shadows.some(([, y]) => y < 0), shadows.some(([x]) => x > 0), shadows.some(([, y]) => y > 0), shadows.some(([x]) => x < 0)].map(edge => edge ? 2 : 0).join(' ')
    }))
    const gaps = () => page.locator('.preview-find-match.active').evaluateAll(all => all.slice(1).map((mark, i) => Math.abs(mark.getBoundingClientRect().left - all[i].getBoundingClientRect().right)))
    assert.equal(await search('see bold t'), '1 of 1')
    assert.deepEqual(await edges(), ['2 0 2 2', '2 0 2 0', '2 2 2 0'])
    assert.equal(await search('and some code here'), '1 of 1')
    assert.deepEqual(await edges(), ['2 0 2 2', '2 0 2 0', '2 2 2 0'])
    for (const gap of await gaps()) assert.ok(gap < 0.1, `gap of ${gap}px`)
    assert.ok(Math.abs(await right() - before) < 0.1)
    assert.equal(await search('here'), '1 of 1')
    assert.deepEqual(await edges(), ['2 2 2 2'])
    await page.evaluate(() => window.show('{dir=rtl}\nאב *גד* הו'))
    await page.locator('#doc p[dir=rtl]').waitFor()
    assert.equal(await search('אב גד הו'), '1 of 1')
    assert.deepEqual(await edges(), ['2 2 2 0', '2 0 2 0', '2 0 2 2'])
    await page.close()
  })
  await test('a hit across padded formatting has no gaps and moves no text at any zoom', async () => {
    const { page, search } = await open('See {=marked=} text, {=one *two* three=} and {#a note#} here.\n')
    const session = await page.context().newCDPSession(page)
    const width = () => page.evaluate(() => { const range = document.createRange(); range.selectNodeContents(document.querySelector('#doc p')); return range.getBoundingClientRect().right })
    for (const deviceScaleFactor of [1, 1.25, 0.9]) {
      await session.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor, mobile: false })
      await search('')
      const before = await width()
      for (const needle of ['see marked text', 'text, one two three and', 'and a note here']) {
        assert.equal(await search(needle), '1 of 1', needle)
        const gaps = await page.locator('.preview-find-match.active').evaluateAll(all => all.slice(1).map((mark, i) => Math.abs(mark.getBoundingClientRect().left - all[i].getBoundingClientRect().right)))
        assert.ok(gaps.length > 1 && gaps.every(gap => gap < 0.1), `${needle} at ${deviceScaleFactor}: gaps of ${gaps} px`)
        assert.ok(Math.abs(await width() - before) < 0.1, `${needle} at ${deviceScaleFactor}`)
      }
    }
    await page.close()
  })
  await test('find reads a line break in the source as a space outside code', async () => {
    const { page, search } = await open(['One two', 'three *four', 'five* six', '', '> quoted', '> text', '', '- first', '- second', '', 'hard\\', 'break', '', fence('js', 'let a', 'let b')].join('\n'))
    await page.locator('pre .hljs-keyword').nth(1).waitFor()
    const before = await page.locator('#doc').innerHTML()
    assert.equal(await search('two three four five six'), '1 of 1')
    assert.equal(await search('quoted text'), '1 of 1')
    for (const apart of ['six quoted', 'first second', 'hard break', 'a let']) assert.equal(await search(apart), '0 results', apart)
    await search(' ')
    assert.equal(await page.locator('#doc > .preview-find-match').count(), 0)
    await page.locator('#find-input').fill('')
    assert.equal(await page.locator('#doc').innerHTML(), before)
    await page.close()
  })
  await test('find keeps callout badges apart from the code', async () => {
    const { page, search } = await open(`${fence('js', 'const x = 2 <1>')}\n<1> Step\n`)
    await page.locator('pre .hljs-keyword').waitFor()
    assert.equal(await page.locator('pre .callout').count(), 1)
    assert.equal(await search('21'), '0 results')
    assert.equal(await search('x = 2'), '1 of 1')
    await page.close()
  })
  await test('callout markers return to their lines in one pass over the code', async () => {
    const { page } = await open('Start')
    const visits = async count => {
      const code = Array.from({ length: count }, (_, i) => `const myVar${i} = ${i} <${i + 1}>`)
      const steps = code.map((_, i) => `<${i + 1}> Step ${i}`)
      await page.evaluate(text => {
        const next = window.nextNode ??= TreeWalker.prototype.nextNode
        window.visits = 0
        TreeWalker.prototype.nextNode = function () { window.visits++; return next.call(this) }
        window.show(text)
      }, `${fence('js', 'let first', ...code, '', 'let last <1>')}\n${steps.join('\n')}\n`)
      await page.waitForFunction(count => document.querySelectorAll('#doc .preview-code pre .callout').length === count + 1, count)
      const lines = await page.locator('#doc pre code').evaluate(node => node.textContent.split('\n'))
      assert.equal(lines[count], `const myVar${count - 1} = ${count - 1}${count}`)
      assert.equal(lines[count + 2], 'let last1')
      return page.evaluate(() => window.visits)
    }
    const small = await visits(50)
    assert.ok(await visits(200) < small * 6)
    await page.close()
  })
  await test('find follows a diagram that a theme change redraws', async () => {
    const { page, search } = await open(fence('chart', '{}'))
    await page.locator('.preview-diagram-error').waitFor({ timeout: 15000 })
    assert.equal(await search('datasets'), '1 of 1')
    await page.evaluate(() => window.changeTheme(true))
    assert.equal(await page.locator('.preview-find-match').count(), 1)
    await page.close()
  })
  await test('an edited tab selection applies unless the reader picked another tab', async () => {
    const tabs = (selected, end = '') => [':::: tabs', ...['One', 'Two', 'Three'].flatMap(name =>
      [`::: tab "${name}"${name === selected ? ' {selected}' : ''}`, `Text ${name}`, ':::']), '::::', '', end].join('\n')
    const { page, exportHtml } = await open(tabs())
    let edits = 0
    const edit = async selected => {
      const end = `Edit ${++edits}`
      await page.evaluate(text => window.show(text), tabs(selected, end))
      await page.getByText(end, { exact: true }).waitFor()
      return page.locator('.tabs > input').evaluateAll(all => all.findIndex(input => input.checked))
    }
    const pick = index => page.locator('.tabs > input').nth(index).evaluate(input => { input.checked = true })
    assert.equal(await edit('Two'), 1)
    assert.match(await exportHtml(), /id="tabs-1-1" checked/)
    await pick(2)
    assert.equal(await edit('Two'), 2)
    assert.equal(await edit('Two'), 2)
    assert.equal(await edit('One'), 0)
    await pick(1)
    assert.equal(await edit('Three'), 2)
    await page.close()
  })
  await test('internal links reach ids with a percent sign', async () => {
    const { page } = await open('::: toc\n:::\n\n{id="100%"}\n= Hi\n\n{id="a b"}\n== Space\n\n[Go](#a%20b)\n')
    const target = href => page.evaluate(href => {
      let seen
      Element.prototype.scrollIntoView = function () { seen = this.id }
      document.querySelector(`#doc a[href="${href}"]`).click()
      return seen
    }, href)
    assert.equal(await target('#100%'), '100%')
    assert.equal(await target('#a%20b'), 'a b')
    await page.close()
  })
  await test('export keeps diagram nodes that share a class with preview markup', async () => {
    const { page, exportHtml } = await open(fence('mermaid', 'graph LR', ' A[First]:::preview-image-placeholder --> B[Second]:::preview-unavailable-link'))
    await page.locator('.preview-mermaid svg').waitFor({ timeout: 15000 })
    const html = await exportHtml()
    assert.match(html.slice(html.indexOf('<body>')), /First[^]*Second/)
    assert.doesNotMatch(html, /title="undefined"/)
    await page.close()
  })
  await test('the outline leaves footnote numbers out', async () => {
    const { page } = await open('= Title[^a]\n\n[^a]: Note\n')
    assert.equal(await page.locator('.preview-outline-item').textContent(), 'Title')
    await page.evaluate(() => window.show('= [^a]\n\n[^a]: Note\n'))
    await page.waitForFunction(() => document.querySelector('.preview-outline-item')?.textContent === '1')
    await page.close()
  })
  await test('image placeholders keep the id and load nothing', async () => {
    const { page, requests } = await open('![Foo](https://example.com/a.png){#abc .wide}\n\n![Bar](b.png){srcset="https://example.com/b.png 1x"}\n')
    await page.locator('#abc.wide.preview-image-placeholder').waitFor()
    await page.waitForTimeout(300)
    assert.deepEqual(requests, [])
    await page.close()
  })
  await test('export keeps images and relative links as the document wrote them', async () => {
    const { page, problems, requests, exportHtml, search } = await open([
      '![Local](img/a.png "Img title"){#pic .wide}', '![Remote](https://example.com/a.png)', '[![In link](b.png)](c.md)',
      '[Titled](b.md "My title") [Plain](c.md){.mine} [Web](https://example.com "T")', '```js\nconst a = 1\n```\n',
    ].join('\n\n'))
    await page.locator('.preview-code').waitFor()
    assert.equal(await search('Local'), '1 of 1')
    const html = await exportHtml()
    const body = html.slice(html.indexOf('<body>'))
    assert.match(body, /<img(?=[^>]* src="img\/a\.png")(?=[^>]* alt="Local")(?=[^>]* title="Img title")(?=[^>]* id="pic")(?=[^>]* class="wide")[^>]*>/)
    assert.match(body, /<img(?=[^>]* src="https:\/\/example\.com\/a\.png")[^>]*>/)
    assert.match(body, /<a href="c\.md"><img [^>]*><\/a>/)
    assert.match(body, /<a href="b\.md" title="My title">/)
    assert.match(body, /<a href="c\.md" class="mine">/)
    assert.match(body, /<a href="https:\/\/example\.com" title="T">/)
    assert.doesNotMatch(body, /preview-image-placeholder|preview-unavailable-link|data-raw-code|from the preview|in the preview/)
    assert.equal(await page.locator('.preview-image-placeholder').count(), 3)
    assert.deepEqual(requests, [])
    assert.deepEqual(problems, [])
    await page.close()
  })
} finally {
  await browser.close()
  server.close()
}
