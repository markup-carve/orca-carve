// Builds vendor/carve-preview.js and vendor/carve.css from a carve-js and a carve-css checkout.
// Usage: CARVE_JS=/path/to/carve-js CARVE_CSS=/path/to/carve-css node build/build.mjs
import { build } from 'esbuild'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const carveJs = resolve(process.env.CARVE_JS ?? join(root, '..', 'carve-js'))
const carveCss = resolve(process.env.CARVE_CSS ?? join(root, '..', 'carve-css'))
const carveGrammars = resolve(process.env.CARVE_GRAMMARS ?? join(root, '..', 'carve-grammars'))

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

const nm = join(here, 'node_modules')
const vendor = join(root, 'vendor')
const assets = [
  ['@highlightjs/cdn-assets/highlight.min.js', 'hljs/highlight.min.js'],
  ['@highlightjs/cdn-assets/styles/github.min.css', 'hljs/github.min.css'],
  ['@highlightjs/cdn-assets/styles/github-dark.min.css', 'hljs/github-dark.min.css'],
  ['katex/dist/katex.min.js', 'katex/katex.min.js'],
  ['katex/dist/katex.min.css', 'katex/katex.min.css'],
  ['mermaid/dist/mermaid.min.js', 'mermaid/mermaid.min.js'],
  ['chart.js/dist/chart.umd.js', 'chart/chart.umd.js'],
]
for (const [source, target] of assets) {
  const dest = join(vendor, target)
  mkdirSync(dirname(dest), { recursive: true })
  cpSync(join(nm, source), dest)
}
const grammarAssets = [
  ['highlightjs/carve.js', 'hljs/carve.js'],
  ['highlightjs/delimited.js', 'hljs/delimited.js'],
  ['themes/carve-code.css', 'hljs/carve-code.css'],
  ['shiki/table-tokens.css', 'hljs/table-tokens.css'],
]
for (const [source, target] of grammarAssets) cpSync(join(carveGrammars, source), join(vendor, target))
cpSync(join(nm, 'katex/dist/fonts'), join(vendor, 'katex/fonts'), {
  recursive: true,
  filter: (source) => !/\.(?:ttf|woff)$/.test(source),
})
console.log(`Copied ${assets.length + grammarAssets.length} browser assets and KaTeX fonts`)
mkdirSync(join(root, 'syntaxes'), { recursive: true })
const grammar = JSON.parse(readFileSync(join(carveGrammars, 'textmate', 'carve.tmLanguage.json'), 'utf8'))
// Orca caps each syntax artifact at 1 MiB. Keep upstream's core patterns and use
// marker scopes for generated container contexts that expand the grammar past 9 MiB.
const markerPatterns = {
  figure_group: { match: '^\\s*:{3,} +figure\\s*$', name: 'meta.figure-group.carve' },
  caption_literal_after_container: { match: '^\\s*\\^ +.+$', name: 'meta.caption.carve' },
  admonition: { match: '^\\s*:{3,}(?: +[A-Za-z][\\w-]*)?(?: +"[^"]*")?\\s*$', name: 'meta.admonition.carve' },
  blockquote: { match: '^\\s*>+(?= |$)', name: 'punctuation.definition.quote.carve' },
  footnote_def: { match: '^\\[\\^[^]]+\\]:', name: 'punctuation.definition.footnote.carve' },
  list_block: { match: '^\\s*(?:[-*]|[0-9]+[.)])(?= +\\S)', name: 'punctuation.definition.list.carve' },
}
const omitted = new Set(['empty_quote_after_break', 'quoted_item_lazy_lines', 'quoted_item_context'])
grammar.patterns = grammar.patterns.filter(pattern => !omitted.has(pattern.include?.slice(1)))
Object.assign(grammar.repository, markerPatterns)
const needed = new Set()
function includes(value) {
  if (Array.isArray(value)) { for (const item of value) includes(item); return }
  if (!value || typeof value !== 'object') return
  if (typeof value.include === 'string' && value.include.startsWith('#')) {
    const name = value.include.slice(1)
    if (!needed.has(name) && grammar.repository[name]) {
      needed.add(name)
      includes(grammar.repository[name])
    }
  }
  for (const child of Object.values(value)) includes(child)
}
includes(grammar.patterns)
includes(grammar.injections)
grammar.repository = Object.fromEntries([...needed].sort().map(name => [name, grammar.repository[name]]))
writeFileSync(join(root, 'syntaxes', 'carve.tmLanguage.json'), JSON.stringify(grammar) + '\n')
function revision(dir) {
  try {
    return execFileSync('git', ['-C', dir, 'describe', '--tags', '--exact-match', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  }
}
writeFileSync(join(vendor, 'SOURCES.json'), JSON.stringify({
  'carve-js': revision(carveJs),
  'carve-css': revision(carveCss),
  'carve-grammars': revision(carveGrammars),
}, null, 2) + '\n')

const notices = ['Third-party license texts for runtime assets and build dependencies\n']
for (const [name, dir] of [['carve-js', carveJs], ['carve-css', carveCss], ['carve-grammars', carveGrammars]]) {
  notices.push(`\n${name}\n${readFileSync(join(dir, 'LICENSE'), 'utf8')}`)
}
function packageDirs(nodeModules) {
  if (!existsSync(nodeModules)) return []
  const dirs = []
  for (const entry of readdirSync(nodeModules, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue
    const path = join(nodeModules, entry.name)
    if (entry.name.startsWith('@')) {
      for (const scoped of readdirSync(path, { withFileTypes: true })) if (scoped.isDirectory()) dirs.push(join(path, scoped.name))
    } else dirs.push(path)
  }
  return dirs
}
const queue = packageDirs(nm)
while (queue.length) {
  const dir = queue.shift()
  queue.push(...packageDirs(join(dir, 'node_modules')))
  const manifestPath = join(dir, 'package.json')
  if (!existsSync(manifestPath)) continue
  const pkg = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const license = readdirSync(dir).find(name => /^(?:licen[cs]e|copying|notice)(?:\..*)?$/i.test(name))
  notices.push(`\n${pkg.name} ${pkg.version} (${pkg.license ?? 'see package'})\n${license ? readFileSync(join(dir, license), 'utf8') : 'No separate license file in the installed package.\n'}`)
}
writeFileSync(join(root, 'THIRD_PARTY_NOTICES.txt'), notices.join('\n'))
console.log('Updated THIRD_PARTY_NOTICES.txt')
