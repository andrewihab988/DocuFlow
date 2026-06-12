import { useMemo, useState } from 'react'
import type { DiagramModel } from '../types/api'
import {
  contentForView,
  findMermaidBlocks,
  getDiagramIdsForView,
  type DocView,
} from '../utils/splitDocumentation'

interface DocumentDownloadBarProps {
  projectName: string
  documentation: string
  diagrams: DiagramModel[]
  activeView: DocView
}

type ExportKind = 'docx' | 'diagrams'

export function DocumentDownloadBar({
  projectName,
  documentation,
  diagrams,
  activeView,
}: DocumentDownloadBarProps) {
  const [exporting, setExporting] = useState<ExportKind | null>(null)
  const [exportStatus, setExportStatus] = useState<string | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)

  const currentMarkdown = contentForView(documentation, activeView) ?? documentation
  const exportDiagramIds = useMemo(() => {
    if (activeView === 'full') {
      return findMermaidBlocks(documentation).map((block) => block.id)
    }
    return getDiagramIdsForView(documentation, activeView) ?? []
  }, [documentation, activeView])
  const suffix =
    activeView === 'full' ? 'documentation' : `${activeView}-documentation`

  const runExport = async (kind: ExportKind, action: () => Promise<void>) => {
    setExporting(kind)
    setExportStatus(null)
    setExportError(null)
    try {
      await action()
    } catch (error) {
      setExportError(
        error instanceof Error ? error.message : 'Export failed. Please try again.',
      )
    } finally {
      setExporting(null)
      setExportStatus(null)
    }
  }

  return (
    <div className="download-bar">
      <span className="download-bar-label">Download</span>
      <div className="download-bar-actions">
        <button
          type="button"
          className="download-btn download-btn-primary"
          disabled={exporting !== null}
          onClick={() =>
            runExport('docx', async () => {
              const { downloadDocumentationDocx } = await import('../utils/documentExport')
              await downloadDocumentationDocx(
                projectName,
                currentMarkdown,
                diagrams,
                suffix,
                exportDiagramIds,
                setExportStatus,
              )
            })
          }
        >
          {exporting === 'docx' ? exportStatus ?? 'Exporting…' : 'Word (.docx)'}
        </button>
        {diagrams.length > 0 && (
          <button
            type="button"
            className="download-btn"
            disabled={exporting !== null}
            onClick={() =>
              runExport('diagrams', async () => {
                const { downloadAllDiagramsPngZip } = await import('../utils/diagramExport')
                await downloadAllDiagramsPngZip(projectName, diagrams)
              })
            }
          >
            {exporting === 'diagrams' ? 'Exporting…' : 'All diagrams (.zip)'}
          </button>
        )}
      </div>
      {exportError && <p className="download-bar-error">{exportError}</p>}
    </div>
  )
}
