import type { DiagramModel } from '../types/api'
import type { DocView } from '../utils/splitDocumentation'
import { getDiagramIdsForView } from '../utils/splitDocumentation'
import { EditableMermaidDiagram } from './EditableMermaidDiagram'

interface SectionDiagramsProps {
  view: DocView
  documentation: string
  diagrams: DiagramModel[]
  projectName: string
  className?: string
  onDiagramUpdate: (documentation: string, diagrams: DiagramModel[]) => void
}

export function SectionDiagrams({
  view,
  documentation,
  diagrams,
  projectName,
  className,
  onDiagramUpdate,
}: SectionDiagramsProps) {
  if (view === 'full') return null

  const ids = getDiagramIdsForView(documentation, view) ?? []
  const sectionDiagrams = ids
    .map((id) => diagrams.find((diagram) => diagram.id === id))
    .filter((diagram): diagram is DiagramModel => diagram !== undefined)

  if (sectionDiagrams.length === 0) {
    return (
      <div className="section-diagrams-empty">
        <p className="section-diagrams-empty-title">No {view.toUpperCase()} diagrams found</p>
        <p className="section-diagrams-empty-text">
          Regenerate the document or switch to <strong>Full document</strong> to review all
          diagrams. Architecture and sequence diagrams should appear in the HLD section.
        </p>
      </div>
    )
  }

  return (
    <div className={['section-diagrams', className].filter(Boolean).join(' ')}>
      <h3 className="section-diagrams-title">{view.toUpperCase()} diagrams</h3>
      <p className="section-diagrams-subtitle">
        Edit architecture and flow diagrams for this section.
      </p>
      {sectionDiagrams.map((diagram) => (
        <EditableMermaidDiagram
          key={diagram.id}
          diagramId={diagram.id}
          source={diagram.source}
          title={diagram.title}
          diagramType={diagram.diagram_type}
          projectName={projectName}
          documentation={documentation}
          onUpdate={onDiagramUpdate}
        />
      ))}
    </div>
  )
}
