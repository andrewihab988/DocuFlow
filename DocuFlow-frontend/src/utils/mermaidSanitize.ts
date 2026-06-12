const SEQUENCE_ARROW_RE =
  /^(\s*)([\w][\w\-./']*)\s*(-\.->|--\.->|\.->|-->|->>|-->>|->|==>>|-x|--x)([+-])?\s*([\w][\w\-./']*)\s*:\s*(.+)$/

const NOTE_LINE_RE = /^(\s*)((?:note|Note)\s+.+\s*:\s*)(.+)$/i

const FLOWCHART_ARROWS = new Set(['-.->', '.->', '--.->'])

const SEQUENCE_SKIP_PREFIXES = [
  'sequencediagram',
  'participant',
  'actor',
  'loop',
  'alt',
  'else',
  'opt',
  'par',
  'and',
  'end',
  'rect',
  'activate',
  'deactivate',
  'title',
  'autonumber',
  'link',
  'class',
]

function isSequenceDiagram(source: string): boolean {
  for (const line of source.split('\n')) {
    const stripped = line.trim()
    if (!stripped || stripped.startsWith('%%')) continue
    return stripped.toLowerCase().startsWith('sequencediagram')
  }
  return false
}

function quoteLabel(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return trimmed
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) return trimmed
  if (/[():,;]/.test(trimmed)) {
    return `"${trimmed.replace(/"/g, "'")}"`
  }
  return trimmed
}

function fixNoteLine(line: string): string {
  const match = NOTE_LINE_RE.exec(line)
  if (!match) return line
  const [, indent, prefix, text] = match
  return `${indent}${prefix}${quoteLabel(text)}`
}

function fixSequenceMessageLine(line: string): string {
  const match = SEQUENCE_ARROW_RE.exec(line)
  if (!match) return fixNoteLine(line)

  const [, indent, left, rawArrow, suffix = '', right, message] = match
  let arrow = rawArrow
  if (FLOWCHART_ARROWS.has(arrow) || arrow === '-->') {
    arrow = '-->>'
  } else if (arrow === '->') {
    arrow = '->>'
  }

  return `${indent}${left}${arrow}${suffix}${right}: ${quoteLabel(message)}`
}

function isErDiagram(source: string): boolean {
  for (const line of source.split('\n')) {
    const stripped = line.trim()
    if (!stripped || stripped.startsWith('%%')) continue
    return stripped.toLowerCase().startsWith('erdiagram')
  }
  return false
}

function isEntityBlockOpen(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed.endsWith('{')) return false
  if (/[-|]{2}/.test(trimmed)) return false
  return /^[\w"]+\s*\{$/.test(trimmed) || /^[\w"]+\s+\w[\w\s"]*\{$/.test(trimmed)
}

const SQL_TYPE_MAP: Record<string, string> = {
  char: 'string',
  varchar: 'string',
  text: 'string',
  uuid: 'string',
  enum: 'string',
  bigint: 'int',
  int: 'int',
  integer: 'int',
  smallint: 'int',
  boolean: 'boolean',
  bool: 'boolean',
  timestamp: 'datetime',
  datetime: 'datetime',
  date: 'datetime',
  decimal: 'float',
  float: 'float',
  double: 'float',
  numeric: 'float',
}

const MERMAID_ER_TYPES = new Set(['string', 'int', 'float', 'boolean', 'datetime'])

function normalizeErKeys(rawKeys: string[]): string {
  const keys = rawKeys.map((key) => key.toUpperCase())
  if (keys.length <= 1) return keys.join(' ')
  // Mermaid ER diagrams allow only one key per attribute (PK, FK, or UK).
  if (keys.includes('PK')) return 'PK'
  if (keys.includes('FK')) return 'FK'
  return keys[0] ?? ''
}

function sanitizeErAttributeLine(line: string): string {
  let result = line.trim()
  const keys = normalizeErKeys(result.match(/\b(PK|FK|UK)\b/gi) ?? [])
  result = result.replace(/\b(PK|FK|UK)\b/gi, '').trim()

  result = result.replace(/\bENUM\s*\([^)]*\)/gi, '')
  result = result.replace(/\b([A-Za-z_]+)\s*\([^)]*\)/g, '$1')
  result = result.replace(/['"]/g, '')
  result = result.replace(/\b(NOT\s+NULL|NULL|DEFAULT|AUTO_INCREMENT|UNIQUE|CHECK)\b/gi, '')

  const parts = result.split(/\s+/).filter(Boolean)
  if (parts.length === 0) return ''

  const rawType = parts[0].toLowerCase()
  const mermaidType =
    SQL_TYPE_MAP[rawType] ??
    (MERMAID_ER_TYPES.has(rawType) ? rawType : parts[0].match(/^[a-z]+$/i) ? rawType : 'string')
  const fieldName = parts[1] ?? 'field'

  return [mermaidType, fieldName, keys].filter(Boolean).join(' ')
}

function sanitizeErDiagram(source: string): string {
  let inEntityBlock = false

  return source
    .split('\n')
    .map((line) => {
      const trimmed = line.trim()

      if (isEntityBlockOpen(line)) {
        inEntityBlock = true
        return line
      }

      if (trimmed === '}') {
        inEntityBlock = false
        return line
      }

      if (inEntityBlock && trimmed && !trimmed.startsWith('%%')) {
        const indent = line.match(/^\s*/)?.[0] ?? '    '
        const sanitized = sanitizeErAttributeLine(trimmed)
        return sanitized ? `${indent}${sanitized}` : line
      }

      return line
    })
    .join('\n')
}

function sanitizeSequenceDiagram(source: string): string {
  return source
    .split('\n')
    .map((line) => {
      const stripped = line.trim().toLowerCase()
      if (
        !stripped ||
        stripped.startsWith('%%') ||
        SEQUENCE_SKIP_PREFIXES.some((prefix) => stripped.startsWith(prefix))
      ) {
        return line
      }
      return fixSequenceMessageLine(line)
    })
    .join('\n')
}

export function sanitizeMermaidSource(source: string): string {
  if (isSequenceDiagram(source)) {
    return sanitizeSequenceDiagram(source)
  }
  if (isErDiagram(source)) {
    return sanitizeErDiagram(source)
  }
  return source
}
