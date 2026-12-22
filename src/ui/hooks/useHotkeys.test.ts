import { describe, expect, it } from 'vitest'
import { isEditable } from './useHotkeys.js'

const el = (o: Record<string, unknown>) => ({ isContentEditable: false, ...o }) as unknown as EventTarget

describe('isEditable', () => {
  it('is true where keys are text', () => {
    expect(isEditable(el({ tagName: 'INPUT', type: 'text' }))).toBe(true)
    expect(isEditable(el({ tagName: 'INPUT', type: 'search' }))).toBe(true)
    expect(isEditable(el({ tagName: 'TEXTAREA' }))).toBe(true)
    expect(isEditable(el({ tagName: 'SELECT' }))).toBe(true)
    expect(isEditable(el({ tagName: 'DIV', isContentEditable: true }))).toBe(true)
  })
  it('is false on a ticked row checkbox, so ⌫ still trashes the selection', () => {
    expect(isEditable(el({ tagName: 'INPUT', type: 'checkbox' }))).toBe(false)
  })
  it('is false elsewhere', () => {
    expect(isEditable(el({ tagName: 'BUTTON' }))).toBe(false)
    expect(isEditable(null)).toBe(false)
  })
})
