# Development

## Build

Use Node LTS. The browser assets in `vendor/` come from pinned packages in `build/package-lock.json` and local checkouts of carve-js, carve-css, and carve-grammars. The build writes the release tag of each checkout to `vendor/SOURCES.json`, or its commit when no tag points at it. `.carve-deps.json` declares the three upstreams as vendored, so the markup-carve release tooling orders this plugin after them in a release wave.

```sh
npm ci
npm ci --prefix build
CARVE_JS=/path/to/carve-js CARVE_CSS=/path/to/carve-css CARVE_GRAMMARS=/path/to/carve-grammars npm run build
```

The checkout paths default to sibling directories of this repository. Orca caps each syntax artifact at 1 MiB, so the build uses carve-grammars' published compact TextMate grammar. Rebuild and review `vendor/`, `syntaxes/`, `vendor/SOURCES.json`, and `THIRD_PARTY_NOTICES.txt` when updating an upstream source. The weekly upstream drift workflow rebuilds from the latest upstream releases and reports changed vendor files, syntax files or notices.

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

The Orca plugin directory discovers this repository through its `orca-plugin` GitHub topic and `vX.Y.Z` tags. Before release, move the relevant entries from `[Unreleased]` into a dated version section in `CHANGELOG.md`, update `version` in `orca-plugin.json`, and prepare one draft GitHub release with a `vX.Y.Z` tag, main as its target, and notes from that changelog section. Dispatch `.github/workflows/release.yml` on main with version `X.Y.Z` and type `RELEASE vX.Y.Z` in its approval field. It repeats CI, checks the approval before creating the tag, then publishes the draft with the notes you wrote. The protected `release-approval` environment asks for a review before the tag exists, so read the draft before approving. If a run stops after creating the tag, dispatch the workflow again with the same version: it publishes the draft and leaves the tag where it is. Do not push a release tag manually.
