import type { Evidence, UpdateOp } from '../types'
import { fileTitle } from './vault'

export type NoteData = { title: string; topic: string; learned: string; updated: string; sources: string[]; tags: string[]; body: string; evidence: string[]; related: string[] }

export const HUB_START = '<!-- obsidian-knowledge:start -->'
export const HUB_END = '<!-- obsidian-knowledge:end -->'

// Sonnet writes tags and link titles, so keep only what Obsidian reads as one tag or one link target.
const linkNames = (names: string[]) => [...new Set(names.map(fileTitle).filter(Boolean))]
const links = (names: string[]) => linkNames(names).map((n) => `[[${n}]]`).join(', ')

// A tag holds letters, digits, _, - and /, and Obsidian needs one non-digit; a letter is the safe test.
export function tagOf(raw: string): string {
  const t = raw.trim().replace(/^#+/, '').replace(/\s+/g, '-').replace(/[^\p{L}\p{N}_/-]/gu, '').replace(/\/{2,}/g, '/').replace(/^\/+|\/+$/g, '')
  return /\p{L}/u.test(t) ? t : ''
}

// A code span stops Obsidian from reading tool output as tags, links or formatting.
function codeSpan(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim()
  const fence = '`'.repeat(Math.max(0, ...(t.match(/`+/g) ?? []).map((r) => r.length)) + 1)
  const pad = t.startsWith('`') || t.endsWith('`') ? ' ' : ''
  return `${fence}${pad}${t}${pad}${fence}`
}

export function renderNote(n: NoteData): string {
  const head = ['---', `topic: ${n.topic}`, `learned: ${n.learned}`, `updated: ${n.updated}`, 'sources:', ...n.sources.map((s) => `  - ${s}`), `tags: [${[...new Set(n.tags.map(tagOf).filter(Boolean))].join(', ')}]`, '---']
  const rel = links(n.related)
  const related = rel ? `\n\n## Related\n\n${rel}` : ''
  return `${head.join('\n')}\n\n# ${n.title}\n\n${n.body}\n\n## Evidence\n\n${n.evidence.join('\n')}${related}\n`
}

export function parseFrontmatter(text: string): { topic?: string; learned?: string; updated?: string; sources: string[]; tags: string[] } {
  const out: { topic?: string; learned?: string; updated?: string; sources: string[]; tags: string[] } = { sources: [], tags: [] }
  const block = /^---\n([\s\S]*?)\n---/.exec(text)?.[1]
  if (!block) return out
  let inSources = false
  for (const line of block.split('\n')) {
    const item = /^\s+- (.*)$/.exec(line)
    if (inSources && item) {
      out.sources.push(item[1]!.trim())
      continue
    }
    inSources = false
    const kv = /^(\w+):\s*(.*)$/.exec(line)
    if (!kv) continue
    const key = kv[1]!
    const value = kv[2]!
    if (key === 'sources') inSources = true
    else if (key === 'tags') out.tags = value.replace(/^\[|\]$/g, '').split(',').map((t) => t.trim()).filter(Boolean)
    else if (key === 'topic' || key === 'learned' || key === 'updated') out[key] = value
  }
  return out
}

export function evidenceLine(e: Evidence, date: string): string {
  return `- ${e.source}: ${codeSpan(e.quote)} (${date})`
}

export function applyUpdate(text: string, op: UpdateOp, date: string, source: string): string {
  let t = text
  if (/^---\n[\s\S]*?\n---/.test(t)) {
    t = t.replace(/^updated: .*$/m, `updated: ${date}`)
    // Add the source after the last item of the sources list.
    t = t.replace(/^(sources:\n(?:  - .*\n)*)/m, `$1  - ${source}\n`)
  }
  const lines = op.evidence.map((e) => evidenceLine(e, date)).join('\n')
  const at = t.indexOf('\n## Evidence\n')
  if (at < 0) {
    const rel = links(op.related)
    const related = rel ? `\n\n## Related\n\n${rel}` : ''
    return `${t.trimEnd()}\n\n${op.addition}\n\n## Evidence\n\n${lines}${related}\n`
  }
  const before = t.slice(0, at).trimEnd()
  const rest = t.slice(at + 1)
  const rel = rest.indexOf('\n## Related')
  const evidence = (rel < 0 ? rest : rest.slice(0, rel)).trimEnd()
  let related = rel < 0 ? '' : rest.slice(rel + 1).trimEnd()
  const fresh = linkNames(op.related).filter((r) => !related.includes(`[[${r}]]`))
  if (fresh.length) related = related ? `${related}, ${links(fresh)}` : `## Related\n\n${links(fresh)}`
  return `${before}\n\n${op.addition}\n\n${evidence}\n${lines}${related ? `\n\n${related}` : ''}\n`
}

export function renderHubBlock(notes: string[], subfolders: string[]): string {
  const item = (n: string) => `- [[${n}]]`
  return [HUB_START, ...[...subfolders].sort().map(item), ...[...notes].sort().map(item), HUB_END].join('\n')
}

export function withHubBlock(existing: string | undefined, title: string, block: string): string {
  if (existing === undefined) return `# ${title}\n\n${block}\n`
  const start = existing.indexOf(HUB_START)
  const end = existing.indexOf(HUB_END)
  if (start >= 0 && end > start) return existing.slice(0, start) + block + existing.slice(end + HUB_END.length)
  return `${existing.trimEnd()}\n\n${block}\n`
}

export function day(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}
