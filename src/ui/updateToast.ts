import type { UpdateStatus } from '../../electron/updater'
import type { ToastInput } from './toasts'

const FAILED = { check: 'check for updates', download: 'download the update', install: 'install the update' }

/**
 * The toast for each step of an update. One key, so a step replaces the last;
 * every field is set, because a replaced toast keeps what the new one omits.
 */
export function updateToast(s: UpdateStatus, restart: () => void): ToastInput {
  const base = { key: 'update', detail: undefined, action: undefined }
  switch (s.state) {
    case 'checking':
      return { ...base, kind: 'info', title: 'Checking for updates…', duration: null }
    case 'current':
      return { ...base, kind: 'success', title: 'Sovo is up to date', detail: `Version ${s.version}` }
    case 'downloading':
      return { ...base, kind: 'info', title: `Downloading Sovo ${s.version}…`, duration: null }
    case 'ready':
      return {
        ...base,
        kind: 'info',
        title: `Sovo ${s.version} is ready`,
        detail: 'Restart to update.',
        duration: null,
        action: { label: 'Restart', run: restart }
      }
    case 'failed':
      return {
        ...base,
        kind: 'error',
        title: `Couldn’t ${FAILED[s.step]}`,
        detail: s.step === 'install' ? 'macOS refused it. Try again later.' : 'Check your connection, or try again later.'
      }
  }
}
