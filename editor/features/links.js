export const isExternal = href => /^(https?:|mailto:)/i.test(href)

const authoredTitles = new WeakMap()
export function labelRelativeLinks(root) {
  for (const link of root.querySelectorAll('a[href]')) {
    const href = link.getAttribute('href') || ''
    if (href.startsWith('#') || isExternal(href)) continue
    authoredTitles.set(link, link.getAttribute('title'))
    link.title = 'This file cannot be opened from the preview'
    link.classList.add('preview-unavailable-link')
  }
}
// Gives a copy of a labeled link the title and classes the document wrote.
export function unlabelLink(copy, link) {
  if (!authoredTitles.has(link)) return
  const title = authoredTitles.get(link)
  if (title === null) copy.removeAttribute('title')
  else copy.setAttribute('title', title)
  copy.classList.remove('preview-unavailable-link')
  if (!copy.classList.length) copy.removeAttribute('class')
}
