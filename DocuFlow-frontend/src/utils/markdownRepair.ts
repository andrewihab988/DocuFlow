const MERMAID_OPEN_RE = /^```\s*mermaid\b/i

const MERMAID_LINE_PREFIXES = [
  'subgraph',
  'end',
  'class',
  'classdef',
  'style',
  'click',
  'linkstyle',
  'direction',
  'flowchart',
  'graph',
  'sequencediagram',
  'erdiagram',
  'participant',
  'actor',
  'state',
  'gantt',
  'pie',
  'gitgraph',
]

const MERMAID_INLINE_MARKERS =
  /(?:-->|---|-\.->|==>|classDef\s|class\s+\w|subgraph\s|flowchart\s|graph\s|sequenceDiagram|erDiagram)/i

const EMBEDDED_DIAGRAM_RE =
  /\s+(?=(?:%%\{init|sequenceDiagram|erDiagram|flowchart\s+[A-Z]{2}|graph\s+[A-Z]{2}))/i

function isMermaidContentLine(line: string): boolean {
  const stripped = line.trim()
  if (!stripped || stripped === '```') return true
  if (stripped.startsWith('%%')) return true

  const lower = stripped.toLowerCase()
  if (MERMAID_LINE_PREFIXES.some((prefix) => lower.startsWith(prefix))) return true
  if (/(-->|---|-\.->|==>|o\{|\[|\(\()/.test(stripped)) return true
  return false
}

function isMarkdownResumeLine(line: string): boolean {
  const stripped = line.trim()
  if (!stripped) return false
  if (stripped.startsWith('#')) return true
  if (stripped === '---') return true
  if (/^\d+\.\s+[A-Z]/.test(stripped)) return true
  if (/^[-*]\s+\*\*/.test(stripped)) return true
  if (/^[A-Z][\w\s/&]+:\s/.test(stripped) && !isMermaidContentLine(line)) return true
  return false
}

/** Split lines where the model appended markdown onto a mermaid line. */
export function expandCompoundLine(line: string): string[] {
  const headingMatch = line.match(/^(.+?\S)\s+(#{1,6}\s+\S.*)$/)
  if (
    headingMatch &&
    (isMermaidContentLine(headingMatch[1]) || MERMAID_INLINE_MARKERS.test(headingMatch[1]))
  ) {
    return [headingMatch[1], headingMatch[2]]
  }

  const bulletMatch = line.match(/^(.+?\S)\s+(\*\s+\*\*.+)$/)
  if (
    bulletMatch &&
    (isMermaidContentLine(bulletMatch[1]) || MERMAID_INLINE_MARKERS.test(bulletMatch[1]))
  ) {
    return [bulletMatch[1], bulletMatch[2]]
  }

  const embedded = line.match(EMBEDDED_DIAGRAM_RE)
  if (embedded && embedded.index && embedded.index > 0) {
    const before = line.slice(0, embedded.index).trimEnd()
    const after = line.slice(embedded.index).trim()
    if (before) {
      return [before, ...expandCompoundLine(after)]
    }
  }

  return [line]
}

/** Remove markdown prose accidentally captured inside a diagram block. */
export function trimMermaidSource(source: string): string {
  const kept: string[] = []

  for (const line of source.split('\n')) {
    for (const expanded of expandCompoundLine(line)) {
      const trimmed = expanded.trim()
      if (!trimmed) {
        kept.push(expanded)
        continue
      }
      if (isMarkdownResumeLine(expanded) && !isMermaidContentLine(expanded)) {
        return kept.join('\n').trim()
      }
      kept.push(expanded)
    }
  }

  return kept.join('\n').trim()
}

function expandMarkdownLines(markdown: string): string[] {
  const expanded: string[] = []
  for (const line of markdown.split('\n')) {
    expanded.push(...expandCompoundLine(line))
  }
  return expanded
}

/** Close unclosed ```mermaid blocks so following markdown renders normally. */
export function repairMermaidFences(markdown: string): string {
  const lines = expandMarkdownLines(markdown)
  const result: string[] = []
  let inMermaid = false

  for (const line of lines) {
    if (MERMAID_OPEN_RE.test(line.trim())) {
      inMermaid = true
      result.push(line)
      continue
    }

    if (inMermaid) {
      if (line.trim() === '```') {
        inMermaid = false
        result.push(line)
        continue
      }
      if (isMarkdownResumeLine(line) && !isMermaidContentLine(line)) {
        result.push('```')
        inMermaid = false
        result.push(line)
        continue
      }
      result.push(line)
      continue
    }

    result.push(line)
  }

  if (inMermaid) {
    result.push('```')
  }

  return result.join('\n')
}
