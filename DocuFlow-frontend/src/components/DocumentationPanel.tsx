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
  prepareDocumentation,
  splitDocumentation,
  type DocView,
} from '../utils/splitDocumentation'
import { repairMermaidFences } from '../utils/markdownRepair'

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

  const preparedDocumentation = useMemo(() => {
    if (!documentation) return null
    return prepareDocumentation(repairMermaidFences(documentation), projectName)
  }, [documentation, projectName])

  const missingHld = preparedDocumentation ? !hasHldSection(preparedDocumentation) : false
  const missingLld = preparedDocumentation ? !hasLldSection(preparedDocumentation) : false

  const visibleContent = useMemo(() => {
    if (!preparedDocumentation) return null
    return contentForView(preparedDocumentation, activeView)
  }, [preparedDocumentation, activeView])

  const { hld: hldContent, lld: lldContent } = useMemo(() => {
    if (!preparedDocumentation) return { hld: null, lld: null }
    return splitDocumentation(preparedDocumentation)
  }, [preparedDocumentation])

  const hldDiagramIds = useMemo(() => {
    if (!preparedDocumentation) return []
    return getDiagramIdsForView(preparedDocumentation, 'hld') ?? []
  }, [preparedDocumentation])

  const lldDiagramIds = useMemo(() => {
    if (!preparedDocumentation) return []
    return getDiagramIdsForView(preparedDocumentation, 'lld') ?? []
  }, [preparedDocumentation])

  const hldDiagramCount = hldDiagramIds.length

  const sharedRendererProps = {
    documentation: preparedDocumentation!,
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

      {preparedDocumentation && !isLoading && !error && (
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
              {id === 'lld' && lldDiagramIds.length > 0 && (
                <span className="doc-view-tab-count">{lldDiagramIds.length}</span>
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

        {!isLoading && !error && preparedDocumentation && (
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
                documentation={preparedDocumentation}
                diagrams={diagrams}
                activeView={activeView}
              />
            </Suspense>

            {activeView === 'full' ? (
              <div className="full-doc-layout">
                {hldContent && (
                  <MarkdownRenderer
                    key={`full-hld-${preparedDocumentation.length}`}
                    content={hldContent}
                    hideAllMermaid={hldDiagramCount > 0}
                    {...sharedRendererProps}
                  />
                )}

                {hldDiagramCount > 0 && (
                  <SectionDiagrams
                    view="hld"
                    documentation={preparedDocumentation}
                    diagrams={diagrams}
                    projectName={projectName}
                    className="section-diagrams-middle"
                    onDiagramUpdate={onDiagramUpdate}
                  />
                )}

                {lldContent ? (
                  <MarkdownRenderer
                    key={`full-lld-${preparedDocumentation.length}`}
                    content={lldContent}
                    mermaidIndexOffset={hldDiagramCount}
                    {...sharedRendererProps}
                  />
                ) : (
                  !hldContent && (
                    <MarkdownRenderer
                      key={`full-all-${preparedDocumentation.length}`}
                      content={preparedDocumentation}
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
                    documentation={preparedDocumentation}
                    diagrams={diagrams}
                    projectName={projectName}
                    onDiagramUpdate={onDiagramUpdate}
                  />
                )}

                {activeView === 'lld' && (
                  <SectionDiagrams
                    view="lld"
                    documentation={preparedDocumentation}
                    diagrams={diagrams}
                    projectName={projectName}
                    onDiagramUpdate={onDiagramUpdate}
                  />
                )}

                {visibleContent ? (
                  <MarkdownRenderer
                    key={`${activeView}-${preparedDocumentation.length}`}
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
                ) : (
                  activeView === 'lld' && (
                    <div className="section-diagrams-empty">
                      <p className="section-diagrams-empty-title">LLD section not found</p>
                      <p className="section-diagrams-empty-text">
                        The document is missing a Low-Level Design heading. Regenerate the
                        document, or open <strong>Full document</strong> to review all content.
                      </p>
                    </div>
                  )
                )}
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
