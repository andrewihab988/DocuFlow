export function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'docuflow-export'
}

export function downloadBlob(filename: string, blob: Blob): void {
  if (!blob || blob.size === 0) {
    throw new Error('Export produced an empty file.')
  }

  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()

  window.setTimeout(() => {
    anchor.remove()
    URL.revokeObjectURL(url)
  }, 250)
}

export function downloadText(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8',
): void {
  downloadBlob(filename, new Blob([content], { type: mimeType }))
}

export function downloadMarkdown(filename: string, content: string): void {
  downloadText(filename, content, 'text/markdown;charset=utf-8')
}

export function diagramFilename(
  projectName: string,
  diagramId: string,
  title: string | null | undefined,
  extension: string,
): string {
  const slug = slugify(projectName)
  const label = title ? slugify(title) : diagramId
  return `${slug}-${label}.${extension}`
}
