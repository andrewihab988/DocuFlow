import {
  diagramFilename,
  downloadBlob,
  downloadMarkdown,
  downloadText,
  slugify,
} from './download'
import {
  renderMermaidSvg,
} from './mermaidRender'
import type { DiagramModel } from '../types/api'

const MERMAID_BLOCK_PATTERN = /```mermaid\s*\n([\s\S]*?)```/g
const EXPORT_BG = '#0c1018'
const CAPTURE_TIMEOUT_MS = 25_000
const MAX_CANVAS_HEIGHT = 10_000
const MAX_CANVAS_AREA = 16_000_000
export const DIAGRAM_EXPORT_SCALE = 3
/** Word embeds — slightly lower scale to keep page count reasonable. */
export const WORD_EXPORT_SCALE = 2
const DIAGRAM_EXPORT_MAX_WIDTH = 3200
const DIAGRAM_EXPORT_MIN_WIDTH = 1400

/** @deprecated Use DIAGRAM_EXPORT_SCALE */
export const DOCUMENT_EXPORT_SCALE = DIAGRAM_EXPORT_SCALE

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), ms)
    promise
      .then((value) => {
        window.clearTimeout(timer)
        resolve(value)
      })
      .catch((error) => {
        window.clearTimeout(timer)
        reject(error)
      })
  })
}

function prepareSvgMarkup(
  svgMarkup: string,
  options?: { minWidth?: number },
): { markup: string; width: number; height: number } {
  const parser = new DOMParser()
  const doc = parser.parseFromString(svgMarkup, 'image/svg+xml')
  if (doc.querySelector('parsererror')) {
    throw new Error('Invalid diagram SVG.')
  }

  const svg = doc.documentElement
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  svg.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink')

  let width = 1200
  let height = 800
  let viewBoxWidth = 0
  let viewBoxHeight = 0

  const viewBox = svg.getAttribute('viewBox')
  if (viewBox) {
    const parts = viewBox.split(/\s+/).map(Number)
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      viewBoxWidth = parts[2]
      viewBoxHeight = parts[3]
      width = viewBoxWidth
      height = viewBoxHeight
    }
  }

  const attrWidth = parseFloat(svg.getAttribute('width') ?? '')
  const attrHeight = parseFloat(svg.getAttribute('height') ?? '')
  // On-screen SVG is often scaled to a narrow container; prefer viewBox for export.
  if (Number.isFinite(attrWidth) && attrWidth > 0) {
    if (viewBoxWidth <= 0 || attrWidth >= viewBoxWidth * 0.75) {
      width = attrWidth
    }
  }
  if (Number.isFinite(attrHeight) && attrHeight > 0) {
    if (viewBoxHeight <= 0 || attrHeight >= viewBoxHeight * 0.75) {
      height = attrHeight
    }
  }

  const minWidth = options?.minWidth
  if (minWidth && width < minWidth) {
    const upscale = minWidth / width
    width = minWidth
    height = Math.ceil(height * upscale)
  }

  const pixelWidth = Math.max(1, Math.ceil(width))
  const pixelHeight = Math.max(1, Math.ceil(height))
  svg.setAttribute('width', String(pixelWidth))
  svg.setAttribute('height', String(pixelHeight))
  svg.removeAttribute('style')

  return {
    markup: new XMLSerializer().serializeToString(svg),
    width: pixelWidth,
    height: pixelHeight,
  }
}

async function loadSvgImage(
  markup: string,
  width: number,
  height: number,
): Promise<HTMLImageElement> {
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
  const img = new Image()
  img.decoding = 'async'

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('Failed to load SVG image.'))
    img.src = dataUrl
  })

  await img.decode().catch(() => undefined)

  // Force the rasterizer to use our prepared export dimensions, not cramped
  // naturalWidth/Height from a browser-scaled SVG.
  img.width = width
  img.height = height
  return img
}

async function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('PNG export failed.'))),
      mimeType,
      quality,
    )
  })
}

function limitCanvasScale(
  width: number,
  height: number,
  scale: number,
  maxWidth = DIAGRAM_EXPORT_MAX_WIDTH,
): number {
  let effectiveScale = scale
  if (width * effectiveScale > maxWidth) {
    effectiveScale = maxWidth / width
  }
  if (height * effectiveScale > MAX_CANVAS_HEIGHT) {
    effectiveScale = Math.min(effectiveScale, MAX_CANVAS_HEIGHT / height)
  }
  const area = width * height * effectiveScale * effectiveScale
  if (area > MAX_CANVAS_AREA) {
    effectiveScale = Math.min(effectiveScale, Math.sqrt(MAX_CANVAS_AREA / (width * height)))
  }
  return Math.max(0.25, effectiveScale)
}

async function drawSvgToCanvas(
  svgMarkup: string,
  scale: number,
  maxWidth = DIAGRAM_EXPORT_MAX_WIDTH,
  minWidth?: number,
): Promise<HTMLCanvasElement> {
  const { markup, width, height } = prepareSvgMarkup(svgMarkup, { minWidth })
  const img = await loadSvgImage(markup, width, height)

  const exportScale = limitCanvasScale(width, height, scale, maxWidth)

  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * exportScale)
  canvas.height = Math.ceil(height * exportScale)
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas is not available.')
  }

  ctx.fillStyle = EXPORT_BG
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingEnabled = exportScale < 1
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas
}

