import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

/** A chip's text on its 12 % tint (`.row-label` in app.css), from the tokens of each theme. */
const read = (f: string): string => readFileSync(join(process.cwd(), 'src/ui/styles', f), 'utf8')
const css = read('tokens.css')
const block = (start: string): string => {
  const from = css.indexOf(start)
  return css.slice(from, css.indexOf('\n}', from))
}
type Rgb = number[]
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const mix = (a: Rgb, b: Rgb, p: number): Rgb => a.map((v, i) => v * p + b[i] * (1 - p))
const lum = (c: Rgb): number => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: Rgb, b: Rgb): number => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

describe('label chip contrast', () => {
  it('is measured the way .row-label draws it', () => {
    const app = read('app.css')
    expect(app).toContain('background: color-mix(in srgb, var(--tone, var(--tone-label)) 12%, var(--bg));')
    expect(app).toContain('color: color-mix(in srgb, var(--tone, var(--tone-label)) var(--tone-ink), var(--text-primary));')
    expect(app).toContain('color: color-mix(in srgb, var(--tone) var(--tone-ink-custom), var(--text-primary));')
  })

  const themes = {
    light: ":root[data-theme='light'] {",
    dark: ":root[data-theme='dark'] {",
    system: ":root:not([data-theme='light']) {"
  }
  it.each(Object.entries(themes))('clears 4.5:1 for every tone in the %s theme', (_name, start) => {
    const t = block(start)
    const value = (n: string): string => t.match(new RegExp(`--${n}: ([^;]+);`))![1]
    const [bg, text] = [rgb(value('bg')), rgb(value('text-primary'))]
    const check = (hue: Rgb, ink: string): number =>
      contrast(mix(hue, text, parseFloat(value(ink)) / 100), mix(hue, bg, 0.12))
    const tones = [...t.matchAll(/--tone-([a-z]+): (#[0-9a-f]{6});/g)]
    expect(tones).toHaveLength(11)
    for (const [, name, hex] of tones) expect(check(rgb(hex), 'tone-ink'), name).toBeGreaterThanOrEqual(4.5)
    // Gmail label colours, its palest included.
    for (const hex of ['#fef1d1', '#fbe983', '#c6f3de', '#fad165', '#ffad47', '#43d692', '#f691b3'])
      expect(check(rgb(hex), 'tone-ink-custom'), hex).toBeGreaterThanOrEqual(4.5)
  })
})
