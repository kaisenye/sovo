import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { LABEL_COLORS } from '../core/labelColors'
import { DEFAULT_SIDEBAR_LABELS, labelInk, rowChips, yourSidebarLabels } from './labelChips'

const row = (o: {
  ai_important?: number | null
  ai_category?: string | null
  ai_labels?: string | null
  server_labels?: string | null
}) => ({
  ai_important: null,
  ai_category: null,
  ai_labels: null,
  server_labels: null,
  ...o
})

describe('rowChips', () => {
  it('shows nothing for an unsorted row', () => {
    expect(rowChips(row({}))).toEqual([])
  })

  it('puts Important first, then the category, then the inbox labels', () => {
    expect(rowChips(row({ ai_important: 1, ai_category: 'billing', ai_labels: 'House' }))).toEqual([
      { name: 'Important', tone: 'important' },
      { name: 'Billing', tone: 'billing' },
      { name: 'House', tone: 'label' }
    ])
  })

  it('leaves out Other, a not-important verdict and a label repeating the category', () => {
    expect(rowChips(row({ ai_important: 0, ai_category: 'other', ai_labels: 'Auto' }))).toEqual([
      { name: 'Auto', tone: 'label' }
    ])
    expect(rowChips(row({ ai_category: 'billing', ai_labels: 'billing,USCIS' })).map((c) => c.name)).toEqual([
      'Billing',
      'USCIS'
    ])
  })

  it('adds the Gmail labels after the inbox\'s own, once each', () => {
    expect(rowChips(row({ ai_category: 'billing', ai_labels: 'House', server_labels: 'Billing,USCIS,house' })).map((c) => c.name)).toEqual([
      'Billing',
      'House',
      'USCIS'
    ])
  })

  it('never shows Personal or Work, only a Gmail label of that name', () => {
    expect(rowChips(row({ ai_important: 1, ai_category: 'work' })).map((c) => c.name)).toEqual(['Important'])
    expect(rowChips(row({ ai_category: 'personal' }))).toEqual([])
    expect(rowChips(row({ ai_category: 'work', server_labels: 'Work' })).map((c) => c.name)).toEqual(['Work'])
    expect(yourSidebarLabels({ provider: ['Work'], own: [] }).map((l) => l.chip)).toEqual(['gmail:Work'])
  })

  it('keeps every label: the row stacks three or more', () => {
    expect(rowChips(row({ ai_important: 1, ai_category: 'support', ai_labels: 'A,B,C' })).map((c) => c.name)).toEqual([
      'Important',
      'Support',
      'A',
      'B',
      'C'
    ])
  })
})

describe('sidebar labels', () => {
  it('always lists Important and every category but Personal, Work and Other', () => {
    expect(DEFAULT_SIDEBAR_LABELS.map((l) => l.name)).toEqual([
      'Important',
      'Billing',
      'Notification',
      'Marketing',
      'Newsletter',
      'Calendar',
      'Support'
    ])
  })

  it('puts the server labels before the inbox\'s own, skipping a name a default already has', () => {
    expect(yourSidebarLabels({ provider: ['Travel'], own: [{ name: 'USCIS', color: null }, { name: 'support', color: 'red' }] })).toEqual([
      { name: 'Travel', tone: 'label', chip: 'gmail:Travel' },
      { name: 'USCIS', tone: 'label', chip: 'label:USCIS' }
    ])
  })
})

describe('own label colours', () => {
  const own = [
    { name: 'Dealers', color: 'teal' as const },
    { name: 'Customers', color: null }
  ]
  it('tint the row chip and the sidebar dot; none stays grey', () => {
    expect(rowChips(row({ ai_labels: 'Dealers,Customers' }), {}, own)).toEqual([
      { name: 'Dealers', tone: 'teal' },
      { name: 'Customers', tone: 'label' }
    ])
    expect(yourSidebarLabels({ provider: [], own }).map((l) => l.tone)).toEqual(['teal', 'label'])
  })

  it('never mix with the colour of a Gmail label of the same name', () => {
    const gmail = { Dealers: { bg: '#4a86e8', fg: '#ffffff' }, Customers: { bg: '#4a86e8', fg: '#ffffff' } }
    expect(rowChips(row({ ai_labels: 'Customers', server_labels: 'Dealers' }), gmail, own)).toEqual([
      { name: 'Customers', tone: 'label' },
      { name: 'Dealers', tone: 'label', color: '#4a86e8' }
    ])
  })

  it('has a token and a tone rule for every colour', () => {
    const css = (f: string) => readFileSync(join(process.cwd(), 'src/ui/styles', f), 'utf8')
    for (const c of LABEL_COLORS) {
      expect(css('tokens.css')).toContain(`--tone-${c}:`)
      expect(css('app.css')).toContain(`[data-tone='${c}'] { --tone: var(--tone-${c}); }`)
    }
  })
})

describe('Gmail label colours', () => {
  it('take the colourful half of the pair, and none for a grey pair', () => {
    expect(labelInk({ bg: '#16a766', fg: '#ffffff' })).toBe('#16a766')
    expect(labelInk({ bg: '#b9e4d0', fg: '#0b804b' })).toBe('#0b804b')
    expect(labelInk({ bg: '#000000', fg: '#ffffff' })).toBeUndefined()
    expect(labelInk(undefined)).toBeUndefined()
  })

  it('colour the Gmail label chips and sidebar dots', () => {
    const colors = { USCIS: { bg: '#4a86e8', fg: '#ffffff' } }
    expect(rowChips(row({ server_labels: 'USCIS,House' }), colors)).toEqual([
      { name: 'USCIS', tone: 'label', color: '#4a86e8' },
      { name: 'House', tone: 'label' }
    ])
    expect(yourSidebarLabels({ provider: ['USCIS'], own: [], colors })[0].color).toBe('#4a86e8')
  })
})
