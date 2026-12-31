# Changelog

All notable changes to Carve Preview for Orca are recorded here. This project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.2.3] - 2026-12-31

Exported HTML now holds the finished document with its images and links, and find matches text across formatting and line breaks.

### Fixes

- Copy HTML and Export HTML include the latest edit and finished charts, and keep images and relative links as you wrote them. They fail while the preview shows a render error, and try again after a failed style load (#16, #17, #20, #21).
- Find matches phrases that are partly formatted or run over a line break in the source, and draws each hit as one box (#18, #20).
- Mermaid 11.17.2 and KaTeX 0.18.11 fix published security advisories, among them diagrams that never finish drawing (#21).
- An invalid Mermaid diagram leaves no error graphic behind. A library that failed to load is loaded again by the next render (#15).
- `{selected}` on a tab applies in an open preview, and links reach ids with a percent sign (#13).
- Code blocks with many callout markers no longer freeze the preview (#18).
- The outline leaves out footnote numbers (#21).

### Improvements

- The preview follows Carve 0.2.5 and carve-grammars 0.2.11. A table marked `{chart=bar}`, `{chart=line}` or `{chart=pie}` gets a chart above it. Uncolored series and slices get distinct colors (#22).
- The render notes say how many more notes are not listed (#14).

**Full Changelog**: https://github.com/markup-carve/orca-carve/compare/v0.2.2...v0.2.3

## [0.2.2] - 2026-12-27

Agents that Orca launches can now lint, format and convert Carve, and the preview follows Carve 0.2.3.

### Fixes

- The preview applies attribute blocks on `:::` openers and code fences, such as `::: note {#id .wide}`, as Carve 0.2.3 defines them (#11).
- Classes and ids in a document no longer clash with the preview's own. Blocks named `chart`, `math` or `toolbar`, for example, keep their content, position and place in the exported HTML (#11, #12).
- Mermaid diagrams and image placeholders keep their id and other attributes, so links to them work (#11, #12).
- The outline and heading links work for sections. Outline, links and find open the tab that holds the target, and the selected tab survives edits and export (#12).
- Remote images no longer start to load before their placeholder appears (#12).

### Improvements

- Offer the [Carve MCP server](https://github.com/markup-carve/carve-mcp) to the agents Orca launches. Choose the agents under Settings, MCP servers. The plugin now needs Orca 1.4.276 or newer, and Orca asks you to approve this update because the server runs outside the preview sandbox (#10).
- Update the embedded renderer to [carve-js 0.2.3](https://github.com/markup-carve/carve-js/releases/tag/0.2.3) and the highlighting in Source and code blocks to [carve-grammars v0.2.9](https://github.com/markup-carve/carve-grammars/releases/tag/v0.2.9) (#11).

**Full Changelog**: https://github.com/markup-carve/orca-carve/compare/v0.2.1...v0.2.2

## [0.2.1] - 2026-12-12

### Fixes

- Restore preview rendering with the published [carve-js 0.2.1](https://github.com/markup-carve/carve-js/releases/tag/0.2.1) API (#8).

### Improvements

- Update the embedded Carve renderer to 0.2.1 and source highlighting to [carve-grammars v0.2.2](https://github.com/markup-carve/carve-grammars/releases/tag/v0.2.2). The CSS source is [carve-css 0.2.1](https://github.com/markup-carve/carve-css/releases/tag/0.2.1).

**Full Changelog**: https://github.com/markup-carve/orca-carve/compare/v0.2.0...v0.2.1

## [0.2.0] - 2026-12-04

First release: a Carve 0.2 preview and source highlighting for `.crv` files in Orca.

### Added

- Preview editor for `.crv` files with live rendering, code highlighting and copy buttons, math, Mermaid diagrams, charts, rich blocks, and an outline (#1).
- Find, heading links, HTML copy and export, and a new document template (#1).
- Carve source highlighting in the Source view using the compact grammar from carve-grammars v0.2.1, and a listing icon and cover (#2).
- Relative and remote images show placeholders when Orca's sandbox cannot load them (#1).
- Relative links are marked unavailable in the preview (#1).

**Full Changelog**: https://github.com/markup-carve/orca-carve/commits/v0.2.0
