import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

test('published engine renders the release sample through the preview entry point', () => {
  const context = { TextEncoder, TextDecoder, URL, structuredClone }
  vm.runInNewContext(readFileSync(new URL('../vendor/carve-preview.js', import.meta.url), 'utf8'), context)
  const sources = JSON.parse(readFileSync(new URL('../vendor/SOURCES.json', import.meta.url), 'utf8'))
  assert.equal(context.carveOrca.version.engine, sources['carve-js'])

  const source = '= Release Check\n\n|= Name |= Qty |\n| Apples | 2 |\n\nA-->B <==> <=> literal.\n\n```js\nconst answer = 42\n```\n'
  const { html, diagnostics } = context.carveOrca.renderPreview(source)
  assert.deepEqual([...diagnostics], [])
  assert.match(html, /<section id="Release-Check">/)
  assert.match(html, /<th scope="col">Name<\/th>/)
  assert.match(html, /<td>Apples<\/td><td>2<\/td>/)
  assert.match(html, /A→B ⇔ &lt;=&gt; literal/)
  assert.match(html, /<code class="language-js">const answer = 42/)
})
