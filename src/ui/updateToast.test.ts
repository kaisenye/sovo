import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetToasts, showToast, useToasts } from './toasts.js'
import { updateToast } from './updateToast.js'

describe('update toasts', () => {
  beforeEach(resetToasts)

  it('replaces one toast step by step, leaving nothing of the last', () => {
    const restart = vi.fn()
    const only = () => {
      const { toasts } = useToasts.getState()
      expect(toasts).toHaveLength(1)
      return toasts[0]
    }
    showToast(updateToast({ state: 'failed', step: 'check' }, restart))
    expect(only()).toMatchObject({ kind: 'error', title: 'Couldn’t check for updates' })

    showToast(updateToast({ state: 'checking' }, restart))
    expect(only()).toMatchObject({ title: 'Checking for updates…', detail: undefined, endsAt: null })

    showToast(updateToast({ state: 'downloading', version: '0.2.0' }, restart))
    expect(only()).toMatchObject({ title: 'Downloading Sovo 0.2.0…', endsAt: null })

    showToast(updateToast({ state: 'ready', version: '0.2.0' }, restart))
    only().action?.run()
    expect(restart).toHaveBeenCalledTimes(1)
    expect(only().endsAt).toBeNull()

    showToast(updateToast({ state: 'current', version: '0.2.0' }, restart))
    expect(only()).toMatchObject({ kind: 'success', detail: 'Version 0.2.0', action: undefined })
    expect(only().endsAt).not.toBeNull()
  })
})
