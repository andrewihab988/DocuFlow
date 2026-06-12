export interface DiagramModel {
  id: string
  title: string | null
  diagram_type: string | null
  source: string
}

export interface GenerateDocsRequest {
  project_name: string
  business_requirements?: string
  input_context?: string
}

export interface GenerateDocsResponse {
  project_name: string
  documentation: string
  diagrams: DiagramModel[]
  model: string
}

export interface UpdateDiagramRequest {
  documentation: string
  source: string
}

export interface UpdateDiagramResponse {
  documentation: string
  diagrams: DiagramModel[]
  updated_diagram_id: string
}

export interface ModifyDiagramRequest {
  source: string
  modification_instruction: string
  project_name?: string
  documentation?: string
  diagram_id?: string
}

export interface ModifyDiagramResponse {
  source: string
  model: string
  documentation?: string
  diagrams?: DiagramModel[]
  updated_diagram_id?: string
}

export interface ApiError {
  detail: string | { msg: string }[]
}
