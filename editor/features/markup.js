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

function tabGroups(root) {
  return [...root.querySelectorAll('.tabs, .code-group')].map(group => ({
    inputs: radios(group),
    key: group.id ? `#${group.id}` : [group.matches('.tabs'), ...[...group.children].filter(child => child.localName === 'label').map(label => label.textContent)].join('\n'),
  })).filter(group => group.inputs.length)
}
export function selectedTabs(root) {
  return tabGroups(root).map(({ key, inputs }) => ({ key, index: inputs.findIndex(input => input.checked) }))
}
export function restoreTabs(root, selected) {
  const left = [...selected]
  for (const { key, inputs } of tabGroups(root)) {
    const at = left.findIndex(entry => entry.key === key)
    if (at < 0) continue
    const [{ index }] = left.splice(at, 1)
    if (inputs[index]) inputs[index].checked = true
  }
}
