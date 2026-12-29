/**
 * Classifier categories that never show as a label. Personal and Work still
 * tell the classifier (and Clean up noise) that mail is a person's, not
 * noise, but as labels they only say what Important already does; Other says
 * nothing. Pure, so main and the renderer share it.
 */
const HIDDEN: readonly string[] = ['personal', 'work', 'other']

export const isShownCategory = (id: string): boolean => !HIDDEN.includes(id)
