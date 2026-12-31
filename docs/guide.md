# Carve Preview guide

## Install and open

Find **Carve Preview** in Orca's plugin directory, or install the repository from Git:

```sh
orca plugin install markup-carve/orca-carve
```

Open a `.crv` file. **Source** shows TextMate syntax highlighting. Select **Preview** to see the rendered document. Preview follows changes in the Source buffer. Use **New Carve document** from the tab menu or command palette to start from the bundled template.
The preview follows Orca's dark or light theme.

## Preview tools

Code fences show a language label and a **Copy** button. JavaScript, PHP, Carve, CSV, TSV, and other languages supported by the bundled highlighter receive syntax coloring. Inline and display math use KaTeX. Mermaid and chart fences render diagrams and Chart.js charts. A table with the attribute `chart=bar`, `chart=line` or `chart=pie` gets a chart above it. The first column holds the labels, and the other cells hold plain numbers. If a table cannot be drawn, it stays a table and a render note says why. The diagram libraries load when a document uses them.

The renderer also supports tables, code groups, callouts, tabs, details, admonitions, task lists, footnotes, glossary entries, and table of contents directives. Open the outline with the menu button at the top right. Heading link buttons copy an in-page link. Internal links scroll to their target. **Copy HTML** copies a standalone document; **Export HTML** saves one through Orca's desktop save dialog. Both include the latest edit and wait until its diagrams are drawn. They fail while the preview shows a render error. Images and relative links leave the preview as you wrote them, so a relative path resolves from the folder where you save the file.

## Agent tools

The plugin offers the [Carve MCP server](https://github.com/markup-carve/carve-mcp) to the agents Orca launches. Agents can use it to lint, format, render, import and upgrade Carve source. Find it as **carve** in **Settings → MCP servers** under **From plugins**, and choose which agents and workspaces use it.

Orca starts the server with `npx`, so the host needs Node.js 20.19 or newer. The first start downloads the newest 0.2 release of `@markup-carve/carve-mcp` from npm. The server is a separate process outside the preview sandbox. The plugin configures no file roots for it, so agents pass Carve source as text.

## Keyboard shortcuts

- **Ctrl+F** or **Cmd+F** opens Preview find.
- **Enter** moves to the next result; **Shift+Enter** moves to the previous result.
- **Escape** closes find.
- **Tab** reaches the toolbar, outline, heading links, and code copy buttons.

## Sandbox limits

Orca gives the preview the current document text, but no file path or file access. Carve includes cannot resolve. Relative images and links cannot open from the preview; relative images appear as placeholders and relative links are marked unavailable. The frame has no network access, so remote images appear as placeholders too. External web and mail links open through Orca after a click in the desktop app. HTML export uses Orca's desktop save dialog. The plugin requests no host API capabilities.
