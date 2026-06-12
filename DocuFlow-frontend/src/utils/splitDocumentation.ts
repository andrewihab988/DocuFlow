export type DocView = 'full' | 'hld' | 'lld'

const MERMAID_BLOCK_PATTERN = /```mermaid\s*\n([\s\S]*?)```/g

export interface DocumentHeading {
  index: number
  level: number
  text: string
}

export interface MermaidBlockRef {
  id: string
  start: number
  source: string
}

export function findMarkdownHeadings(documentation: string): DocumentHeading[] {
  const headings: DocumentHeading[] = []
  let offset = 0

  for (const line of documentation.split('\n')) {
    const match = /^(#{1,6})\s+(.+)$/.exec(line)
    if (match) {
      headings.push({
        index: offset,
        level: match[1].length,
        text: match[2].trim(),
      })
    }
    offset += line.length + 1
  }

  return headings
}

export function isHldHeadingText(text: string): boolean {
  return /\bHLD\b/i.test(text) || /High[-\s]Level Design/i.test(text)
}

export function isLldHeadingText(text: string): boolean {
  return /\bLLD\b/i.test(text) || /Low[-\s]Level Design/i.test(text)
}

function isLldSubsectionHeading(text: string): boolean {
  return /^1\.\s+Database Schema\b/i.test(text) || /^Database Schema\b/i.test(text)
}

export function getHldStartIndex(documentation: string): number | null {
  for (const heading of findMarkdownHeadings(documentation)) {
    if (heading.level === 1 && isHldHeadingText(heading.text)) {
      return heading.index
    }
  }

  for (const heading of findMarkdownHeadings(documentation)) {
    if (heading.level <= 2 && isHldHeadingText(heading.text)) {
      return heading.index
    }
  }

  return null
}

export function getLldStartIndex(documentation: string): number | null {
  const headings = findMarkdownHeadings(documentation)
  const hldStart = getHldStartIndex(documentation)

  for (const heading of headings) {
    if (heading.level === 1 && isLldHeadingText(heading.text)) {
      return heading.index
    }
  }

  for (const heading of headings) {
    if (hldStart !== null && heading.index <= hldStart) continue
    if (heading.level <= 2 && isLldHeadingText(heading.text)) {
      return heading.index
    }
  }

  for (const heading of headings) {
    if (hldStart !== null && heading.index <= hldStart) continue
    if (heading.level <= 2 && isLldSubsectionHeading(heading.text)) {
      return heading.index
    }
  }

  const topLevel = headings.filter((heading) => heading.level === 1)
  if (topLevel.length >= 2) {
    const second = topLevel[1]
    if (hldStart === null || second.index > hldStart) {
      return second.index
    }
  }

  return null
}

/** Insert or normalize the LLD top-level heading when the model uses a variant format. */
export function normalizeDocumentationSections(
  documentation: string,
  projectName: string,
): string {
  const headings = findMarkdownHeadings(documentation)
  const hasExplicitLld = headings.some(
    (heading) => heading.level <= 2 && isLldHeadingText(heading.text),
  )
  if (hasExplicitLld) {
    return documentation
  }
  const hldStart = getHldStartIndex(documentation)
  const canonicalHeading = `# ${projectName.trim() || 'Project'} — Low-Level Design (LLD)`

  for (const heading of headings) {
    if (hldStart !== null && heading.index <= hldStart) continue
    if (heading.level <= 2 && isLldSubsectionHeading(heading.text)) {
      const before = documentation.slice(0, heading.index).trimEnd()
      const after = documentation.slice(heading.index).trimStart()
      return `${before}\n\n${canonicalHeading}\n\n${after}`
    }
  }

  const topLevel = headings.filter((heading) => heading.level === 1)
  if (topLevel.length >= 2) {
    const candidate = topLevel[1]
    if (hldStart === null || candidate.index > hldStart) {
      const line = documentation.slice(candidate.index).split('\n', 1)[0]
      if (line) {
        return documentation.replace(line, canonicalHeading)
      }
    }
  }

  return documentation
}

export function findMermaidBlocks(documentation: string): MermaidBlockRef[] {
  const blocks: MermaidBlockRef[] = []
  let index = 0

  for (const match of documentation.matchAll(MERMAID_BLOCK_PATTERN)) {
    if (match.index === undefined) continue
    blocks.push({
      id: `diagram-${index}`,
      start: match.index,
      source: match[1]?.trim() ?? '',
    })
    index += 1
  }

  return blocks
}

export function getDiagramIdsForView(
  documentation: string,
  view: DocView,
): string[] | undefined {
  if (view === 'full') return undefined

  const lldStart = getLldStartIndex(documentation)
  const blocks = findMermaidBlocks(documentation)

  if (view === 'hld') {
    if (lldStart === null) return blocks.map((block) => block.id)
    return blocks.filter((block) => block.start < lldStart).map((block) => block.id)
  }

  if (lldStart === null) return []
  return blocks.filter((block) => block.start >= lldStart).map((block) => block.id)
}

export function splitDocumentation(documentation: string): {
  hld: string | null
  lld: string | null
  lldStartIndex: number | null
} {
  const lldStartIndex = getLldStartIndex(documentation)

  if (lldStartIndex === null) {
    return {
      hld: documentation.trim() || null,
      lld: null,
      lldStartIndex: null,
    }
  }

  const hldPart = documentation.slice(0, lldStartIndex).trim()
  const lldPart = documentation.slice(lldStartIndex).trim()

  return {
    hld: hldPart || null,
    lld: lldPart || null,
    lldStartIndex,
  }
}

export function contentForView(documentation: string, view: DocView): string | null {
  if (view === 'full') return documentation

  const { hld, lld } = splitDocumentation(documentation)
  if (view === 'hld') return hld ?? documentation
  return lld
}

export function hasHldSection(documentation: string): boolean {
  return getHldStartIndex(documentation) !== null
}

export function hasLldSection(documentation: string): boolean {
  return getLldStartIndex(documentation) !== null
}

export function countHldDiagrams(documentation: string): number {
  return getDiagramIdsForView(documentation, 'hld')?.length ?? 0
}

export function countLldDiagrams(documentation: string): number {
  return getDiagramIdsForView(documentation, 'lld')?.length ?? 0
}

export function prepareDocumentation(
  documentation: string,
  projectName: string,
): string {
  return normalizeDocumentationSections(documentation, projectName)
}
