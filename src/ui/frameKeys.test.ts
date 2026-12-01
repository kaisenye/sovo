// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { replayFrameKey } from './frameKeys'

const key = { key: 'r', code: 'KeyR', shift: false, control: false, alt: false, meta: false, repeat: false }

afterEach(() => {
  document.body.innerHTML = ''
})

describe('replayFrameKey', () => {
  it('replays a key typed inside a focused frame to the window listeners', () => {
    const frame = document.createElement('iframe')
    document.body.appendChild(frame)
    frame.focus()
    const seen: string[] = []
    const on = (e: KeyboardEvent) => seen.push(`${e.metaKey ? '⌘' : ''}${e.key}`)
    window.addEventListener('keydown', on)
    expect(replayFrameKey(key)).toBe(true)
    expect(replayFrameKey({ ...key, key: 'k', meta: true })).toBe(true)
    window.removeEventListener('keydown', on)
    expect(seen).toEqual(['r', '⌘k'])
  })

  it('leaves keys alone when focus is not in a frame: they already arrived', () => {
    const seen: string[] = []
    const on = (e: KeyboardEvent) => seen.push(e.key)
    window.addEventListener('keydown', on)
    expect(replayFrameKey(key)).toBe(false)
    window.removeEventListener('keydown', on)
    expect(seen).toEqual([])
  })
})