async function rasterizeSvgMarkup(
  svgMarkup: string,
  scale: number,
  mimeType: 'image/png' | 'image/jpeg',
  quality?: number,
  maxWidth = DIAGRAM_EXPORT_MAX_WIDTH,
  minWidth = DIAGRAM_EXPORT_MIN_WIDTH,
): Promise<Blob | string> {
  const canvas = await drawSvgToCanvas(svgMarkup, scale, maxWidth, minWidth)
  if (mimeType === 'image/jpeg') {
    return canvas.toDataURL('image/jpeg', quality ?? 0.92)
  }
  return canvasToBlob(canvas, 'image/png')
}

async function rasterizeDiagramFromSource(
  source: string,
  scale: number,
): Promise<Blob> {
  const freshSvg = await renderMermaidSvg(source)
  const result = await withTimeout(
    rasterizeSvgMarkup(freshSvg, scale, 'image/png'),
    CAPTURE_TIMEOUT_MS,
    'Diagram capture timed out.',
  )
  if (result instanceof Blob) return result
  throw new Error('PNG export failed.')
}

/** High-quality rasterization for Word export and embedded markdown images. */
async function rasterizeDiagramForDocumentExport(
  _diagramId: string,
  source: string,
  scale: number,
): Promise<string> {
  const blob = await rasterizeDiagramFromSource(source, scale)
  return blobToDataUrl(blob)
}

/** High-quality PNG download — always renders fresh full-size SVG. */
async function rasterizeDiagramForDownload(
  source: string,
  scale: number,
): Promise<Blob> {
  return rasterizeDiagramFromSource(source, scale)
}

export async function svgMarkupToPngBlob(
  svg: string,
  scale = DIAGRAM_EXPORT_SCALE,
): Promise<Blob> {
  const result = await rasterizeSvgMarkup(svg, scale, 'image/png')
  if (result instanceof Blob) return result
  throw new Error('PNG export failed.')
}

export async function renderDiagramSvg(source: string): Promise<string> {
  return renderMermaidSvg(source)
}

export async function renderDiagramPngBlob(
  source: string,
  scale = DIAGRAM_EXPORT_SCALE,
): Promise<Blob> {
  return rasterizeDiagramForDownload(source, scale)
}

export async function downloadDiagramPng(
  projectName: string,
  diagram: Pick<DiagramModel, 'id' | 'source'> & { title?: string | null },
): Promise<void> {
  const blob = await renderDiagramPngBlob(diagram.source)
  const filename = diagramFilename(projectName, diagram.id, diagram.title, 'png')
  downloadBlob(filename, blob)
}

export function downloadDiagramMermaid(
  projectName: string,
  diagram: Pick<DiagramModel, 'id' | 'source'> & { title?: string | null },
): void {
  const filename = diagramFilename(projectName, diagram.id, diagram.title, 'mmd')
  downloadText(filename, diagram.source, 'text/plain;charset=utf-8')
}

export function downloadDocumentationMarkdown(
  projectName: string,
  documentation: string,
  suffix = 'documentation',
): void {
  const filename = `${slugify(projectName)}-${suffix}.md`
  downloadMarkdown(filename, documentation)
}

export async function embedDiagramImagesInMarkdown(
  markdown: string,
  diagrams: DiagramModel[],
  options?: {
    scale?: number
    diagramIds?: string[]
    onProgress?: (current: number, total: number) => void
  },
): Promise<string> {
  const scale = options?.scale ?? DIAGRAM_EXPORT_SCALE
  const blocks = [...markdown.matchAll(MERMAID_BLOCK_PATTERN)]

  if (blocks.length === 0) {
    return markdown
  }

  let result = markdown
  for (let index = 0; index < blocks.length; index += 1) {
    const match = blocks[index]
    const blockSource = match[1]?.trim() ?? ''
    const diagramId = options?.diagramIds?.[index] ?? `diagram-${index}`
    const diagram = diagrams.find((item) => item.id === diagramId)
    const source = diagram?.source ?? blockSource

    if (!match[0]) continue

    const label = diagram?.title ?? diagramId
    options?.onProgress?.(index + 1, blocks.length)

    if (!source) {
      result = result.replace(
        match[0],
        `\n> _Diagram "${label}" could not be rendered for export._\n`,
      )
      continue
    }

    try {
      const dataUrl = await rasterizeDiagramForDocumentExport(diagramId, source, scale)
      result = result.replace(match[0], `\n![${label}](${dataUrl})\n`)
    } catch {
      result = result.replace(
        match[0],
        `\n> _Diagram "${label}" could not be rendered for export._\n`,
      )
    }
  }

  return result
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

export async function downloadAllDiagramsPngZip(
  projectName: string,
  diagrams: DiagramModel[],
): Promise<void> {
  const JSZip = (await import('jszip')).default
  const zip = new JSZip()

  for (const diagram of diagrams) {
    const blob = await renderDiagramPngBlob(diagram.source)
    const filename = diagramFilename(projectName, diagram.id, diagram.title, 'png')
    zip.file(filename, blob)
  }

  const blob = await zip.generateAsync({ type: 'blob' })
  downloadBlob(`${slugify(projectName)}-diagrams.zip`, blob)
}

export async function downloadAllDiagramsMarkdown(
  projectName: string,
  diagrams: DiagramModel[],
): Promise<void> {
  const parts = diagrams.map((diagram) => {
    const heading = diagram.title ?? diagram.id
    return `## ${heading} (${diagram.id})\n\n\`\`\`mermaid\n${diagram.source}\n\`\`\``
  })

  const content = `# ${projectName} — Diagrams\n\n${parts.join('\n\n')}\n`
  downloadMarkdown(`${slugify(projectName)}-diagrams.md`, content)
}
