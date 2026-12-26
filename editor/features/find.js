import { reveal } from './markup.js'

export function matchRanges(haystack, needle) {
  if (!needle) return []
  const ranges = []
  const expression = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu')
  for (const match of haystack.matchAll(expression)) ranges.push([match.index, match.index + match[0].length])
  return ranges
}
export function setupFind(root, bar) {
  const input = bar.querySelector('input')
  const count = bar.querySelector('output')
  let marks = []
  let active = 0
  function clear() {
    for (const mark of marks) mark.replaceWith(document.createTextNode(mark.textContent))
    root.normalize()
    marks = []
  }
  function update({ preserve = false, scroll = true } = {}) {
    clear()
    if (!input.value) { count.textContent = '0 results'; return }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    const nodes = []
    while (walker.nextNode()) {
      const node = walker.currentNode
      if (!node.parentElement.closest('script,style,button,.preview-code-bar,svg,.katex')) nodes.push(node)
    }
    for (const node of nodes) {
      const matches = matchRanges(node.textContent, input.value)
      if (!matches.length) continue
      const fragment = document.createDocumentFragment()
      let start = 0
      for (const [from, to] of matches) {
        fragment.append(document.createTextNode(node.textContent.slice(start, from)))
        const mark = document.createElement('mark')
        mark.className = 'preview-find-match'
        mark.textContent = node.textContent.slice(from, to)
        fragment.append(mark)
        marks.push(mark)
        start = to
      }
      fragment.append(document.createTextNode(node.textContent.slice(start)))
      node.replaceWith(fragment)
    }
    if (!preserve) active = 0
    active = Math.min(active, Math.max(marks.length - 1, 0))
    focusMatch(scroll)
  }
  function focusMatch(scroll = true) {
    marks.forEach((mark, i) => mark.classList.toggle('active', i === active))
    count.textContent = marks.length ? `${active + 1} of ${marks.length}` : '0 results'
    if (!scroll || !marks[active]) return
    reveal(marks[active])
    marks[active].scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  function step(delta) { if (marks.length) { active = (active + delta + marks.length) % marks.length; focusMatch() } }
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
