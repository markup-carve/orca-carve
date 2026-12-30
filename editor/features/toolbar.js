import { copyText, feedback } from './copy.js'
import { finishCharts } from './diagrams.js'
import { originalImage } from './images.js'
import { unlabelLink } from './links.js'
import { headingId, reveal } from './markup.js'

const exported = ['Exported', 'Export failed']

export function headingLinks(root) {
  for (const heading of root.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
    const id = headingId(heading)
    if (!id) continue
    const button = document.createElement('button')
    button.className = 'preview-heading-link'
    button.type = 'button'
    button.textContent = '#'
    button.dataset.label = '#'
    button.title = `Copy link to ${heading.textContent}`
    button.setAttribute('aria-label', button.title)
    button.addEventListener('click', async () => feedback(button, await copyText(`#${id}`)))
    heading.append(button)
  }
}
async function inlineCss(theme) {
  const sheets = [...document.querySelectorAll('link[rel="stylesheet"]')].filter(link => link.id !== `hljs-${theme === 'dark' ? 'light' : 'dark'}`)
  const pieces = await Promise.all(sheets.map(async link => {
    const url = new URL(link.getAttribute('href'), document.baseURI)
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${response.status} for ${url}`)
    let css = await response.text()
    css = css.replace(/,url\(fonts\/[^)]*\) format\("(?:woff|truetype)"\)/g, '')
    const refs = [...css.matchAll(/url\(([^)]+)\)/g)]
    for (const [, ref] of refs) {
      const path = ref.replace(/^['"]|['"]$/g, '')
      if (path.startsWith('data:')) continue
      try {
        const resource = await fetch(new URL(path, url))
        const bytes = new Uint8Array(await resource.arrayBuffer())
        let binary = ''
        for (const byte of bytes) binary += String.fromCharCode(byte)
        const mime = path.endsWith('.woff2') ? 'font/woff2' : 'application/octet-stream'
        css = css.replace(`url(${ref})`, `url(data:${mime};base64,${btoa(binary)})`)
      } catch { /* unavailable optional format */ }
    }
    return css
  }))
  return pieces.join('\n')
}
let css
// A failed load is forgotten, so the next export tries again.
function loadCss() {
  return css ??= Promise.all([inlineCss('light'), inlineCss('dark')]).catch(() => { css = undefined })
}
async function exportHtml(root, settled, loadStyles) {
  const styles = await loadStyles()
  if (!styles) throw new Error('Styles could not be loaded')
  await settled()
  const restoreCharts = finishCharts(root)
  try {
    return standaloneHtml(root, styles[document.documentElement.dataset.theme === 'dark' ? 1 : 0])
  } finally {
    restoreCharts()
  }
}
function standaloneHtml(root, css) {
  // Copied into a document without a page, so putting an image back does not load it.
  const clone = document.implementation.createHTMLDocument('').importNode(root, true)
  const eachPair = (selector, change) => {
    const originals = [...root.querySelectorAll(selector)]
    for (const [i, copy] of [...clone.querySelectorAll(selector)].entries()) change(copy, originals[i])
  }
  eachPair('.preview-image-placeholder', (copy, box) => copy.replaceWith(originalImage(box).cloneNode()))
  eachPair('.preview-unavailable-link', unlabelLink)
  for (const code of clone.querySelectorAll('.preview-code > pre > code')) code.removeAttribute('data-raw-code')
  clone.querySelector(':scope > .preview-empty')?.remove()
  clone.querySelectorAll('.preview-heading-link,.preview-code-bar,.preview-find-match').forEach(el => {
    if (el.classList.contains('preview-find-match')) el.replaceWith(document.createTextNode(el.textContent))
    else el.remove()
  })
  for (const input of clone.querySelectorAll('input[type="radio"]')) input.toggleAttribute('checked', input.checked)
  const canvases = [...clone.querySelectorAll('canvas')]
  const originals = [...root.querySelectorAll('canvas')]
  for (let i = 0; i < canvases.length; i++) {
    const canvas = canvases[i]
    const original = originals[i]
    if (!original) continue
    const image = document.createElement('img')
    image.src = original.toDataURL('image/png')
    image.alt = 'Chart'
    canvas.replaceWith(image)
  }
  const theme = document.documentElement.dataset.theme || 'light'
  const computed = getComputedStyle(document.documentElement)
  const tokens = ['background','foreground','border','muted','muted-foreground','primary','accent','card','font-sans','font-mono','radius']
    .map(name => [name, computed.getPropertyValue(`--orca-${name}`).trim()])
    .filter(([, value]) => value)
    .map(([name, value]) => `--orca-${name}:${value.replace(/[;<>]/g, '').replace(/&/g, '&amp;').replace(/"/g, '&quot;')}`)
    .join(';')
  return `<!doctype html>\n<html lang="en" data-theme="${theme}" style="${tokens}"><head><meta charset="utf-8"><title>Carve document</title><style>${css.replace(/<\/style/gi, '<\\/style')}</style></head><body><main class="carve carve-doc">${clone.innerHTML}</main></body></html>`
}
export function setupToolbar(root, toolbar, settled) {
  const outline = toolbar.querySelector('#outline')
  const toc = toolbar.querySelector('#outline-list')
  const exportButton = toolbar.querySelector('#export-html')
  const copyButton = toolbar.querySelector('#copy-html')
  exportButton.disabled = true
  copyButton.disabled = true
  async function loadStyles() {
    const styles = await loadCss()
    for (const button of [exportButton, copyButton]) {
      button.disabled = false
      button.title = styles ? '' : 'Styles could not be loaded'
    }
    return styles
  }
  loadStyles()
  function update() {
    toc.replaceChildren()
    for (const heading of root.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
      if (!headingId(heading)) continue
      const item = document.createElement('button')
      item.type = 'button'
      item.className = 'preview-outline-item'
      item.style.paddingLeft = `${(Number(heading.tagName.slice(1)) - 1) * 0.75 + 0.5}rem`
      const label = heading.cloneNode(true)
      for (const extra of label.querySelectorAll('.preview-heading-link, [role="doc-noteref"]')) extra.remove()
      item.textContent = label.textContent.trim()
      item.addEventListener('click', () => { reveal(heading); heading.scrollIntoView({ behavior: 'smooth' }); outline.open = false })
      toc.append(item)
    }
    if (!toc.childElementCount) toc.textContent = 'No headings'
  }
  copyButton.addEventListener('click', async () => {
    try { feedback(copyButton, await copyText(await exportHtml(root, settled, loadStyles))) }
    catch { feedback(copyButton, false) }
  })
  exportButton.addEventListener('click', async () => {
    if (!orca.files?.saveAs) { feedback(exportButton, false, exported); return }
    try {
      const result = await orca.files.saveAs({ suggestedName: 'document.html', mimeType: 'text/html', data: await exportHtml(root, settled, loadStyles) })
      if (result.status === 'saved') feedback(exportButton, true, exported)
    } catch { feedback(exportButton, false, exported) }
  })
  return { update }
}
