export interface DiagramModel {
  id: string
  title?: string | null
  diagram_type?: string | null
  source: string
}

export interface GenerateDocsResponse {
  project_name: string
  documentation: string
  diagrams: DiagramModel[]
  model: string
}

export interface UpdateDiagramResponse {
  documentation: string
  diagrams: DiagramModel[]
  updated_diagram_id: string
}

export interface ModifyDiagramResponse {
  source: string
  model: string
  documentation?: string | null
  diagrams?: DiagramModel[] | null
  updated_diagram_id?: string | null
}

export interface ApiError {
  detail?: string | Array<{ msg: string; type?: string; loc?: (string | number)[] }>
}
