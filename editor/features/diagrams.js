import { loadScript } from './load.js'

const mermaidCache = new Map()
// Classes and data attributes can come from the document, so they never identify a diagram or hold its state.
const mermaidStates = new WeakMap()
const chartSources = new WeakMap()
// Mermaid removes any element that already has its render id, so the id must not match one from the document.
const renderId = `carve-mermaid-${Math.random().toString(36).slice(2)}`
let sequence = 0
let mermaidQueue = Promise.resolve()
// The image role and label a failed diagram gave up, for a later render that succeeds.
const hiddenRoles = new WeakMap()
function failure(node, source, error) {
  // The generated image role would hide the message from screen readers.
  if (!hiddenRoles.has(node)) hiddenRoles.set(node, ['role', 'aria-label'].map(name => [name, node.getAttribute(name)]))
  node.removeAttribute('role')
  node.removeAttribute('aria-label')
  node.replaceChildren()
  const pre = document.createElement('pre')
  pre.textContent = source
  const message = document.createElement('small')
  message.className = 'preview-diagram-error'
  message.textContent = `Diagram error: ${error?.message ?? error}`
  node.append(pre, message)
}
function recovered(node) {
  for (const [name, value] of hiddenRoles.get(node) ?? []) if (value !== null) node.setAttribute(name, value)
  hiddenRoles.delete(node)
}
async function drawMermaids(divs, theme) {
  for (const div of divs) mermaidStates.get(div).theme = theme
  const current = div => div.isConnected && mermaidStates.get(div).theme === theme
  try {
    await loadScript('../vendor/mermaid/mermaid.min.js')
  } catch (error) {
    for (const div of divs) if (current(div)) failure(div, mermaidStates.get(div).source, error)
    return
  }
  const seen = new Map()
  for (const div of divs) {
    const { source } = mermaidStates.get(div)
    // Mermaid SVG ids must stay unique, so a repeated diagram gets its own cached render per occurrence.
    const occurrence = (seen.get(source) ?? 0) + 1
    seen.set(source, occurrence)
    if (!current(div)) continue
    const key = `${theme}:${occurrence}:${source}`
    try {
      let svg = mermaidCache.get(key)
      if (!svg) {
        const task = mermaidQueue.catch(() => {}).then(async () => {
          mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true, theme: theme === 'dark' ? 'dark' : 'default' })
          return (await mermaid.render(`${renderId}-${++sequence}`, source)).svg
        })
        mermaidQueue = task
        svg = await task
        if (mermaidCache.size >= 64) mermaidCache.delete(mermaidCache.keys().next().value)
        mermaidCache.set(key, svg)
      }
      if (current(div)) {
        div.innerHTML = svg
        recovered(div)
      }
    } catch (error) { if (current(div)) failure(div, source, error) }
  }
}
function destroyChart(div) {
  const canvas = div.querySelector('canvas')
  if (canvas) Chart.getChart(canvas)?.destroy()
}
// Every place Chart.js reads the colors of a dataset from. Settings for types and elements it does not draw are left out.
function colorScopes(set, { type: chartType, options }) {
  const type = set?.type || chartType
  const { datasetElementType, dataElementType } = Chart.defaults.datasets[type] ?? {}
  // With showLine a scatter chart also draws a line, which its defaults do not name.
  const lineElement = type === 'scatter' ? 'line' : datasetElementType
  return [set, options].flatMap(scope => [scope, scope?.datasets?.[type]])
    .flatMap(scope => [scope, scope?.elements?.[lineElement], scope?.elements?.[dataElementType]])
}
// Chart.js drops its palette once the theme sets default colors, so a chart that has several series or slices and
// no colors of its own asks for the palette.
function needsPalette(config) {
  const { type, data: { datasets }, options } = config
  const plugins = options?.plugins
  if (plugins === false || plugins?.colors === false) return false
  if (datasets.some(set => colorScopes(set, config).some(scope => scope?.borderColor || scope?.backgroundColor))) return false
  const sliced = [type, ...datasets.map(set => set?.type)].some(name => ['pie', 'doughnut', 'polarArea'].includes(name))
  return sliced ? datasets.every(set => Array.isArray(set?.data)) : datasets.length > 1
}
function withPalette(config) {
  const plugins = config.options?.plugins
  return { ...config, options: { ...config.options, plugins: { ...plugins, colors: { forceOverride: true, ...plugins?.colors } } } }
}
async function drawCharts(divs, theme) {
  try {
    await loadScript('../vendor/chart/chart.umd.js')
  } catch (error) {
    for (const div of divs) if (div.isConnected) failure(div, chartSources.get(div), error)
    return
  }
  const style = getComputedStyle(document.documentElement)
  Chart.defaults.color = style.getPropertyValue('--orca-foreground').trim() || (theme === 'dark' ? '#eee' : '#222')
  Chart.defaults.borderColor = style.getPropertyValue('--orca-border').trim() || (theme === 'dark' ? '#555' : '#ddd')
  Chart.defaults.backgroundColor = theme === 'dark' ? '#5da9d1' : '#367ca7'
  for (const div of divs) {
    if (!div.isConnected) continue
    const source = chartSources.get(div)
    destroyChart(div)
    try {
      const config = JSON.parse(source)
      if (!config?.data?.datasets?.length) throw new Error('The chart has no data.datasets to draw')
      const canvas = document.createElement('canvas')
      div.replaceChildren(canvas)
      new Chart(canvas, needsPalette(config) ? withPalette(config) : config)
      recovered(div)
    } catch (error) {
      destroyChart(div)
      failure(div, source, error)
    }
  }
}
export async function renderDiagrams(root, theme) {
  const mermaids = [...root.querySelectorAll('pre.mermaid:not(:has(> code)), pre > code.language-mermaid')].map(original => {
    const pre = original.localName === 'pre' ? original : original.parentElement
    const div = document.createElement('div')
    for (const { name, value } of pre.attributes) div.setAttribute(name, value)
    div.classList.add('preview-mermaid')
    mermaidStates.set(div, { source: original.textContent })
    div.textContent = original.textContent
    pre.replaceWith(div)
    return div
  })
  const charts = [...root.querySelectorAll('div.chart:has(> script[type="application/json"])')]
  for (const div of charts) chartSources.set(div, div.querySelector(':scope > script[type="application/json"]').textContent)
  await Promise.all([mermaids.length && drawMermaids(mermaids, theme), charts.length && drawCharts(charts, theme)])
}
export async function rethemeDiagrams(root, theme) {
  const mermaids = [...root.querySelectorAll('.preview-mermaid')].filter(div => mermaidStates.has(div))
  const charts = [...root.querySelectorAll('div.chart')].filter(div => chartSources.has(div))
  await Promise.all([mermaids.length && drawMermaids(mermaids, theme), charts.length && drawCharts(charts, theme)])
}
// A chart is blank when its opening animation starts and in a hidden tab, so an export jumps to the end of the
// animation, without a tooltip, and gives a hidden chart its default size. The returned function takes that size back;
// Chart.js would keep it when the tab opens.
export function finishCharts(root) {
  const hidden = []
  if (!globalThis.Chart) return () => {}
  for (const canvas of root.querySelectorAll('div.chart canvas')) {
    const chart = Chart.getChart(canvas)
    if (!chart) continue
    chart.stop()
    if (chart.tooltip?.getActiveElements().length) chart.tooltip.setActiveElements([], { x: 0, y: 0 })
    if (chart.getActiveElements().length) chart.setActiveElements([])
    if (!chart.width || !chart.height) {
      hidden.push(chart)
      chart.resize(600, 300)
    }
    chart.update('none')
    if (chart.tooltip) chart.tooltip.opacity = 0
    chart.draw()
  }
  return () => {
    for (const chart of hidden) {
      chart.stop()
      chart.resize(0, 0)
    }
  }
}
export function destroyCharts(root) {
  if (globalThis.Chart) for (const div of root.querySelectorAll('div.chart')) destroyChart(div)
}
