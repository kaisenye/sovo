/**
 * The colours an inbox's own label can take (v26 ai_labels.color). Names, not
 * hex: each is a `--tone-<name>` token with a light and a dark value, so a
 * chip reads on either theme. No colour is the neutral grey. Pure, so main and
 * the renderer share it.
 */
export const LABEL_COLORS = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'indigo', 'purple', 'pink'] as const

export type LabelColor = (typeof LABEL_COLORS)[number]

/** A stored or received colour, or null (grey) for anything this build does not know. */
export function labelColor(v: unknown): LabelColor | null {
  return (LABEL_COLORS as readonly unknown[]).includes(v) ? (v as LabelColor) : null
}
