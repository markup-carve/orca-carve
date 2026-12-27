const loading = new Map()
// A failed load is forgotten, so the next render tries again.
export function loadScript(src) {
  if (!loading.has(src)) loading.set(src, new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.onload = resolve
    script.onerror = () => {
      loading.delete(src)
      script.remove()
      reject(new Error(`Could not load ${src}`))
    }
    document.head.append(script)
  }))
  return loading.get(src)
}
