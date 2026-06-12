export type DocView = 'full' | 'hld' | 'lld'

const LLD_HEADING_PATTERN =
  /^#\s+.+\s*(?:[—–-]\s*)?Low-Level Design\s*\(LLD\)/im

const HLD_HEADING_PATTERN =
  /^#\s+.+\s*(?:[—–-]\s*)?High-Level Design\s*\(HLD\)/im

const MERMAID_BLOCK_PATTERN = /```mermaid\s*\n([\s\S]*?)```/g

export interface MermaidBlockRef {
  id: string
  start: number
  source: string
}

export function getLldStartIndex(documentation: string): number | null {
  const match = documentation.match(LLD_HEADING_PATTERN)
  return match?.index ?? null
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

export function contentForView(documentation: string, view: DocView): string {
  if (view === 'full') return documentation

  const { hld, lld } = splitDocumentation(documentation)
  if (view === 'hld') return hld ?? documentation
  return lld ?? documentation
}

export function hasHldSection(documentation: string): boolean {
  return HLD_HEADING_PATTERN.test(documentation)
}

export function hasLldSection(documentation: string): boolean {
  return LLD_HEADING_PATTERN.test(documentation)
}

export function countHldDiagrams(documentation: string): number {
  return getDiagramIdsForView(documentation, 'hld')?.length ?? 0
}

export function countLldDiagrams(documentation: string): number {
  return getDiagramIdsForView(documentation, 'lld')?.length ?? 0
}
