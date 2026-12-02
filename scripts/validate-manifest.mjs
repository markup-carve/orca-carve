import Ajv2020 from 'ajv/dist/2020.js'
import { readFileSync, realpathSync, statSync } from 'node:fs'
import { resolve, sep } from 'node:path'

const manifest = JSON.parse(readFileSync('orca-plugin.json', 'utf8'))
const response = await fetch(manifest.$schema)
if (!response.ok) throw new Error(`Schema request failed: ${response.status}`)
const schema = await response.json()
const ajv = new Ajv2020({ allErrors: true, strict: false })
const validate = ajv.compile(schema)
if (!validate(manifest)) throw new Error(ajv.errorsText(validate.errors, { separator: '\n' }))

const root = realpathSync('.')
const paths = []
function add(value, kind, maxBytes) { if (value) paths.push({ value, kind, maxBytes }) }
add(manifest.icon, 'icon', 256 * 1024)
add(manifest.cover?.path, 'cover', 1024 * 1024)
for (const item of manifest.screenshots ?? []) add(item.path, 'screenshot', 1536 * 1024)
for (const item of manifest.contributes?.syntaxes ?? []) {
  add(item.path, 'grammar', 1024 * 1024)
  add(item.configuration, 'configuration', 1024 * 1024)
}
for (const item of manifest.contributes?.customEditors ?? []) {
  add(item.entry, 'editor', 1024 * 1024)
  add(item.icon, 'icon', 256 * 1024)
}
for (const item of manifest.contributes?.newFiles ?? []) {
  add(item.template, 'template', 256 * 1024)
  add(item.icon, 'icon', 256 * 1024)
}
let screenshotBytes = 0
for (const { value, kind, maxBytes } of paths) {
  if (value.startsWith('/') || value.split('/').includes('..')) throw new Error(`Invalid path: ${value}`)
  const path = realpathSync(resolve(root, value))
  if (!path.startsWith(root + sep)) throw new Error(`Path leaves plugin: ${value}`)
  const size = statSync(path).size
  if (maxBytes && size > maxBytes) throw new Error(`${value} exceeds ${maxBytes} bytes`)
  if (kind === 'screenshot') screenshotBytes += size
  if (['icon', 'cover', 'screenshot'].includes(kind)) {
    const bytes = readFileSync(path)
    if (bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a') throw new Error(`${value} must be PNG`)
    const width = bytes.readUInt32BE(16)
    const height = bytes.readUInt32BE(20)
    if (kind === 'icon' && (width < 128 || width !== height)) throw new Error(`${value} must be square and at least 128 px`)
    if (kind === 'cover' && (width < 800 || height < 500)) throw new Error(`${value} must be at least 800x500`)
    if (kind === 'screenshot' && (width < 1280 || height < 800 || width > 2560 || height > 1600)) throw new Error(`${value} has invalid screenshot dimensions`)
  }
  if (['grammar', 'configuration'].includes(kind)) JSON.parse(readFileSync(path, 'utf8'))
}
if (screenshotBytes > 8 * 1024 * 1024) throw new Error('Screenshots exceed 8 MB total')
console.log(`Manifest schema and ${paths.length} paths valid`)
