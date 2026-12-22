/**
 * Auto-update for the packaged app (electron-updater, feed from
 * electron-builder.yml `publish`). Checks a little after launch and then every
 * few hours, downloads in the background, and tells the renderer once an
 * update is ready; the renderer shows a toast whose Restart calls `install`.
 * An update not installed by hand installs on the next quit. Sovo → Check for
 * Updates… (`checkNow`) runs the same check and reports each step.
 *
 * Never runs in dev: there is no app-update.yml to read and nothing to replace.
 * On macOS Squirrel only accepts an update signed by the same identity as the
 * running app, so an ad-hoc build checks and downloads but cannot install.
 */

/** What the renderer shows as a toast. A background check only reports `ready`, or that macOS then refused it. */
export type UpdateStatus =
  | { state: 'checking' }
  | { state: 'current'; version: string }
  | { state: 'downloading'; version: string }
  | { state: 'ready'; version: string }
  | { state: 'failed'; step: 'check' | 'download' | 'install' }

export interface UpdaterLike {
  autoDownload: boolean
  autoInstallOnAppQuit: boolean
  logger: unknown
  on(event: 'update-downloaded', fn: (info: { version: string }) => void): unknown
  on(event: 'error', fn: (err: Error) => void): unknown
  checkForUpdates(): Promise<{
    isUpdateAvailable: boolean
    updateInfo: { version: string }
    downloadPromise?: Promise<unknown> | null
  } | null>
  quitAndInstall(): void
}

export interface UpdaterDeps {
  updater: UpdaterLike
  isPackaged: boolean
  /** The running version. */
  version: string
  /** Tells every window. */
  report: (status: UpdateStatus) => void
  setTimer?: (fn: () => void, ms: number) => unknown
  setRepeat?: (fn: () => void, ms: number) => unknown
}

/** Long enough that launch (sync, IDLE, first paint) is done first. */
export const FIRST_CHECK_MS = 15_000
export const CHECK_EVERY_MS = 4 * 60 * 60 * 1000
/** electron-updater's own timeout never arms under Electron's net, so a silent proxy would hang a check. */
export const CHECK_TIMEOUT_MS = 30_000

export interface Updates {
  /** What a window opened now should show: a step under way, or an update waiting. */
  status(): UpdateStatus | null
  /** Quits and installs; a no-op until an update is ready. */
  install(): void
  /** A check the user asked for: says how it goes, up to date and failures included. */
  checkNow(): Promise<void>
}

export function startUpdater(deps: UpdaterDeps): Updates {
  const { updater } = deps
  let readyVersion: string | null = null
  let last: UpdateStatus | null = null
  const report = (s: UpdateStatus): void => {
    last = s
    deps.report(s)
  }
  const off: Updates = { status: () => null, install: () => {}, checkNow: async () => {} }
  if (!deps.isPackaged) return off

  updater.autoDownload = true
  updater.autoInstallOnAppQuit = true
  updater.logger = console
  updater.on('update-downloaded', (info) => {
    readyVersion = info.version
    report({ state: 'ready', version: info.version })
  })
  // Offline or feed down: try again at the next check, quietly. Once ready, it
  // is Squirrel refusing the update (it checks the signature only then), and
  // the Restart on offer would do nothing.
  updater.on('error', (err) => {
    console.error('[update]', err?.message ?? err)
    if (!readyVersion) return
    readyVersion = null
    report({ state: 'failed', step: 'install' })
  })

  const check = (): void => {
    // Downloaded already: nothing newer matters until the restart.
    if (readyVersion) return
    updater
      .checkForUpdates()
      .then((r) => r?.downloadPromise)
      .catch((err) => console.error('[update] check failed:', err?.message ?? err))
  }
  const checkNow = async (): Promise<void> => {
    if (readyVersion) return report({ state: 'ready', version: readyVersion })
    let step: 'check' | 'download' = 'check'
    report({ state: 'checking' })
    try {
      // Joins a check or download the timer already started.
      const r = await within(updater.checkForUpdates(), CHECK_TIMEOUT_MS)
      if (readyVersion) return report({ state: 'ready', version: readyVersion })
      if (!r?.isUpdateAvailable) return report({ state: 'current', version: deps.version })
      step = 'download'
      report({ state: 'downloading', version: r.updateInfo.version })
      await r.downloadPromise
    } catch (err) {
      console.error(`[update] ${step} failed:`, (err as Error)?.message ?? err)
      // Ready meanwhile, or a refusal already reported.
      if (last?.state !== 'ready' && last?.state !== 'failed') report({ state: 'failed', step })
    }
  }
  ;(deps.setTimer ?? setTimeout)(check, FIRST_CHECK_MS)
  ;(deps.setRepeat ?? setInterval)(check, CHECK_EVERY_MS)

  return {
    status: () => (last?.state === 'current' || last?.state === 'failed' ? null : last),
    install: () => {
      if (readyVersion) updater.quitAndInstall()
    },
    checkNow
  }
}

function within<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timed out')), ms)
  })
  return Promise.race([p, late]).finally(() => clearTimeout(timer))
}
