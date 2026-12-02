# orca-carve: Carve Preview for Orca

Adds a **Preview** view to `.crv` files in Orca. It renders the document with carve-js and styles it with carve-css. The preview updates as you type in the Source view.

It registers these standard extensions: details, spoiler, tabs, code groups, code callouts, list tables, color swatches, semantic spans, glossary, index, citations, wiki links, `::: toc` placement, math blocks, image fences and heading references. Diagram fences (Mermaid, D2 and the like) stay code blocks, because the sandboxed frame cannot load their libraries.

The editor sees only the document text, never its path. Includes do not resolve and relative images do not load.

## Build

`vendor/` holds the built bundle and stylesheet. To rebuild them from checkouts of carve-js and carve-css:

```sh
cd build && npm ci && cd ..
CARVE_JS=/path/to/carve-js CARVE_CSS=/path/to/carve-css node build/build.mjs
```

## Try it

```sh
orca plugin dev watch .
```
