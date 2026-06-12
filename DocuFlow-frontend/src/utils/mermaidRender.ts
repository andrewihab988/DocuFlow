import mermaid from 'mermaid'
import { MERMAID_THEME_CONFIG } from '../config/mermaidTheme'
import { trimMermaidSource } from './markdownRepair'
import { sanitizeMermaidSource } from './mermaidSanitize'

const RENDER_TIMEOUT_MS = 25_000

let initialized = false
let mutex: Promise<void> = Promise.resolve()

function ensureMermaid(): void {
  if (!initialized) {
    mermaid.initialize(MERMAID_THEME_CONFIG)
    initialized = true
  }
}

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

/** Serialize every mermaid.render call — concurrent renders hang the library. */
export async function renderMermaidSvg(source: string): Promise<string> {
  const previous = mutex
  let release!: () => void
  mutex = new Promise<void>((resolve) => {
    release = resolve
  })

  await previous

  try {
    ensureMermaid()
    const id = `mermaid-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
    const sanitized = sanitizeMermaidSource(trimMermaidSource(source))
    const svg = await withTimeout(
      mermaid.render(id, sanitized).then((result) => result.svg),
      RENDER_TIMEOUT_MS,
      'Diagram render timed out.',
    )
    return svg
  } finally {
    release()
  }
}

export function findRenderedDiagramSvg(diagramId: string): string | null {
  const svg = document.querySelector(
    `[data-diagram-id="${diagramId}"] .mermaid-container svg`,
  )
  return svg?.outerHTML ?? null
}

export function findDiagramContainer(diagramId: string): HTMLElement | null {
  return document.querySelector(
    `[data-diagram-id="${diagramId}"] .mermaid-container`,
  )
}
