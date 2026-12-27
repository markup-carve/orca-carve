import { highlightBlocks } from './features/highlight.js'
import { renderMath } from './features/math.js'
import { renderDiagrams, rethemeDiagrams, destroyCharts } from './features/diagrams.js'
import { replaceImages } from './features/images.js'
import { anchorPosition, restorePosition } from './features/scroll.js'
import { headingLinks, setupToolbar } from './features/toolbar.js'
import { setupFind } from './features/find.js'
import { findById, releaseReservedClasses, restoreTabs, reveal, selectedTabs } from './features/markup.js'

const docEl = document.getElementById('doc')
const problemsEl = document.getElementById('problems')
const problemsSummary = document.getElementById('problems-summary')
const problemsList = document.getElementById('problems-list')
const toolbar = setupToolbar(docEl, document.getElementById('toolbar'), settled)
const find = setupFind(docEl, document.getElementById('find-bar'))
let timer = 0
let pendingSource
let rendering = Promise.resolve()
let replacement = signal()
// Undefined until a render succeeds, and again after one fails.
let lastSource
let initialized = false
let generation = 0

function theme() {
  const value = document.documentElement.classList.contains('dark') ? 'dark' : 'light'
  document.documentElement.dataset.theme = value
  document.getElementById('hljs-light').disabled = value === 'dark'
  document.getElementById('hljs-dark').disabled = value === 'light'
  return value
}
function lineOf(bytes, offset) {
  let line = 1
  for (let i = 0; i < Math.min(offset, bytes.length); i++) if (bytes[i] === 10) line++
  return line
}
function showProblems(source, { diagnostics, suppressedDiagnostics }) {
  problemsList.replaceChildren()
  problemsEl.hidden = !diagnostics.length
  if (!diagnostics.length) return
  const bytes = new TextEncoder().encode(source)
  for (const diagnostic of diagnostics) {
    const item = document.createElement('li')
    const where = diagnostic.range ? `line ${lineOf(bytes, diagnostic.range.startOffset)}: ` : ''
    const code = document.createElement('code')
    code.textContent = diagnostic.code ?? diagnostic.severity ?? 'note'
    item.append(code, ` ${where}${diagnostic.message ?? ''}`)
    problemsList.append(item)
  }
  const more = suppressedDiagnostics ? ` (${suppressedDiagnostics} more not listed)` : ''
  problemsSummary.textContent = `${diagnostics.length} render ${diagnostics.length === 1 ? 'note' : 'notes'}${more}`
}
function showError(error) {
  docEl.querySelector('.preview-error')?.remove()
  const box = document.createElement('div')
  box.className = 'preview-error'
  box.textContent = `Carve could not render this document:\n${error?.message ?? error}`
  docEl.prepend(box)
}
async function render(source) {
  if (source === lastSource) return
  lastSource = undefined
  const current = ++generation
  let result
  try { result = carveOrca.renderPreview(source) } catch (error) { showError(error); return }
  const anchor = anchorPosition(docEl)
  const tabs = selectedTabs(docEl)
  destroyCharts(docEl)
  // Parsed outside the page, so a remote image never starts to load before its placeholder replaces it.
  const parsed = document.createElement('template')
  // Carve treats only these characters as blank, so a no-break space is content.
  const blank = /^\uFEFF?[ \t\r\n]*$/.test(source)
  parsed.innerHTML = !blank ? result.html : '<p class="preview-empty">Start typing Carve in Source to see the preview.</p>'
  if (!blank) releaseReservedClasses(parsed.content)
  replaceImages(parsed.content)
  docEl.replaceChildren(parsed.content)
  // What the replaced document still draws no longer matters, also to an export that waits for it.
  rendering = Promise.resolve()
  replacement.fire()
  replacement = signal()
  restoreTabs(docEl, tabs)
  lastSource = source
  headingLinks(docEl)
  labelRelativeLinks()
  toolbar.update()
  showProblems(source, result)
  restorePosition(docEl, anchor)
  let userMoved = false
  const markMovement = () => { userMoved = true }
  const markKeyMovement = event => { if (/^(?:ArrowUp|ArrowDown|PageUp|PageDown|Home|End| )$/.test(event.key)) markMovement() }
  window.addEventListener('wheel', markMovement, { passive: true })
  window.addEventListener('touchmove', markMovement, { passive: true })
  window.addEventListener('pointerdown', markMovement, { passive: true })
  window.addEventListener('keydown', markKeyMovement)
  const hydrationTheme = theme()
  await Promise.allSettled([highlightBlocks(docEl), renderMath(docEl), renderDiagrams(docEl, hydrationTheme)])
  window.removeEventListener('wheel', markMovement)
  window.removeEventListener('touchmove', markMovement)
  window.removeEventListener('pointerdown', markMovement)
  window.removeEventListener('keydown', markKeyMovement)
  if (current === generation) {
    if (theme() !== hydrationTheme) await rethemeDiagrams(docEl, theme())
    if (!userMoved) restorePosition(docEl, anchor)
    find.refresh()
  }
}
function signal() {
  let fire
  const promise = new Promise(resolve => { fire = resolve })
  return { promise, fire }
}
// A render that is still drawing stays part of the wait, because undoing back to its source starts no new one.
function track(work) { rendering = Promise.allSettled([rendering, work]).then(() => {}) }
function flush() {
  clearTimeout(timer)
  if (pendingSource === undefined) return
  const source = pendingSource
  pendingSource = undefined
  track(render(source))
}
async function settled() {
  let awaited
  do {
    flush()
    if (lastSource === undefined) throw new Error('The document could not be rendered')
    awaited = rendering
    await Promise.race([awaited, replacement.promise])
  } while (awaited !== rendering || pendingSource !== undefined)
}
function schedule(documentState) {
  if (documentState?.content?.kind !== 'text') return
  pendingSource = documentState.content.text
  clearTimeout(timer)
  if (!initialized) { initialized = true; flush() }
  else timer = setTimeout(flush, 120)
}

// Browsers try the fragment as written before they decode it, and an id may contain a bare percent sign.
function linkTarget(fragment) {
  const literal = findById(docEl, fragment)
  if (literal) return literal
  try { return findById(docEl, decodeURIComponent(fragment)) } catch { return null }
}
docEl.addEventListener('click', event => {
  const link = event.target.closest?.('a[href]')
  if (!link) return
  const href = link.getAttribute('href') || ''
  event.preventDefault()
  if (href.startsWith('#')) {
    const target = linkTarget(href.slice(1))
    if (!target) return
    reveal(target)
    target.scrollIntoView({ behavior: 'smooth', block: 'start' })
  } else if (/^(https?:|mailto:)/i.test(href)) {
    orca.shell?.openExternal?.(href).catch(() => {})
  }
})
function labelRelativeLinks() {
  for (const link of docEl.querySelectorAll('a[href]')) {
    const href = link.getAttribute('href') || ''
    if (!href.startsWith('#') && !/^(https?:|mailto:)/i.test(href)) {
      link.title = 'This file cannot be opened from the preview'
      link.classList.add('preview-unavailable-link')
    }
  }
}
theme()
orca.on('theme', async () => {
  const drawing = rethemeDiagrams(docEl, theme())
  track(drawing)
  await drawing
  find.refresh()
})
orca.document.onDidChange(schedule)
