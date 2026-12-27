// Documents can put any class or id on their own blocks. The preview finds its own markup by class,
// so names it reserves are taken off the document's elements before any other feature runs.
export const reservedClasses = new Set([
  'preview-code', 'preview-code-bar', 'preview-code-language', 'preview-copy-code', 'preview-diagram-error', 'preview-empty',
  'preview-error', 'preview-find-match', 'preview-heading-link', 'preview-image-placeholder', 'preview-mermaid',
  'preview-outline-item', 'preview-unavailable-link', 'katex',
])
const isReserved = name => reservedClasses.has(name) || name.startsWith('katex-')
export function releaseReservedClasses(root) {
  for (const element of root.querySelectorAll('[class*="preview-"], [class*="katex"]')) {
    for (const name of [...element.classList]) if (isReserved(name)) element.classList.remove(name)
    if (!element.classList.length) element.removeAttribute('class')
  }
}

// Scoped to the document, because a block may share its id with one of the preview's controls.
export function findById(root, id) {
  return id ? root.querySelector(`#${CSS.escape(id)}`) : null
}

// Carve puts the id of a section heading on the section.
export function headingId(heading) {
  if (heading.id) return heading.id
  const section = heading.parentElement
  return section.localName === 'section' && section.firstElementChild === heading ? section.id : ''
}

const panels = '.tab-panel, .code-group-panel'
const radios = group => [...group.children].filter(child => child.matches('input[type="radio"]'))
export function reveal(element) {
  for (let node = element; node; node = node.parentElement) {
    if (node.localName === 'details') node.open = true
    if (!node.matches(panels) || !node.parentElement) continue
    const index = [...node.parentElement.children].filter(child => child.matches(panels)).indexOf(node)
    const radio = radios(node.parentElement)[index]
    if (radio) radio.checked = true
  }
}

const uniqueIndex = (labels, label) => labels.indexOf(label) === labels.lastIndexOf(label) ? labels.indexOf(label) : -1
function tabGroups(root) {
  return [...root.querySelectorAll('.tabs, .code-group')].map(group => {
    const labels = [...group.children].filter(child => child.localName === 'label').map(label => label.textContent)
    return { inputs: radios(group), labels, key: group.id ? `#${group.id}` : [group.matches('.tabs'), ...labels].join('\n') }
  }).filter(group => group.inputs.length)
}
const authoredTab = inputs => inputs.findIndex(input => input.defaultChecked)
export function selectedTabs(root) {
  return tabGroups(root).map(({ key, labels, inputs }) => {
    const place = index => ({ index, label: uniqueIndex(labels, labels[index]) < 0 ? undefined : labels[index] })
    return { key, chosen: place(inputs.findIndex(input => input.checked)), authored: place(authoredTab(inputs)) }
  })
}
export function restoreTabs(root, selected) {
  const left = [...selected]
  for (const { key, labels, inputs } of tabGroups(root)) {
    const at = left.findIndex(entry => entry.key === key)
    if (at < 0) continue
    const [{ chosen, authored }] = left.splice(at, 1)
    const find = ({ index, label }) => {
      const named = uniqueIndex(labels, label)
      return named < 0 ? index : named
    }
    const current = authoredTab(inputs)
    // The document's own selection applies until the reader picks another tab, and again once the document changes it.
    if (chosen.index === authored.index || (current !== authored.index && current !== find(authored))) continue
    const input = inputs[find(chosen)]
    if (input) input.checked = true
  }
}
