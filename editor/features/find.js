import { reveal } from './markup.js'

export function matchRanges(haystack, needle) {
  if (!needle) return []
  const ranges = []
  const expression = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu')
  for (const match of haystack.matchAll(expression)) ranges.push([match.index, match.index + match[0].length])
  return ranges
}
const skipped = 'script,style,button,.preview-code-bar,svg,.katex,br,img,input,canvas'
// Lists of text nodes that read as continuous text, because no block or skipped element stands between them.
function textRuns(root) {
  const runs = [[]]
  const split = () => { if (runs.at(-1).length) runs.push([]) }
  function visit(parent) {
    for (const node of parent.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) { runs.at(-1).push(node); continue }
      if (node.nodeType !== Node.ELEMENT_NODE) continue
      if (node.matches(skipped)) { split(); continue }
      // A callout badge or footnote number is laid out inline, but is no part of the text around it.
      const inline = !node.matches('pre .callout, [role="doc-noteref"]') && /^(?:inline|contents)/.test(getComputedStyle(node).display)
      if (!inline) split()
      visit(node)
      if (!inline) split()
    }
  }
  visit(root)
  return runs
}
// A line break in the source reads as a space, except in code. One between blocks belongs to no phrase.
function runText(run) {
  const text = run.map(node => node.data).join('')
  if (!text.includes('\n') || run[0].parentElement.closest('pre')) return text
  const start = text.search(/\S/)
  const end = text.trimEnd().length
  return text.replace(/\n/g, (line, at) => at > start && at < end ? ' ' : line)
}
export function setupFind(root, bar) {
  const input = bar.querySelector('input')
  const count = bar.querySelector('output')
  // Each match holds one mark per text node it covers.
  let matches = []
  let active = 0
  function clear() {
    for (const mark of matches.flat()) mark.replaceWith(document.createTextNode(mark.textContent))
    root.normalize()
    matches = []
  }
  function update({ preserve = false, scroll = true } = {}) {
    clear()
    if (!input.value) { count.textContent = '0 results'; return }
    for (const run of textRuns(root)) {
      const ranges = matchRanges(runText(run), input.value)
      if (ranges.length) for (const marks of markRanges(run, ranges)) matches.push(marks)
    }
    if (!preserve) active = 0
    active = Math.min(active, Math.max(matches.length - 1, 0))
    focusMatch(scroll)
  }
  function markRanges(run, ranges) {
    const found = ranges.map(() => [])
    let next = 0
    let offset = 0
    for (const node of run) {
      const { data } = node
      const end = offset + data.length
      const fragment = document.createDocumentFragment()
      let start = offset
      while (next < ranges.length && ranges[next][0] < end) {
        const [from, to] = ranges[next]
        const mark = document.createElement('mark')
        mark.className = 'preview-find-match'
        mark.textContent = data.slice(Math.max(from, offset) - offset, to - offset)
        fragment.append(data.slice(start - offset, Math.max(from, offset) - offset), mark)
        found[next].push(mark)
        start = Math.min(to, end)
        if (to > end) break
        next++
      }
      if (start > offset) {
        fragment.append(data.slice(start - offset))
        node.replaceWith(fragment)
      }
      offset = end
    }
    for (const marks of found) {
      if (marks.length < 2) continue
      for (const mark of marks) mark.classList.add('part')
      marks[0].classList.add('first')
      marks.at(-1).classList.add('last')
    }
    return found
  }
  function focusMatch(scroll = true) {
    matches.forEach((marks, i) => { for (const mark of marks) mark.classList.toggle('active', i === active) })
    count.textContent = matches.length ? `${active + 1} of ${matches.length}` : '0 results'
    if (!matches[active]) return
    const rtl = matches[active].length > 1 && getComputedStyle(matches[active][0]).direction === 'rtl'
    for (const mark of matches[active]) mark.classList.toggle('rtl', rtl)
    if (!scroll) return
    reveal(matches[active][0])
    matches[active][0].scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  function step(delta) { if (matches.length) { active = (active + delta + matches.length) % matches.length; focusMatch() } }
  function open() { bar.hidden = false; input.focus(); input.select(); update() }
  function close() { bar.hidden = true; clear(); input.value = ''; count.textContent = '0 results' }
  input.addEventListener('input', () => update())
  input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); step(event.shiftKey ? -1 : 1) } })
  bar.querySelector('[data-action="prev"]').addEventListener('click', () => step(-1))
  bar.querySelector('[data-action="next"]').addEventListener('click', () => step(1))
  bar.querySelector('[data-action="close"]').addEventListener('click', close)
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') { event.preventDefault(); open() }
    if (event.key === 'Escape' && !bar.hidden) { event.preventDefault(); close() }
  })
  return { refresh: () => { if (!bar.hidden) update({ preserve: true, scroll: false }) }, open }
}
