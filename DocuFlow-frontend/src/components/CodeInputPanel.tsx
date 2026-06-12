interface CodeInputPanelProps {
  projectName: string
  businessRequirements: string
  inputContext: string
  isLoading: boolean
  onProjectNameChange: (value: string) => void
  onBusinessRequirementsChange: (value: string) => void
  onInputContextChange: (value: string) => void
  onGenerate: () => void
}

export function CodeInputPanel({
  projectName,
  businessRequirements,
  inputContext,
  isLoading,
  onProjectNameChange,
  onBusinessRequirementsChange,
  onInputContextChange,
  onGenerate,
}: CodeInputPanelProps) {
  const hasInput =
    businessRequirements.trim().length > 0 || inputContext.trim().length > 0
  const canGenerate = projectName.trim().length > 0 && hasInput && !isLoading

  return (
    <section className="panel panel-input" aria-label="Source input">
      <header className="panel-header">
        <div>
          <h2 className="panel-title">Source Input</h2>
          <p className="panel-subtitle">
            Business requirements, code, or both
          </p>
        </div>
      </header>

      <div className="panel-body panel-body-scroll">
        <label className="field-label" htmlFor="project-name">
          Project name
        </label>
        <input
          id="project-name"
          type="text"
          className="field-input"
          placeholder="e.g. Payment Gateway Service"
          value={projectName}
          onChange={(e) => onProjectNameChange(e.target.value)}
          disabled={isLoading}
        />

        <label className="field-label" htmlFor="business-requirements">
          Business requirements
        </label>
        <textarea
          id="business-requirements"
          className="field-textarea field-textarea-sm"
          placeholder="User stories, acceptance criteria, functional specs…"
          value={businessRequirements}
          onChange={(e) => onBusinessRequirementsChange(e.target.value)}
          disabled={isLoading}
        />

        <label className="field-label" htmlFor="input-context">
          Code or technical context
        </label>
        <textarea
          id="input-context"
          className="field-textarea"
          placeholder="Paste source code, API definitions, or a technical description…"
          value={inputContext}
          onChange={(e) => onInputContextChange(e.target.value)}
          disabled={isLoading}
          spellCheck={false}
        />
      </div>

      <footer className="panel-footer">
        <button
          type="button"
          className="generate-btn"
          onClick={onGenerate}
          disabled={!canGenerate}
        >
          {isLoading ? (
            <>
              <span className="btn-spinner" aria-hidden="true" />
              Generating…
            </>
          ) : (
            <>
              <svg
                className="btn-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M12 3v18M5 10l7-7 7 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Generate Specification
            </>
          )}
        </button>
      </footer>
    </section>
  )
}
