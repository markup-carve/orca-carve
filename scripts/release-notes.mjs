import { readFileSync, writeFileSync } from 'node:fs'

const tag = process.argv[2]
if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error('Expected a vX.Y.Z tag')
const version = JSON.parse(readFileSync('orca-plugin.json', 'utf8')).version
if (tag !== `v${version}`) throw new Error(`${tag} differs from manifest version ${version}`)
const changelog = readFileSync('CHANGELOG.md', 'utf8')
const start = `## [${version}]`
const from = changelog.indexOf(start)
if (from < 0) throw new Error(`Missing ${start} in CHANGELOG.md`)
const headingEnd = changelog.indexOf('\n', from)
if (headingEnd < 0) throw new Error(`Incomplete ${start} section`)
const next = changelog.indexOf('\n## [', from + start.length)
const notes = changelog.slice(headingEnd + 1, next < 0 ? undefined : next).trim()
if (!notes) throw new Error(`Empty ${start} section`)
writeFileSync(process.argv[3] || 'release-notes.md', `${notes}\n`)
console.log(`Checked ${tag} and extracted CHANGELOG notes`)
