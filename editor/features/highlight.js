import { copyText, feedback, rawCode } from './copy.js'

const scripts = ['../vendor/hljs/highlight.min.js', '../vendor/hljs/carve.js', '../vendor/hljs/delimited.js']
let loading
function load() {
  return loading ??= scripts.reduce((chain, src) => chain.then(() => new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.onload = resolve
    script.onerror = () => reject(new Error(`Could not load ${src}`))
    document.head.append(script)
  })), Promise.resolve())
}

function language(code) {
  return [...code.classList].find(name => name.startsWith('language-'))?.slice(9) || 'text'
}
function restoreCallouts(code, raw, callouts) {
  const lines = raw.split('\n')
  const offsets = []
  let offset = 0
  for (const part of lines) { offsets.push(offset + part.length); offset += part.length + 1 }
  for (const { line, node } of callouts.reverse()) {
    let remaining = offsets[line]
    const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const text = walker.currentNode
      if (remaining <= text.length) {
        const range = document.createRange()
        range.setStart(text, remaining)
        range.insertNode(node)
        break
      }
      remaining -= text.length
    }
  }
}

export async function highlightBlocks(root) {
  const blocks = [...root.querySelectorAll('pre > code')].filter(code => !['mermaid', 'chart'].includes(language(code)))
  if (!blocks.length) return
  try { await load() } catch { /* plain code remains readable */ }
  for (const code of blocks) {
    const pre = code.parentElement
    const raw = rawCode(code)
    const callouts = []
    let line = 0
    for (const child of code.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) line += (child.textContent.match(/\n/g) || []).length
      else if (child.classList?.contains('callout')) callouts.push({ line, node: child.cloneNode(true) })
    }
    code.dataset.rawCode = raw
    const lang = language(code)
    // carve-css marks a {.diff} block but leaves line colors to the host, so diff blocks use the diff grammar.
    const isDiff = pre.classList.contains('diff') || pre.parentElement?.classList.contains('diff')
    const grammar = isDiff ? 'diff' : lang
    if (globalThis.hljs) {
      try {
        if (hljs.getLanguage(grammar)) {
          code.innerHTML = hljs.highlight(raw, { language: grammar, ignoreIllegals: true }).value
          if (callouts.length) restoreCallouts(code, raw, callouts)
        }
      } catch { code.textContent = raw }
    }
    if (pre.parentElement?.classList.contains('preview-code')) continue
    const wrapper = document.createElement('div')
    wrapper.className = 'preview-code'
    const bar = document.createElement('div')
    bar.className = 'preview-code-bar'
    const label = document.createElement('span')
    label.textContent = lang
    label.className = 'preview-code-language'
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'preview-copy-code'
    button.textContent = 'Copy'
    button.dataset.label = 'Copy'
    button.setAttribute('aria-label', `Copy ${lang} code`)
    button.addEventListener('click', async () => feedback(button, await copyText(raw)))
    bar.append(label, button)
    pre.replaceWith(wrapper)
    wrapper.append(bar, pre)
  }
}
