import { useEffect, useRef, useState } from 'react'
import { modifyDiagram, parseApiError, updateDiagram } from '../services/api'
import type { DiagramModel } from '../types/api'
import { renderMermaidSvg } from '../utils/mermaidRender'
import { DiagramDownloadButtons } from './DiagramDownloadButtons'

interface EditableMermaidDiagramProps {
  diagramId: string
  source: string
  title?: string | null
  diagramType?: string | null
  projectName: string
  documentation: string
  onUpdate: (documentation: string, diagrams: DiagramModel[]) => void
}

export function EditableMermaidDiagram({
  diagramId,
  source,
  title,
  diagramType,
  projectName,
  documentation,
  onUpdate,
}: EditableMermaidDiagramProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [draftSource, setDraftSource] = useState(source)
  const [aiInstruction, setAiInstruction] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [isAiModifying, setIsAiModifying] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isEditing) {
      setDraftSource(source)
    }
  }, [source, isEditing])

  const handleSave = async () => {
    setIsSaving(true)
    setError(null)
    try {
      const response = await updateDiagram(diagramId, documentation, draftSource)
      onUpdate(response.documentation, response.diagrams)
      setIsEditing(false)
    } catch (err) {
      setError(parseApiError(err))
    } finally {
      setIsSaving(false)
    }
  }

  const handleAiModify = async () => {
    if (!aiInstruction.trim()) return
    setIsAiModifying(true)
    setError(null)
    try {
      const response = await modifyDiagram({
        source: draftSource,
        modificationInstruction: aiInstruction.trim(),
        projectName,
        documentation,
        diagramId,
      })
      setDraftSource(response.source)
      if (response.documentation && response.diagrams) {
        onUpdate(response.documentation, response.diagrams)
      }
      setAiInstruction('')
    } catch (err) {
      setError(parseApiError(err))
    } finally {
      setIsAiModifying(false)
    }
  }

  const handleCancel = () => {
    setDraftSource(source)
    setAiInstruction('')
    setError(null)
    setIsEditing(false)
  }

  return (
    <div className="diagram-card" data-diagram-id={diagramId}>
      <div className="diagram-card-header">
        <div className="diagram-card-meta">
          {title && <span className="diagram-title">{title}</span>}
          <span className="diagram-id">{diagramId}</span>
          {diagramType && <span className="diagram-type-badge">{diagramType}</span>}
        </div>
        {!isEditing && (
          <div className="diagram-header-actions">
            <DiagramDownloadButtons
              projectName={projectName}
              diagram={{ id: diagramId, source, title }}
            />
            <button
              type="button"
              className="diagram-edit-btn"
              onClick={() => setIsEditing(true)}
            >
              Edit diagram
            </button>
          </div>
        )}
      </div>

      {isEditing ? (
        <div className="diagram-editor">
          <div className="diagram-editor-panes">
            <div className="diagram-editor-pane">
              <label className="field-label" htmlFor={`source-${diagramId}`}>
                Mermaid source
              </label>
              <textarea
                id={`source-${diagramId}`}
                className="diagram-source-input"
                value={draftSource}
                onChange={(e) => setDraftSource(e.target.value)}
                spellCheck={false}
              />
            </div>
            <div className="diagram-editor-pane">
              <span className="field-label">Live preview</span>
              <MermaidPreview chart={draftSource} />
            </div>
          </div>

          <div className="diagram-ai-row">
            <input
              type="text"
              className="field-input diagram-ai-input"
              placeholder="AI modify: e.g. Add a Redis cache between API and database"
              value={aiInstruction}
              onChange={(e) => setAiInstruction(e.target.value)}
              disabled={isAiModifying || isSaving}
            />
            <button
              type="button"
              className="diagram-secondary-btn"
              onClick={handleAiModify}
              disabled={!aiInstruction.trim() || isAiModifying || isSaving}
            >
              {isAiModifying ? 'Applying…' : 'AI modify'}
            </button>
          </div>

          {error && <p className="diagram-inline-error">{error}</p>}

          <div className="diagram-editor-actions">
            <button
              type="button"
              className="diagram-secondary-btn"
              onClick={handleCancel}
              disabled={isSaving || isAiModifying}
            >
              Cancel
            </button>
            <button
              type="button"
              className="diagram-primary-btn"
              onClick={handleSave}
              disabled={isSaving || isAiModifying || !draftSource.trim()}
            >
              {isSaving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </div>
      ) : (
        <MermaidPreview chart={source} />
      )}
    </div>
  )
}

function MermaidPreview({ chart }: { chart: string }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let cancelled = false

    const renderChart = async () => {
      try {
        const svg = await renderMermaidSvg(chart)
        if (!cancelled) {
          container.innerHTML = svg
          setError(null)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to render diagram')
        }
      }
    }

    renderChart()

    return () => {
      cancelled = true
    }
  }, [chart])

  if (error) {
    return (
      <div className="mermaid-error">
        <p className="mermaid-error-title">Diagram render error</p>
        <pre>{error}</pre>
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className="mermaid-container"
      role="img"
      aria-label="Mermaid diagram preview"
    />
  )
}
