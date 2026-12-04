# Development

## Build

Use Node LTS. The browser assets in `vendor/` come from pinned packages in `build/package-lock.json` and local checkouts of carve-js, carve-css, and carve-grammars. The build writes their source commits to `vendor/SOURCES.json`. `.carve-deps.json` declares the three upstreams as vendored, so the markup-carve release tooling orders this plugin after them in a release wave.

```sh
npm ci
npm ci --prefix build
CARVE_JS=/path/to/carve-js CARVE_CSS=/path/to/carve-css CARVE_GRAMMARS=/path/to/carve-grammars npm run build
```

The checkout paths default to sibling directories of this repository. Orca caps each syntax artifact at 1 MiB, so the build keeps upstream's core TextMate patterns and uses marker scopes for generated container contexts. Rebuild and review `vendor/`, `syntaxes/`, `vendor/SOURCES.json`, and `THIRD_PARTY_NOTICES.txt` when updating an upstream source. The weekly upstream drift workflow rebuilds from the three upstream main branches and reports changed vendor or syntax files.

## Test and preview

```sh
npm test
npm run validate:manifest
npx playwright install chromium
npm run test:browser
orca plugin validate .
orca plugin check .
orca plugin dev watch . --check
```

The manifest check fetches the published schema named by `orca-plugin.json` and checks each referenced path and image limit. The browser test serves the editor page with a small Orca stub and renders the showcase fixture in dark and light themes. Use `orca plugin shot . --editor /path/to/file.crv` to capture a preview in Orca. `orca plugin dev watch .` reloads the local plugin after edits. If Orca asks for a new approval fingerprint, review the request and approve it manually.

## Release

The Orca plugin directory discovers this repository through its `orca-plugin` GitHub topic and `vX.Y.Z` tags. Before tagging, move the relevant entries from `[Unreleased]` into a version section in `CHANGELOG.md`, update `version` in `orca-plugin.json`, and run the checks above. A pushed matching tag starts `.github/workflows/release.yml`, which repeats CI and creates an unpublished GitHub draft release with notes from that version's changelog section. Review the draft before publishing it. Do not publish a release or create a release tag without explicit authorization.
