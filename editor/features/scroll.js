import { findById } from './markup.js'

const selector = 'h1,h2,h3,h4,h5,h6,p,pre,figure,table,blockquote,ul,ol,.carve-admonition,.preview-code,.mermaid,.chart'
export function nearestBlockIndex(tops, threshold = 12) {
  let index = 0
  for (let i = 0; i < tops.length; i++) {
    if (tops[i] <= threshold) index = i
    else break
  }
  return index
}
export function scrollAdjustment(beforeTop, afterTop) { return afterTop - beforeTop }
export function anchorPosition(root, scrollY = window.scrollY) {
  const blocks = [...root.querySelectorAll(selector)].filter(el => el.getBoundingClientRect().height > 0)
  const index = nearestBlockIndex(blocks.map(el => el.getBoundingClientRect().top))
  const block = blocks[index]
  return { id: block?.id || '', signature: block ? `${block.tagName}:${block.textContent.trim().slice(0, 100)}` : '', index, offset: block ? block.getBoundingClientRect().top : 0, scrollY }
}
export function restorePosition(root, anchor) {
  const blocks = [...root.querySelectorAll(selector)].filter(el => el.getBoundingClientRect().height > 0)
  const block = findById(root, anchor.id) || blocks.find(el => `${el.tagName}:${el.textContent.trim().slice(0, 100)}` === anchor.signature) || blocks[Math.min(anchor.index, blocks.length - 1)]
  if (block) window.scrollBy(0, scrollAdjustment(anchor.offset, block.getBoundingClientRect().top))
  else window.scrollTo(0, anchor.scrollY)
}
