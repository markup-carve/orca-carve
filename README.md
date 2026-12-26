# Carve Preview for Orca

[![CI](https://img.shields.io/github/actions/workflow/status/markup-carve/orca-carve/ci.yml?branch=main&label=CI)](https://github.com/markup-carve/orca-carve/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/markup-carve/orca-carve)](https://github.com/markup-carve/orca-carve/releases/latest)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Live [Carve](https://markup-carve.github.io/carve/) rendering and source highlighting for `.crv` files in Orca.

![Carve Preview in Orca's dark theme](images/screenshot-dark.png)

## Install

Carve Preview needs Orca 1.4.276 or newer. Install it from the Orca plugin directory, or from Git:

```sh
orca plugin install markup-carve/orca-carve
```

Open a `.crv` file and select **Preview** beside **Source**. The **New Carve document** command creates a file from the included template.

## Features

- TextMate highlighting in Source and a live rendered Preview.
- Highlighted code blocks with language labels and copy buttons; KaTeX math, Mermaid diagrams, and Chart.js charts.
- Tables, code groups, callouts, tabs, details, admonitions, task lists, footnotes, glossaries, and table of contents directives.
- Heading outline and links, in-page navigation, find, and HTML copy and export.
- The [Carve MCP server](https://github.com/markup-carve/carve-mcp) for agents Orca launches: lint, format, render and convert Carve.

The preview runs in Orca's sandbox with no file or network access. Includes cannot resolve, and images that need a file path or network connection appear as placeholders. See the [user guide](docs/guide.md) for details.

## Documentation

- [User guide](docs/guide.md)
- [Development and release](docs/development.md)
- [Changelog](CHANGELOG.md)
- [Third-party notices](THIRD_PARTY_NOTICES.txt)
