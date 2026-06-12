import { useState } from 'react'
import { generateDocumentation, parseApiError } from '../services/api'
import type { DiagramModel } from '../types/api'
import { CodeInputPanel } from './CodeInputPanel'
import { DocumentationPanel } from './DocumentationPanel'

export function EditorWorkspace() {
  const [projectName, setProjectName] = useState('')
  const [businessRequirements, setBusinessRequirements] = useState('')
  const [inputContext, setInputContext] = useState('')
  const [documentation, setDocumentation] = useState<string | null>(null)
  const [diagrams, setDiagrams] = useState<DiagramModel[]>([])
  const [model, setModel] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleGenerate = async () => {
    setIsLoading(true)
    setError(null)
    setDocumentation(null)
    setDiagrams([])
    setModel(null)

    try {
      const response = await generateDocumentation({
        projectName: projectName.trim(),
        businessRequirements: businessRequirements.trim() || undefined,
        inputContext: inputContext.trim() || undefined,
      })
      setDocumentation(response.documentation)
      setDiagrams(response.diagrams)
      setModel(response.model)
    } catch (err) {
      setError(parseApiError(err))
    } finally {
      setIsLoading(false)
    }
  }

  const handleDiagramUpdate = (updatedDocumentation: string, updatedDiagrams: DiagramModel[]) => {
    setDocumentation(updatedDocumentation)
    setDiagrams(updatedDiagrams)
  }

  return (
    <div className="workspace">
      <header className="workspace-header">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path
                d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <h1 className="brand-title">DocuFlow AI</h1>
            <p className="brand-subtitle">HLD &amp; LLD documentation generator</p>
          </div>
        </div>
      </header>

      <div className="workspace-split">
        <CodeInputPanel
          projectName={projectName}
          businessRequirements={businessRequirements}
          inputContext={inputContext}
          isLoading={isLoading}
          onProjectNameChange={setProjectName}
          onBusinessRequirementsChange={setBusinessRequirements}
          onInputContextChange={setInputContext}
          onGenerate={handleGenerate}
        />
        <DocumentationPanel
          documentation={documentation}
          diagrams={diagrams}
          projectName={projectName}
          model={model}
          isLoading={isLoading}
          error={error}
          onDiagramUpdate={handleDiagramUpdate}
        />
      </div>
    </div>
  )
}
