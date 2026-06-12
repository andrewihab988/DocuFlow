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

export function sanitizeMermaidSource(source: string): string {
  if (!isSequenceDiagram(source)) return source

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
