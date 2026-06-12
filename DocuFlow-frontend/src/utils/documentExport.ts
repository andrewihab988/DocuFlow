import type { DiagramModel } from '../types/api'
import { exportDocumentDocx } from '../services/api'
import { downloadBlob, slugify } from './download'
import { embedDiagramImagesInMarkdown, DIAGRAM_EXPORT_SCALE } from './diagramExport'

export type ExportProgress = (message: string) => void

async function prepareMarkdownForExport(
  markdown: string,
  diagrams: DiagramModel[],
  diagramIds: string[],
  onProgress?: ExportProgress,
): Promise<string> {
  const diagramCount = [...markdown.matchAll(/```mermaid\s*\n([\s\S]*?)```/g)].length
  if (diagramCount === 0) {
    return markdown
  }

  onProgress?.(`Rendering diagram 0/${diagramCount}…`)

  return embedDiagramImagesInMarkdown(markdown, diagrams, {
    scale: DIAGRAM_EXPORT_SCALE,
    diagramIds,
    onProgress: (current, total) => {
      onProgress?.(`Rendering diagram ${current}/${total}…`)
    },
  })
}

export async function downloadDocumentationDocx(
  projectName: string,
  markdown: string,
  diagrams: DiagramModel[],
  suffix = 'documentation',
  diagramIds: string[] = [],
  onProgress?: ExportProgress,
): Promise<void> {
  const withImages = await prepareMarkdownForExport(
    markdown,
    diagrams,
    diagramIds,
    onProgress,
  )
  onProgress?.('Generating Word document…')

  const title = `${slugify(projectName)}-${suffix}`
  const blob = await exportDocumentDocx(withImages, title)
  downloadBlob(`${title}.docx`, blob)
}
