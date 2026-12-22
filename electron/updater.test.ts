import { describe, expect, it, vi } from 'vitest'
import { CHECK_EVERY_MS, CHECK_TIMEOUT_MS, FIRST_CHECK_MS, startUpdater, type UpdaterLike } from './updater'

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
    checkForUpdates: vi.fn((): ReturnType<UpdaterLike['checkForUpdates']> => Promise.resolve(null)),
    quitAndInstall: vi.fn()
  }
  return { u, emit: (event: string, arg: unknown) => handlers[event]?.(arg as never) }
}

function start(isPackaged: boolean) {
  const { u, emit } = fakeUpdater()
  const timers: { fn: () => void; ms: number }[] = []
  const repeats: { fn: () => void; ms: number }[] = []
  const report = vi.fn()
  const updates = startUpdater({
    updater: u as unknown as UpdaterLike,
    isPackaged,
    version: '0.1.0',
    report,
    setTimer: (fn, ms) => timers.push({ fn, ms }),
    setRepeat: (fn, ms) => repeats.push({ fn, ms })
  })
  return { u, emit, timers, repeats, report, updates }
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
    const { u, emit, repeats, report, updates } = start(true)
    expect(updates.status()).toBeNull()
    updates.install()
    expect(u.quitAndInstall).not.toHaveBeenCalled()

    emit('update-downloaded', { version: '0.2.0' })
    expect(report).toHaveBeenCalledWith({ state: 'ready', version: '0.2.0' })
    expect(updates.status()).toEqual({ state: 'ready', version: '0.2.0' })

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

  it('a background check says nothing when up to date', async () => {
    const { timers, report } = start(true)
    timers[0].fn()
    await new Promise((r) => setTimeout(r))
    expect(report).not.toHaveBeenCalled()
  })

  it('checkNow says it is up to date', async () => {
    const { u, report, updates } = start(true)
    u.checkForUpdates.mockResolvedValueOnce({ isUpdateAvailable: false, updateInfo: { version: '0.1.0' } })
    await updates.checkNow()
    expect(report.mock.calls.flat()).toEqual([{ state: 'checking' }, { state: 'current', version: '0.1.0' }])
  })

  it('checkNow follows a download to ready, then offers it again without checking', async () => {
    const { u, emit, report, updates } = start(true)
    let done = (): void => {}
    u.checkForUpdates.mockResolvedValueOnce({
      isUpdateAvailable: true,
      updateInfo: { version: '0.2.0' },
      downloadPromise: new Promise<void>((r) => (done = r))
    })
    const checking = updates.checkNow()
    await new Promise((r) => setTimeout(r))
    emit('update-downloaded', { version: '0.2.0' })
    done()
    await checking
    const ready = { state: 'ready', version: '0.2.0' }
    expect(report.mock.calls.flat()).toEqual([{ state: 'checking' }, { state: 'downloading', version: '0.2.0' }, ready])
    await updates.checkNow()
    expect(report).toHaveBeenLastCalledWith(ready)
    expect(u.checkForUpdates).toHaveBeenCalledTimes(1)
  })

  it('checkNow says which step failed', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { u, report, updates } = start(true)
    u.checkForUpdates.mockRejectedValueOnce(new Error('offline'))
    await updates.checkNow()
    expect(report).toHaveBeenLastCalledWith({ state: 'failed', step: 'check' })
    u.checkForUpdates.mockResolvedValueOnce({
      isUpdateAvailable: true,
      updateInfo: { version: '0.2.0' },
      downloadPromise: Promise.reject(new Error('dropped'))
    })
    await updates.checkNow()
    expect(report).toHaveBeenLastCalledWith({ state: 'failed', step: 'download' })
    err.mockRestore()
  })

  it('takes the offer back when macOS refuses the update, and checks again', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { u, emit, repeats, report, updates } = start(true)
    let refuse = (_: Error): void => {}
    u.checkForUpdates.mockResolvedValueOnce({
      isUpdateAvailable: true,
      updateInfo: { version: '0.2.0' },
      downloadPromise: new Promise((_, reject) => (refuse = reject))
    })
    const checking = updates.checkNow()
    await new Promise((r) => setTimeout(r))
    emit('update-downloaded', { version: '0.2.0' })
    // Squirrel's error reaches the listener, then the download promise.
    emit('error', new Error('code signature'))
    refuse(new Error('code signature'))
    await checking
    expect(report).toHaveBeenLastCalledWith({ state: 'failed', step: 'install' })
    expect(updates.status()).toBeNull()
    updates.install()
    expect(u.quitAndInstall).not.toHaveBeenCalled()
    repeats[0].fn()
    expect(u.checkForUpdates).toHaveBeenCalledTimes(2)
    err.mockRestore()
  })

  it('gives up on a check that never answers', async () => {
    vi.useFakeTimers()
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { u, report, updates } = start(true)
    u.checkForUpdates.mockReturnValueOnce(new Promise(() => {}))
    const checking = updates.checkNow()
    expect(updates.status()).toEqual({ state: 'checking' })
    await vi.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS)
    await checking
    expect(report).toHaveBeenLastCalledWith({ state: 'failed', step: 'check' })
    err.mockRestore()
    vi.useRealTimers()
  })
})
