export function imageReason(src) {
  if (/^data:image\//i.test(src)) return null
  if (/^(?:https?:)?\/\//i.test(src)) return 'Remote images are not loaded in the preview'
  return 'Relative images are unavailable in the preview'
}
const replaced = new WeakMap()
// Puts the document's image back into a copy of its placeholder. A diagram node may carry the same class.
export function restoreImage(copy, box) {
  if (replaced.has(box)) copy.replaceWith(replaced.get(box).cloneNode())
}
export function replaceImages(root) {
  for (const image of root.querySelectorAll('img')) {
    const src = image.getAttribute('src') ?? ''
    const reason = imageReason(src)
    if (!reason) continue
    const box = document.createElement('span')
    for (const { name, value } of image.attributes) if (/^(?:id|class|title|lang|dir|data-.*)$/.test(name)) box.setAttribute(name, value)
    box.classList.add('preview-image-placeholder')
    box.setAttribute('role', 'img')
    box.setAttribute('aria-label', image.alt || src)
    const label = document.createElement('strong')
    label.textContent = image.alt || 'Image'
    const path = document.createElement('code')
    path.textContent = src
    const note = document.createElement('small')
    note.textContent = reason
    box.append(label, path, note)
    image.replaceWith(box)
    replaced.set(box, image)
  }
}
