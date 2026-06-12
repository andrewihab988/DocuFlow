import { useMemo, useRef } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Components } from 'react-markdown'
import { EditableMermaidDiagram } from './EditableMermaidDiagram'
import type { DiagramModel } from '../types/api'
import { repairMermaidFences } from '../utils/markdownRepair'

interface MarkdownRendererProps {
  content: string
  documentation: string
  diagrams: DiagramModel[]
  hiddenDiagramIds?: string[]
  sectionDiagramIds?: string[]
  mermaidIndexOffset?: number
  hideAllMermaid?: boolean
  projectName: string
  onDiagramUpdate: (documentation: string, diagrams: DiagramModel[]) => void
}

export function MarkdownRenderer({
  content,
  documentation,
  diagrams,
  hiddenDiagramIds,
  sectionDiagramIds,
  mermaidIndexOffset = 0,
  hideAllMermaid = false,
  projectName,
  onDiagramUpdate,
}: MarkdownRendererProps) {
  const mermaidIndexRef = useRef(0)

  const components = useMemo<Components>(() => {
    mermaidIndexRef.current = 0

    return {
      code({ className, children, ...props }) {
        const match = /language-(\w+)/.exec(className ?? '')
        const language = match?.[1]
        const code = String(children).replace(/\n$/, '')

        if (language === 'mermaid') {
          const localIndex = mermaidIndexRef.current++

          if (hideAllMermaid) {
            return null
          }

          const globalIndex = localIndex + mermaidIndexOffset
          const diagramId = sectionDiagramIds
            ? (sectionDiagramIds[localIndex] ?? `diagram-${globalIndex}`)
            : `diagram-${globalIndex}`

          const showInPanelOnly =
            (sectionDiagramIds !== undefined && localIndex < sectionDiagramIds.length) ||
            (hiddenDiagramIds?.includes(diagramId) ?? false)

          if (showInPanelOnly) {
            const panelLabel = sectionDiagramIds ? 'section' : 'HLD diagrams'
            return (
              <p className="diagram-inline-ref">
                Mermaid diagram <code>{diagramId}</code> is shown in the {panelLabel}{' '}
                panel above.
              </p>
            )
          }

          const diagram = diagrams.find((d) => d.id === diagramId)

          return (
            <EditableMermaidDiagram
              diagramId={diagramId}
              source={diagram?.source ?? code}
              title={diagram?.title}
              diagramType={diagram?.diagram_type}
              projectName={projectName}
              documentation={documentation}
              onUpdate={onDiagramUpdate}
            />
          )
        }

        const isBlock = className?.includes('language-')

        if (isBlock) {
          return (
            <pre className="md-code-block">
              <code className={className} {...props}>
                {children}
              </code>
            </pre>
          )
        }

        return (
          <code className="md-inline-code" {...props}>
            {children}
          </code>
        )
      },
      pre({ children }) {
        return <>{children}</>
      },
      table({ children }) {
        return (
          <div className="md-table-wrapper">
            <table className="md-table">{children}</table>
          </div>
        )
      },
      a({ href, children }) {
        return (
          <a href={href} target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        )
      },
    }
  }, [
    content,
    documentation,
    diagrams,
    hiddenDiagramIds,
    sectionDiagramIds,
    mermaidIndexOffset,
    hideAllMermaid,
    projectName,
    onDiagramUpdate,
  ])

  mermaidIndexRef.current = 0

  const repairedContent = repairMermaidFences(content)

  return (
    <div className="markdown-body">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {repairedContent}
      </ReactMarkdown>
    </div>
  )
}
