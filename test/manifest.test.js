import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const manifest = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8'))

test('the MCP server follows the plugin release line and needs an Orca that reads it', () => {
  const line = manifest.version.split('.').slice(0, 2).join('.')
  assert.deepEqual(manifest.contributes.mcpServers, [
    { name: 'carve', command: 'npx', args: ['-y', `@markup-carve/carve-mcp@${line}`] },
  ])
  const [major, minor, patch] = manifest.engines.orca.match(/^>=(\d+)\.(\d+)\.(\d+)$/).slice(1).map(Number)
  // Orca reads contributes.mcpServers from 1.4.276 on.
  assert.ok(major > 1 || (major === 1 && (minor > 4 || (minor === 4 && patch >= 276))))
})
