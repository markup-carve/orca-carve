let mermaidLoading
let chartLoading
const mermaidCache = new Map()
// Classes and data attributes can come from the document, so they never identify a diagram or hold its state.
const mermaidSources = new WeakMap()
const chartSources = new WeakMap()
// Mermaid removes any element that already has its render id, so the id must not match one from the document.
const renderId = `carve-mermaid-${Math.random().toString(36).slice(2)}`
let sequence = 0
let mermaidQueue = Promise.resolve()
function load(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.onload = resolve
    script.onerror = () => reject(new Error(`Could not load ${src}`))
    document.head.append(script)
  })
}
function failure(node, source, error) {
  node.replaceChildren()
  const pre = document.createElement('pre')
  pre.textContent = source
  const message = document.createElement('small')
  message.className = 'preview-diagram-error'
  message.textContent = `Diagram error: ${error?.message ?? error}`
  node.append(pre, message)
}
export async function renderDiagrams(root, theme, { mermaidEnabled = true, chartsEnabled = true } = {}) {
  const mermaids = mermaidEnabled ? [...root.querySelectorAll('pre.mermaid:not(:has(> code)), pre > code.language-mermaid')] : []
  if (mermaids.length) {
    try {
      mermaidLoading ??= load('../vendor/mermaid/mermaid.min.js')
      await mermaidLoading
      const seen = new Map()
      for (const original of mermaids) {
        const pre = original.tagName === 'PRE' ? original : original.parentElement
        if (!pre.isConnected) continue
        const source = original.textContent
        const div = document.createElement('div')
        div.className = 'preview-mermaid'
        if (pre.id) div.id = pre.id
        mermaidSources.set(div, source)
        pre.replaceWith(div)
        // Mermaid SVG ids must stay unique, so a repeated diagram gets its own cached render per occurrence.
        const occurrence = (seen.get(source) ?? 0) + 1
        seen.set(source, occurrence)
        const key = `${theme}:${occurrence}:${source}`
        try {
          let svg = mermaidCache.get(key)
          if (!svg) {
            const task = mermaidQueue.catch(() => {}).then(async () => {
              mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: theme === 'dark' ? 'dark' : 'default' })
              return (await mermaid.render(`${renderId}-${++sequence}`, source)).svg
            })
            mermaidQueue = task
            svg = await task
            if (mermaidCache.size >= 64) mermaidCache.delete(mermaidCache.keys().next().value)
            mermaidCache.set(key, svg)
          }
          if (div.isConnected) div.innerHTML = svg
        } catch (error) { if (div.isConnected) failure(div, source, error) }
      }
    } catch (error) {
      for (const original of mermaids) {
        const pre = original.tagName === 'PRE' ? original : original.parentElement
        if (pre.isConnected) failure(pre, original.textContent, error)
      }
    }
  }
  const charts = chartsEnabled ? [...root.querySelectorAll('div.chart:has(> script[type="application/json"])')] : []
  if (charts.length) {
    try {
      chartLoading ??= load('../vendor/chart/chart.umd.js')
      await chartLoading
      Chart.defaults.color = getComputedStyle(document.documentElement).getPropertyValue('--orca-foreground').trim() || (theme === 'dark' ? '#eee' : '#222')
      Chart.defaults.borderColor = getComputedStyle(document.documentElement).getPropertyValue('--orca-border').trim() || (theme === 'dark' ? '#555' : '#ddd')
      Chart.defaults.backgroundColor = theme === 'dark' ? '#5da9d1' : '#367ca7'
      for (const div of charts) {
        if (!div.isConnected) continue
        const source = div.querySelector(':scope > script[type="application/json"]').textContent
        chartSources.set(div, source)
        try {
          const config = JSON.parse(source)
          if (!config?.data?.datasets?.length) throw new Error('The chart has no data.datasets to draw')
          const canvas = document.createElement('canvas')
          div.replaceChildren(canvas)
          new Chart(canvas, config)
        } catch (error) { failure(div, source, error) }
      }
    } catch (error) {
      for (const div of charts) if (div.isConnected) failure(div, div.textContent, error)
    }
  }
}
export async function rethemeMermaid(root, theme) {
  const rendered = [...root.querySelectorAll('.preview-mermaid')].filter(div => mermaidSources.has(div))
  for (const div of rendered) {
    const pre = document.createElement('pre')
    pre.className = 'mermaid'
    if (div.id) pre.id = div.id
    pre.textContent = mermaidSources.get(div)
    div.replaceWith(pre)
  }
  if (rendered.length) await renderDiagrams(root, theme, { chartsEnabled: false })
}
export async function rethemeCharts(root, theme) {
  const rendered = [...root.querySelectorAll('div.chart')].filter(div => chartSources.has(div))
  for (const div of rendered) {
    const canvas = div.querySelector('canvas')
    if (canvas) Chart.getChart(canvas)?.destroy()
    const script = document.createElement('script')
    script.type = 'application/json'
    script.textContent = chartSources.get(div)
    div.replaceChildren(script)
  }
  if (rendered.length) await renderDiagrams(root, theme, { mermaidEnabled: false })
}
export function destroyCharts(root) {
  if (!globalThis.Chart) return
  for (const canvas of root.querySelectorAll('.chart canvas')) Chart.getChart(canvas)?.destroy()
}
