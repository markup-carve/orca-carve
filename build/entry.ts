// Browser entry: carve-js root API plus the CLI's standard-extension registry, exposed as the `carveOrca` global.
import { renderWithDocumentTransforms, VERSION, SPEC_VERSION } from '../../carve-js/public/index.ts'
import { registration } from '../../carve-js/cli/standard-extensions.ts'

// Diagram fences (mermaid, d2, ...) need client libraries the closed frame cannot load, so they stay code blocks.
export const PREVIEW_EXTENSIONS = [
  'carve.details',
  'carve.spoiler',
  'carve.tabs',
  'carve.codeGroup',
  'carve.codeCallouts',
  'carve.listTable',
  'carve.colorSwatch',
  'carve.semanticSpan',
  'carve.glossary',
  'carve.index',
  'carve.cite',
  'carve.wiki',
  'carve.tocPlacement',
  'carve.mathBlock',
  'carve.imgFence.image',
  'carve.imgFence.img',
  'carve.headingReference',
]

const registered = registration(PREVIEW_EXTENSIONS, new Map(), true)

export interface PreviewResult {
  html: string
  diagnostics: readonly { code?: string, message?: string, severity?: string }[]
}

export function renderPreview(source: string): PreviewResult {
  const out = renderWithDocumentTransforms(source, registered.transforms, {
    extensions: registered.extensions,
    renderers: registered.renderers,
  }) as { html: string, diagnostics?: PreviewResult['diagnostics'] }
  return { html: out.html, diagnostics: out.diagnostics ?? [] }
}

export const version = { engine: VERSION, spec: SPEC_VERSION }
