# Carve Preview for Orca

![Carve Preview in Orca's dark theme](images/screenshot-dark.png)

This plugin adds a Preview view to `.crv` files in Orca. It renders the current Source buffer with carve-js and updates as you type.

The preview has syntax highlighting for common languages, Carve, CSV and TSV. Code blocks have a language label and copy button. KaTeX renders math, Mermaid renders diagrams, and Chart.js renders chart fences. The preview also has a heading outline, heading links, in-page navigation, find, and HTML copy and export. Code groups, callouts, tabs, details, admonitions, tables, task lists, footnotes, glossary entries, and table of contents directives use the standard Carve renderers.

The sandbox gives the editor document text but no file path or file access. Includes cannot resolve, and relative images appear as placeholders. Remote images also appear as placeholders because the frame has no network access. External links open through Orca on desktop after a click. HTML export uses Orca's save dialog, so it is available in the desktop app. The editor uses no plugin capabilities.

The tab bar + menu and the command palette get "New Carve document", which starts from `templates/new.crv`.

## Build

`vendor/` contains the browser bundle, styles, fonts, and diagram libraries. Install the pinned build dependencies, then point the build at local carve-js and carve-css checkouts:

```sh
cd build && npm ci && cd ..
CARVE_JS=/path/to/carve-js CARVE_CSS=/path/to/carve-css node build/build.mjs
npm test
orca plugin validate .
orca plugin check .
```

The build copies browser assets into `vendor/`. Mermaid and Chart.js load only when a document contains their fences; KaTeX loads when math appears. See [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt) for licenses.

## Try it

```sh
orca plugin dev watch .
```
