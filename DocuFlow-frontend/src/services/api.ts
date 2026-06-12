import axios, { AxiosError } from 'axios'
import type {
  ApiError,
  GenerateDocsResponse,
  ModifyDiagramResponse,
  UpdateDiagramResponse,
} from '../types/api'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 240000,
  headers: { 'Content-Type': 'application/json' },
})

export function parseApiError(error: unknown): string {
  if (error instanceof AxiosError) {
    const data = error.response?.data as ApiError | undefined
    if (typeof data?.detail === 'string') return data.detail
    if (Array.isArray(data?.detail)) {
      return data.detail.map((d) => d.msg).join(', ')
    }
    if (error.message) return error.message
  }
  if (error instanceof Error) return error.message
  return 'An unexpected error occurred.'
}

export async function generateDocumentation(payload: {
  projectName: string
  businessRequirements?: string
  inputContext?: string
}): Promise<GenerateDocsResponse> {
  const { data } = await apiClient.post<GenerateDocsResponse>(
    '/api/v1/generate-docs',
    {
      project_name: payload.projectName,
      business_requirements: payload.businessRequirements || undefined,
      input_context: payload.inputContext || undefined,
    },
  )
  return data
}

export async function updateDiagram(
  diagramId: string,
  documentation: string,
  source: string,
): Promise<UpdateDiagramResponse> {
  const { data } = await apiClient.put<UpdateDiagramResponse>(
    `/api/v1/diagrams/${diagramId}`,
    { documentation, source },
  )
  return data
}

export async function modifyDiagram(payload: {
  source: string
  modificationInstruction: string
  projectName?: string
  documentation?: string
  diagramId?: string
}): Promise<ModifyDiagramResponse> {
  const { data } = await apiClient.post<ModifyDiagramResponse>(
    '/api/v1/diagrams/modify',
    {
      source: payload.source,
      modification_instruction: payload.modificationInstruction,
      project_name: payload.projectName,
      documentation: payload.documentation,
      diagram_id: payload.diagramId,
    },
  )
  return data
}

export async function exportDocumentDocx(
  markdown: string,
  title: string,
): Promise<Blob> {
  try {
    const { data } = await apiClient.post<Blob>(
      '/api/v1/export/docx',
      { markdown, title },
      { responseType: 'blob', timeout: 180000 },
    )
    return await validateExportBlob(data)
  } catch (error) {
    throw new Error(await parseBlobApiError(error))
  }
}

async function validateExportBlob(data: Blob): Promise<Blob> {
  const header = new Uint8Array(await data.slice(0, 4).arrayBuffer())
  const isZip = header[0] === 0x50 && header[1] === 0x4b

  if (!isZip) {
    throw new Error(await readBlobError(data, 'Word export returned an invalid file.'))
  }

  if (data.type.includes('json') || data.type.includes('text/html')) {
    throw new Error(await readBlobError(data, 'Export returned an invalid file. Is the backend running?'))
  }

  if (data.size < 128) {
    throw new Error('Export returned an empty file.')
  }

  return data
}

async function readBlobError(data: Blob, fallback: string): Promise<string> {
  try {
    const text = await data.text()
    const parsed = JSON.parse(text) as ApiError
    if (typeof parsed.detail === 'string') {
      return parsed.detail
    }
  } catch {
    // Ignore parse errors and use fallback.
  }
  return fallback
}

async function parseBlobApiError(error: unknown): Promise<string> {
  if (error instanceof AxiosError && error.response?.data instanceof Blob) {
    try {
      const text = await error.response.data.text()
      const parsed = JSON.parse(text) as ApiError
      if (typeof parsed.detail === 'string') return parsed.detail
    } catch {
      // Fall through to generic parser.
    }
  }
  return parseApiError(error)
}
