import type { MessageListRow } from './types.js'

/**
 * Search results from each account, as one list, newest first. Hits from one
 * account keep the order they came in: by date already, or closest spelling
 * first when only the typo fallback found anything.
 */
export function mergeByDate(lists: MessageListRow[][], limit: number): MessageListRow[] {
  const nonEmpty = lists.filter((l) => l.length)
  if (nonEmpty.length <= 1) return (nonEmpty[0] ?? []).slice(0, limit)
  return nonEmpty
    .flat()
    .sort((a, b) => (b.date ?? 0) - (a.date ?? 0))
    .slice(0, limit)
}
