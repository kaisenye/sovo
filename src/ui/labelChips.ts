import type { LabelColor } from '../core/labelColors'
import { isShownCategory } from '../core/shownCategories'
import type { MessageListRow } from '../core/store/types'
import { gmailChip, labelChip, type ChipId } from './chips'

import { AI_CATEGORY_IDS, categoryName, type AiCategoryId } from './categories'

export { categoryName }

/** A chip's colour: Important, one per category, an own label's pick, or `label` (grey). */
export type ChipTone = 'important' | 'label' | AiCategoryId | LabelColor

export interface LabelChipView {
  name: string
  tone: ChipTone
  /** A Gmail label's own colour (labelInk), which overrides the tone's. */
  color?: string
}

/** Gmail label colours by label name, as Gmail defines them. */
export type LabelColors = Record<string, { bg: string; fg: string }>

/** An inbox's own labels with the colours picked in Settings → AI. */
export type OwnLabels = { name: string; color: LabelColor | null }[]

function chroma(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return Math.max(...c) - Math.min(...c)
}

/**
 * The one colour a Gmail label pair stands for: of its background and text,
 * the more colourful (Gmail pairs a hue with white, black or a tint of
 * itself). Undefined for a grey pair, which keeps the neutral chip.
 */
export function labelInk(c: { bg: string; fg: string } | undefined): string | undefined {
  if (!c) return undefined
  const ink = chroma(c.bg) >= chroma(c.fg) ? c.bg : c.fg
  return chroma(ink) < 40 ? undefined : ink
}


/**
 * Scape's row chips: Important when the classifier said so, then the category
 * (Personal, Work and Other never show: `isShownCategory`), then the inbox's own labels, then
 * its Gmail labels. A name already shown is not repeated.
 */
export function rowChips(
  r: Pick<MessageListRow, 'ai_important' | 'ai_category' | 'ai_labels' | 'server_labels'>,
  colors: LabelColors = {},
  own: OwnLabels = []
): LabelChipView[] {
  const chips: LabelChipView[] = []
  if (r.ai_important === 1) chips.push({ name: 'Important', tone: 'important' })
  const cat = r.ai_category?.toLowerCase()
  if (cat && isShownCategory(cat)) chips.push({ name: categoryName(cat), tone: cat as ChipTone })
  const seen = new Set(chips.map((c) => c.name.toLowerCase()))
  const fresh = (name: string): boolean => !!name && !seen.has(name.toLowerCase()) && !!seen.add(name.toLowerCase())
  for (const name of (r.ai_labels?.split(',') ?? []).filter(fresh)) {
    const color = own.find((l) => l.name.toLowerCase() === name.toLowerCase())?.color
    chips.push({ name, tone: color ?? 'label' })
  }
  for (const name of (r.server_labels?.split(',') ?? []).filter(fresh)) {
    const color = labelInk(colors[name])
    chips.push(color ? { name, tone: 'label', color } : { name, tone: 'label' })
  }
  return chips
}

/** One row of the sidebar's Labels: what it shows and the chip it filters on. */
export interface SidebarLabel extends LabelChipView {
  chip: ChipId
}

/**
 * The labels every inbox has: Important, then each AI category in the
 * classifier's order, without the ones that never show (`isShownCategory`).
 */
export const DEFAULT_SIDEBAR_LABELS: SidebarLabel[] = [
  { name: 'Important', tone: 'important', chip: labelChip('Important') },
  ...AI_CATEGORY_IDS.filter(isShownCategory).map((id) => ({
    name: categoryName(id),
    tone: id,
    chip: labelChip(categoryName(id))
  }))
]

/** The inbox's own labels for the sidebar: the mail server's (Gmail) first, then the ones defined in Settings → AI. */
export function yourSidebarLabels(r: { provider: string[]; own: OwnLabels; colors?: LabelColors }): SidebarLabel[] {
  const reserved = new Set(DEFAULT_SIDEBAR_LABELS.map((l) => l.name.toLowerCase()))
  return [
    ...r.provider.map((n) => {
      const color = labelInk(r.colors?.[n])
      return { name: n, tone: 'label' as const, chip: gmailChip(n), ...(color ? { color } : {}) }
    }),
    ...r.own
      .filter((l) => !reserved.has(l.name.toLowerCase()))
      .map((l) => ({ name: l.name, tone: l.color ?? ('label' as const), chip: labelChip(l.name) }))
  ]
}
