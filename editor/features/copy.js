export function rawCode(code) {
  if (!code) return ''
  if (code.dataset.rawCode !== undefined) return code.dataset.rawCode
  const clone = code.cloneNode(true)
  const callouts = [...clone.querySelectorAll('.callout')]
  for (const marker of callouts) {
    if (marker.previousSibling?.nodeType === 3) marker.previousSibling.textContent = marker.previousSibling.textContent.replace(/ +$/, '')
    marker.remove()
  }
  return clone.textContent
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const field = document.createElement('textarea')
    field.value = text
    field.style.cssText = 'position:fixed;left:-9999px;top:0'
    document.body.append(field)
    field.select()
    let copied = false
    try { copied = document.execCommand('copy') } catch { /* clipboard unavailable */ }
    field.remove()
    return copied
  }
}

export function feedback(button, ok, [done, failed] = ['Copied', 'Copy failed']) {
  button.textContent = ok ? done : failed
  clearTimeout(button._resetTimer)
  button._resetTimer = setTimeout(() => { button.textContent = button.dataset.label ?? 'Copy' }, 1800)
}
