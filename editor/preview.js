/* global orca, carveOrca */
const docEl = document.getElementById('doc')
const problemsEl = document.getElementById('problems')
const problemsSummary = document.getElementById('problems-summary')
const problemsList = document.getElementById('problems-list')

const RENDER_DELAY_MS = 120
let pending = null
let timer = 0
let rendered = false

function syncTheme() {
  const root = document.documentElement
  root.dataset.theme = root.classList.contains('dark') ? 'dark' : 'light'
}

// Diagnostic ranges are UTF-8 byte offsets.
function lineOf(bytes, offset) {
  let line = 1
  const end = Math.min(offset, bytes.length)
  for (let i = 0; i < end; i++) if (bytes[i] === 10) line++
  return line
}

function showProblems(source, diagnostics) {
  problemsList.textContent = ''
  if (diagnostics.length === 0) {
    problemsEl.hidden = true
    return
  }
  const bytes = new TextEncoder().encode(source)
  for (const d of diagnostics) {
    const li = document.createElement('li')
    const where = d.range ? `line ${lineOf(bytes, d.range.startOffset)}: ` : ''
    const code = document.createElement('code')
    code.textContent = d.code ?? d.severity ?? 'note'
    li.append(code, ` ${where}${d.message ?? ''}`)
    problemsList.append(li)
  }
  problemsSummary.textContent = `${diagnostics.length} render ${diagnostics.length === 1 ? 'note' : 'notes'}`
  problemsEl.hidden = false
}

function render(source) {
  let result
  try {
    result = carveOrca.renderPreview(source)
  } catch (error) {
    // Keep the last good render visible under the error.
    docEl.querySelector('.preview-error')?.remove()
    const box = document.createElement('div')
    box.className = 'preview-error'
    box.textContent = `Carve could not render this document:\n${error?.message ?? error}`
    docEl.prepend(box)
    return
  }
  docEl.innerHTML = result.html
  showProblems(source, result.diagnostics)
}

function schedule(doc) {
  if (doc?.content?.kind !== 'text') return
  if (!rendered) {
    rendered = true
    render(doc.content.text)
    return
  }
  pending = doc.content.text
  clearTimeout(timer)
  timer = setTimeout(() => {
    const text = pending
    pending = null
    render(text)
  }, RENDER_DELAY_MS)
}

// The frame cannot navigate away: in-page anchors scroll, web links open outside Orca.
docEl.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[href]')
  if (!link) return
  const href = link.getAttribute('href')
  event.preventDefault()
  if (href.startsWith('#')) {
    const target = document.getElementById(decodeURIComponent(href.slice(1)))
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    return
  }
  if (/^(https?:|mailto:)/i.test(href) && orca.shell?.openExternal) {
    orca.shell.openExternal(href)
  }
})

syncTheme()
orca.on('theme', syncTheme)
// onDidChange delivers the current document at once, then each change.
orca.document.onDidChange(schedule)
