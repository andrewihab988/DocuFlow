import { lazy, Suspense, useMemo, useState } from 'react'
import { MarkdownRenderer } from './MarkdownRenderer'
import { SectionDiagrams } from './SectionDiagrams'
import { SkeletonLoader } from './SkeletonLoader'
import type { DiagramModel } from '../types/api'
import {
  contentForView,
  getDiagramIdsForView,
  hasHldSection,
  hasLldSection,
  splitDocumentation,
  type DocView,
} from '../utils/splitDocumentation'

const LazyDocumentDownloadBar = lazy(() =>
  import('./DocumentDownloadBar').then((module) => ({
    default: module.DocumentDownloadBar,
  })),
)

interface DocumentationPanelProps {
  documentation: string | null
  diagrams: DiagramModel[]
  projectName: string
  model: string | null
  isLoading: boolean
  error: string | null
  onDiagramUpdate: (documentation: string, diagrams: DiagramModel[]) => void
}

const VIEW_OPTIONS: { id: DocView; label: string }[] = [
  { id: 'full', label: 'Full document' },
  { id: 'hld', label: 'HLD' },
  { id: 'lld', label: 'LLD' },
]

export function DocumentationPanel({
  documentation,
  diagrams,
  projectName,
  model,
  isLoading,
  error,
  onDiagramUpdate,
}: DocumentationPanelProps) {
  const [activeView, setActiveView] = useState<DocView>('full')

  const missingHld = documentation ? !hasHldSection(documentation) : false
  const missingLld = documentation ? !hasLldSection(documentation) : false

  const visibleContent = useMemo(() => {
    if (!documentation) return null
    return contentForView(documentation, activeView)
  }, [documentation, activeView])

  const { hld: hldContent, lld: lldContent } = useMemo(() => {
    if (!documentation) return { hld: null, lld: null }
    return splitDocumentation(documentation)
  }, [documentation])

  const hldDiagramIds = useMemo(() => {
    if (!documentation) return []
    return getDiagramIdsForView(documentation, 'hld') ?? []
  }, [documentation])

  const lldDiagramIds = useMemo(() => {
    if (!documentation) return []
    return getDiagramIdsForView(documentation, 'lld') ?? []
  }, [documentation])

  const hldDiagramCount = hldDiagramIds.length

  const sharedRendererProps = {
    documentation: documentation!,
    diagrams,
    projectName,
    onDiagramUpdate,
  }

  return (
    <section className="panel panel-output" aria-label="Generated documentation">
      <header className="panel-header">
        <div>
          <h2 className="panel-title">Documentation Output</h2>
          <p className="panel-subtitle">
            HLD &amp; LLD with editable Mermaid diagrams
          </p>
        </div>
        {model && !isLoading && (
          <span className="model-badge">{model}</span>
        )}
      </header>

      {documentation && !isLoading && !error && (
        <div className="doc-view-tabs" role="tablist" aria-label="Document sections">
          {VIEW_OPTIONS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeView === id}
              className={`doc-view-tab${activeView === id ? ' doc-view-tab-active' : ''}`}
              onClick={() => setActiveView(id)}
            >
              {label}
              {id === 'hld' && hldDiagramCount > 0 && (
                <span className="doc-view-tab-count">{hldDiagramCount}</span>
              )}
            </button>
          ))}
        </div>
      )}

      <div className="panel-body panel-body-scroll">
        {isLoading && <SkeletonLoader />}

        {error && !isLoading && (
          <div className="error-banner" role="alert">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M12 8v4M12 16h.01" strokeLinecap="round" />
            </svg>
            <div>
              <p className="error-title">Generation failed</p>
              <p className="error-message">{error}</p>
            </div>
          </div>
        )}

        {!isLoading && !error && documentation && visibleContent && (
          <>
            {(missingHld || missingLld) && (
              <div className="warning-banner" role="status">
                {missingHld && (
                  <p>HLD section heading was not detected — try regenerating.</p>
                )}
                {missingLld && (
                  <p>LLD section heading was not detected — try regenerating.</p>
                )}
              </div>
            )}

            {diagrams.length > 0 && (
              <p className="diagram-hint">
                Click <strong>Edit diagram</strong> on any chart to modify its Mermaid
                source or use AI-assisted edits. Export documents as Word,
                and diagrams as PNG.
              </p>
            )}

            <Suspense fallback={null}>
              <LazyDocumentDownloadBar
                projectName={projectName}
                documentation={documentation}
                diagrams={diagrams}
                activeView={activeView}
              />
            </Suspense>

            {activeView === 'full' ? (
              <div className="full-doc-layout">
                {hldContent && (
                  <MarkdownRenderer
                    key={`full-hld-${documentation.length}`}
                    content={hldContent}
                    hideAllMermaid={hldDiagramCount > 0}
                    {...sharedRendererProps}
                  />
                )}

                {hldDiagramCount > 0 && (
                  <SectionDiagrams
                    view="hld"
                    documentation={documentation}
                    diagrams={diagrams}
                    projectName={projectName}
                    className="section-diagrams-middle"
                    onDiagramUpdate={onDiagramUpdate}
                  />
                )}

                {lldContent ? (
                  <MarkdownRenderer
                    key={`full-lld-${documentation.length}`}
                    content={lldContent}
                    mermaidIndexOffset={hldDiagramCount}
                    {...sharedRendererProps}
                  />
                ) : (
                  !hldContent && (
                    <MarkdownRenderer
                      key={`full-all-${documentation.length}`}
                      content={documentation}
                      {...sharedRendererProps}
                    />
                  )
                )}
              </div>
            ) : (
              <>
                {activeView === 'hld' && (
                  <SectionDiagrams
                    view="hld"
                    documentation={documentation}
                    diagrams={diagrams}
                    projectName={projectName}
                    onDiagramUpdate={onDiagramUpdate}
                  />
                )}

                {activeView === 'lld' && (
                  <SectionDiagrams
                    view="lld"
                    documentation={documentation}
                    diagrams={diagrams}
                    projectName={projectName}
                    onDiagramUpdate={onDiagramUpdate}
                  />
                )}

                <MarkdownRenderer
                  key={`${activeView}-${documentation.length}`}
                  content={visibleContent}
                  sectionDiagramIds={
                    activeView === 'hld'
                      ? hldDiagramIds
                      : activeView === 'lld'
                        ? lldDiagramIds
                        : undefined
                  }
                  mermaidIndexOffset={activeView === 'lld' ? hldDiagramCount : 0}
                  {...sharedRendererProps}
                />
              </>
            )}
          </>
        )}

        {!isLoading && !error && !documentation && (
          <div className="empty-state">
            <div className="empty-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path
                  d="M9 12h6M9 16h6M7 4h7l5 5v11a1 1 0 01-1 1H7a1 1 0 01-1-1V5a1 1 0 011-1z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <p className="empty-title">No documentation yet</p>
            <p className="empty-description">
              Add business requirements or technical input, then generate HLD and LLD
              documentation with editable diagrams.
            </p>
          </div>
        )}
      </div>
    </section>
  )
}
