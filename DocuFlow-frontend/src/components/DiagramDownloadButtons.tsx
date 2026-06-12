import { useState } from 'react'
import type { DiagramModel } from '../types/api'
import { downloadDiagramMermaid, downloadDiagramPng } from '../utils/diagramExport'

interface DiagramDownloadButtonsProps {
  projectName: string
  diagram: Pick<DiagramModel, 'id' | 'source'> & { title?: string | null }
}

export function DiagramDownloadButtons({
  projectName,
  diagram,
}: DiagramDownloadButtonsProps) {
  const [isExportingPng, setIsExportingPng] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handlePngDownload = async () => {
    setIsExportingPng(true)
    setError(null)
    try {
      await downloadDiagramPng(projectName, diagram)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PNG download failed.')
    } finally {
      setIsExportingPng(false)
    }
  }

  return (
    <div className="diagram-download-actions">
      <button
        type="button"
        className="diagram-download-btn diagram-download-btn-primary"
        onClick={handlePngDownload}
        disabled={isExportingPng}
        title="Download PNG image"
      >
        {isExportingPng ? '…' : '.png'}
      </button>
      <button
        type="button"
        className="diagram-download-btn"
        onClick={() => downloadDiagramMermaid(projectName, diagram)}
        title="Download Mermaid source"
      >
        .mmd
      </button>
      {error && <span className="diagram-download-error">{error}</span>}
    </div>
  )
}
