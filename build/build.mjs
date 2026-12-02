// Builds vendor/carve-preview.js and vendor/carve.css from a carve-js and a carve-css checkout.
// Usage: CARVE_JS=/path/to/carve-js CARVE_CSS=/path/to/carve-css node build/build.mjs
import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const carveJs = resolve(process.env.CARVE_JS ?? join(root, '..', 'carve-js'))
const carveCss = resolve(process.env.CARVE_CSS ?? join(root, '..', 'carve-css'))

// cli/flags.ts imports node:path only for --output checks the preview never runs.
const nodePathShim = {
  name: 'node-path-shim',
  setup(b) {
    b.onResolve({ filter: /^node:path$/ }, () => ({ path: 'node-path', namespace: 'shim' }))
    b.onLoad({ filter: /.*/, namespace: 'shim' }, () => ({ contents: 'export const resolve = (p) => p', loader: 'js' }))
    b.onResolve({ filter: /^\.\.\/\.\.\/carve-js\// }, (args) => ({ path: join(carveJs, args.path.slice('../../carve-js/'.length)) }))
  },
}

await build({
  entryPoints: [join(here, 'entry.ts')],
  bundle: true,
  minify: true,
  format: 'iife',
  globalName: 'carveOrca',
  platform: 'browser',
  target: 'es2022',
  legalComments: 'none',
  outfile: join(root, 'vendor', 'carve-preview.js'),
  plugins: [nodePathShim],
  logLevel: 'info',
})

const css = ['tokens', 'core', 'extensions']
  .map((name) => readFileSync(join(carveCss, 'src', `${name}.css`), 'utf8'))
  .join('\n')
writeFileSync(join(root, 'vendor', 'carve.css'), css)
console.log(`vendor/carve.css from ${carveCss}`)
