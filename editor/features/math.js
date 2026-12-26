let loading
const cache = new Map()
function load() {
  return loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = '../vendor/katex/katex.min.js'
    script.onload = resolve
    script.onerror = reject
    document.head.append(script)
  })
}
function render(node, tex, display) {
  const key = `${display}:${tex}`
  let html = cache.get(key)
  if (!html) {
    html = katex.renderToString(tex, { displayMode: display, throwOnError: false, trust: false })
    cache.set(key, html)
  }
  node.innerHTML = html
}

// The renderer writes math as delimited text. A document block with the same classes is no formula.
const isMath = (node, open, close) => !node.firstElementChild && node.textContent.startsWith(open) && node.textContent.endsWith(close)

export async function renderMath(root) {
  const blocks = [...root.querySelectorAll('.math.display')].filter(node => isMath(node, '\\[', '\\]'))
  const inline = [...root.querySelectorAll('.math.inline')].filter(node => isMath(node, '\\(', '\\)'))
  if (!blocks.length && !inline.length) return
  try { await load() } catch { return }
  for (const block of blocks) {
    const tex = block.textContent.replace(/^\\\[|\\\]$/g, '')
    try { render(block, tex, true) } catch { /* keep TeX */ }
  }
  for (const node of inline) {
    const tex = node.textContent.replace(/^\\\(|\\\)$/g, '')
    try { render(node, tex, false) } catch { /* keep TeX */ }
  }
}
