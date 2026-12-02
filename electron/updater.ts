/**
 * Auto-update for the packaged app (electron-updater, feed from
 * electron-builder.yml `publish`). Checks a little after launch and then every
 * few hours, downloads in the background, and tells the renderer once an
 * update is ready; the renderer shows a toast whose Restart calls `install`.
 * An update not installed by hand installs on the next quit.
 *
 * Never runs in dev: there is no app-update.yml to read and nothing to replace.
 * On macOS Squirrel only accepts an update signed by the same identity as the
 * running app, so an ad-hoc build checks and downloads but cannot install.
 */

export interface UpdaterLike {
  autoDownload: boolean
  autoInstallOnAppQuit: boolean
  logger: unknown
  on(event: 'update-downloaded', fn: (info: { version: string }) => void): unknown
  on(event: 'error', fn: (err: Error) => void): unknown
  checkForUpdates(): Promise<unknown>
  quitAndInstall(): void
}

export interface UpdaterDeps {
  updater: UpdaterLike
  isPackaged: boolean
  /** Tells every window an update is ready. */
  notify: (version: string) => void
  setTimer?: (fn: () => void, ms: number) => unknown
  setRepeat?: (fn: () => void, ms: number) => unknown
}

/** Long enough that launch (sync, IDLE, first paint) is done first. */
export const FIRST_CHECK_MS = 15_000
export const CHECK_EVERY_MS = 4 * 60 * 60 * 1000

export interface Updates {
  /** The version downloaded and waiting for a restart, if any. */
  ready(): string | null
  /** Quits and installs; a no-op until an update is ready. */
  install(): void
}

export function startUpdater(deps: UpdaterDeps): Updates {
  const { updater } = deps
  let readyVersion: string | null = null
  const off: Updates = { ready: () => null, install: () => {} }
  if (!deps.isPackaged) return off

  updater.autoDownload = true
  updater.autoInstallOnAppQuit = true
  updater.logger = console
  updater.on('update-downloaded', (info) => {
    readyVersion = info.version
    deps.notify(info.version)
  })
  // Offline, feed down, bad signature: try again at the next check, quietly.
  updater.on('error', (err) => console.error('[update]', err?.message ?? err))

  const check = (): void => {
    // Downloaded already: nothing newer matters until the restart.
    if (readyVersion) return
    updater.checkForUpdates().catch((err) => console.error('[update] check failed:', err?.message ?? err))
  }
  ;(deps.setTimer ?? setTimeout)(check, FIRST_CHECK_MS)
  ;(deps.setRepeat ?? setInterval)(check, CHECK_EVERY_MS)

  return {
    ready: () => readyVersion,
    install: () => {
      if (readyVersion) updater.quitAndInstall()
    }
  }
}
