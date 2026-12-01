// @vitest-environment jsdom
import { act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Compose } from './Compose'
import { composeOpen, emptyCompose, useStore } from '../store'
import { useToasts } from '../toasts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/** A promise the test settles by hand, to hold main "busy". */
function held<T>(): { promise: Promise<T>; resolve: (v: T) => void } {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

let host: HTMLDivElement
let root: Root
let save: ReturnType<typeof held<{ ok: true; draftId: number }>>
let queue: ReturnType<typeof held<{ ok: true; outboxId: number; sendAt: number } | { ok: false; error: string }>>
const onSent = vi.fn()

/** As App renders it: only an open compose (not one being sent) is on screen. */
function Host(): ReactElement | null {
  const compose = useStore((s) => s.compose)
  const close = useStore((s) => s.closeCompose)
  return composeOpen(compose) ? (
    <Compose compose={compose} me={{ name: 'Me', email: 'me@x.test' }} cancelOnReplyDefault={false} onClose={close} onSent={onSent} />
  ) : null
}

beforeEach(() => {
  save = held()
  queue = held()
  onSent.mockReset()
  ;(window as unknown as { api: unknown }).api = {
    listSnippets: () => Promise.resolve([]),
    searchContacts: () => Promise.resolve([]),
    saveDraft: () => save.promise,
    queueSend: () => queue.promise
  }
  useStore.setState({ compose: { ...emptyCompose(), to: 'bob@y.test', subject: 'Hi', body: '<div>Hello</div>' } })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root.render(<Host />))
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  useStore.setState({ compose: null })
})

const send = () => act(() => host.querySelector<HTMLButtonElement>('.compose-send')!.click())
const settle = async () => {
  await act(async () => save.resolve({ ok: true, draftId: 7 }))
}

describe('sending hands the keys back at once', () => {
  it('takes the card off screen before main answers, then closes it', async () => {
    send()
    // Main has not answered: the card is gone and ⌘K / list keys are the app's.
    expect(host.querySelector('.compose-card')).toBeNull()
    expect(composeOpen(useStore.getState().compose)).toBe(false)
    await settle()
    await act(async () => queue.resolve({ ok: true, outboxId: 3, sendAt: Date.now() + 5000 }))
    expect(onSent).toHaveBeenCalledOnce()
    expect(useStore.getState().compose).toBeNull()
  })

  it('brings the card back with its text and the error when the send fails', async () => {
    send()
    await settle()
    await act(async () => queue.resolve({ ok: false, error: 'SMTP down' }))
    expect(onSent).not.toHaveBeenCalled()
    const c = useStore.getState().compose!
    expect(composeOpen(c)).toBe(true)
    expect(c.draftId).toBe(7)
    expect(host.querySelector('.compose-error')?.textContent).toContain('SMTP down')
    expect(host.querySelector('.compose-body')?.innerHTML).toContain('Hello')
  })

  it('leaves a compose opened during the send alone', async () => {
    send()
    act(() => useStore.setState({ compose: { ...emptyCompose(), to: 'ann@z.test', subject: 'Other' } }))
    await settle()
    await act(async () => queue.resolve({ ok: false, error: 'SMTP down' }))
    const c = useStore.getState().compose!
    expect(c.subject).toBe('Other')
    expect(c.draftId).toBeNull()
    expect(useToasts.getState().toasts.some((t) => t.title === 'Could not send')).toBe(true)
  })
})
