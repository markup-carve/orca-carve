import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import vm from 'node:vm'
import { rawCode } from '../editor/features/copy.js'
import { matchRanges } from '../editor/features/find.js'
import { nearestBlockIndex, scrollAdjustment } from '../editor/features/scroll.js'
import { imageReason } from '../editor/features/images.js'
import { reservedClasses } from '../editor/features/markup.js'

test('copy strips callout markers and keeps source lines', () => {
  const code = { dataset: {}, cloneNode: () => {
    let removed = false
    const text = { nodeType: 3, textContent: 'let a = 1 ' }
    const marker = { previousSibling: text, remove() { removed = true } }
    return { get textContent() { return text.textContent + (removed ? '' : '1') + '\n' }, querySelectorAll: () => [marker] }
  } }
  assert.equal(rawCode(code), 'let a = 1\n')
  assert.equal(rawCode({ dataset: { rawCode: 'a  \n' } }), 'a  \n')
})
test('find returns case insensitive non-overlapping matches', () => {
  assert.deepEqual(matchRanges('Carve carve CARVE', 'carve'), [[0, 5], [6, 11], [12, 17]])
  assert.deepEqual(matchRanges('aaa', 'aa'), [[0, 2]])
  assert.deepEqual(matchRanges('İstanbul ist', 'ist'), [[9, 12]])
  assert.deepEqual(matchRanges('a+b a+b', 'a+b'), [[0, 3], [4, 7]])
  assert.deepEqual(matchRanges('aaa', ''), [])
})
test('scroll chooses the nearest preceding block', () => {
  assert.equal(nearestBlockIndex([-400, -20, 80]), 1)
  assert.equal(nearestBlockIndex([30, 80]), 0)
  assert.equal(scrollAdjustment(18, 54), 36)
})
test('image sources get a local, remote, or visible path', () => {
  assert.equal(imageReason('data:image/png;base64,abc'), null)
  assert.match(imageReason('https://example.com/a.png'), /Remote/)
  assert.match(imageReason('figures/a.png'), /Relative/)
})
test('registered extensions render without diagnostics', () => {
  const context = { TextEncoder, TextDecoder, URL, structuredClone }
  vm.runInNewContext(readFileSync(new URL('../vendor/carve-preview.js', import.meta.url), 'utf8'), context)
  const render = context.carveOrca.renderPreview
  const examples = [
    ['```mermaid\ngraph TD\n A-->B\n```', 'class="mermaid"'],
    ['```chart\n{"type":"bar","data":{"labels":["A"],"datasets":[{"data":[1]}]}}\n```', 'class="chart"'],
    ['{chart=bar}\n|= Quarter |= North |\n| Q1 | 120 |', '<figure class="chart-figure">'],
    ['```math\nx^2\n```', 'class="math display"'],
    ['Inline $`x^2` and $5 in prose.', 'class="math inline"'],
    ['::: details "More"\nText.\n:::', '<details>'],
    ['::: code-group\n```js [npm]\nconst x = 1\n```\n:::', 'code-group'],
    ['```js\nlet a = 1 <1>\n```\n<1> The answer\n', 'class="callout"'],
    ['::: toc\n:::\n\n= Heading', 'class="toc"'],
    ['Use :term[HTTP].\n\n::: glossary\n:: HTTP\n: HyperText Transfer Protocol.\n:::', 'class="glossary"'],
  ]
  for (const [source, expected] of examples) {
    const result = render(source)
    assert.deepEqual([...result.diagnostics], [], source)
    assert.ok(result.html.includes(expected), `${expected} missing from ${result.html}`)
  }
  assert.equal(render('{{ ch.crv }}\n').suppressedDiagnostics, 0)
  assert.equal(render('{{ ch.crv }}\n'.repeat(101)).suppressedDiagnostics, 2)
  assert.ok(render('Costs $5 and $10 total.').html.includes('$5 and $10'))
})

test('showcase and adapted constructs fixtures render without diagnostics', () => {
  const context = { TextEncoder, TextDecoder, URL, structuredClone }
  vm.runInNewContext(readFileSync(new URL('../vendor/carve-preview.js', import.meta.url), 'utf8'), context)
  for (const name of ['showcase', 'constructs']) {
    const source = readFileSync(new URL(`./fixtures/${name}.crv`, import.meta.url), 'utf8')
    assert.deepEqual([...context.carveOrca.renderPreview(source).diagnostics], [], name)
  }
})

test('every class the preview uses for itself is reserved', () => {
  const editor = new URL('../editor/', import.meta.url)
  const files = ['preview.js', 'preview.css', ...readdirSync(new URL('features/', editor)).map(name => `features/${name}`)]
  const used = files.flatMap(name => readFileSync(new URL(name, editor), 'utf8').match(/\bpreview-[a-z]+(?:-[a-z]+)*/g) ?? [])
  assert.ok(used.length)
  assert.deepEqual([...new Set(used)].filter(name => !reservedClasses.has(name)), [])
})
