import { describe, expect, it, vi } from 'vitest'
import { CHECK_EVERY_MS, FIRST_CHECK_MS, startUpdater, type UpdaterLike } from './updater'

function fakeUpdater() {
  const handlers: Record<string, (arg: never) => void> = {}
  const u = {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    logger: null as unknown,
    on: (event: string, fn: (arg: never) => void) => {
      handlers[event] = fn
      return u
    },
    checkForUpdates: vi.fn(() => Promise.resolve(null)),
    quitAndInstall: vi.fn()
  }
  return { u, emit: (event: string, arg: unknown) => handlers[event]?.(arg as never) }
}

function start(isPackaged: boolean) {
  const { u, emit } = fakeUpdater()
  const timers: { fn: () => void; ms: number }[] = []
  const repeats: { fn: () => void; ms: number }[] = []
  const notify = vi.fn()
  const updates = startUpdater({
    updater: u as unknown as UpdaterLike,
    isPackaged,
    notify,
    setTimer: (fn, ms) => timers.push({ fn, ms }),
    setRepeat: (fn, ms) => repeats.push({ fn, ms })
  })
  return { u, emit, timers, repeats, notify, updates }
}

describe('startUpdater', () => {
  it('does nothing in dev', () => {
    const { u, timers, repeats, updates } = start(false)
    expect(timers).toEqual([])
    expect(repeats).toEqual([])
    expect(u.autoDownload).toBe(false)
    updates.install()
    expect(u.quitAndInstall).not.toHaveBeenCalled()
  })

  it('checks after launch and then on a timer, downloading in the background', () => {
    const { u, timers, repeats } = start(true)
    expect(u.autoDownload).toBe(true)
    expect(u.autoInstallOnAppQuit).toBe(true)
    expect(timers.map((t) => t.ms)).toEqual([FIRST_CHECK_MS])
    expect(repeats.map((t) => t.ms)).toEqual([CHECK_EVERY_MS])
    timers[0].fn()
    repeats[0].fn()
    expect(u.checkForUpdates).toHaveBeenCalledTimes(2)
  })

  it('tells the windows once downloaded, stops checking, and installs on request', () => {
    const { u, emit, repeats, notify, updates } = start(true)
    expect(updates.ready()).toBeNull()
    updates.install()
    expect(u.quitAndInstall).not.toHaveBeenCalled()

    emit('update-downloaded', { version: '0.2.0' })
    expect(notify).toHaveBeenCalledWith('0.2.0')
    expect(updates.ready()).toBe('0.2.0')

    repeats[0].fn()
    expect(u.checkForUpdates).not.toHaveBeenCalled()

    updates.install()
    expect(u.quitAndInstall).toHaveBeenCalledTimes(1)
  })

  it('a failed check is logged, not thrown', async () => {
    const { u, timers } = start(true)
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    u.checkForUpdates.mockReturnValueOnce(Promise.reject(new Error('offline')))
    timers[0].fn()
    await Promise.resolve()
    await Promise.resolve()
    expect(err).toHaveBeenCalled()
    err.mockRestore()
  })
})
