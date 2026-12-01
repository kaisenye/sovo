import type { FrameKey } from '../../electron/preload'

/**
 * A key pressed while focus is inside a frame (a message body, a text file in
 * the viewer) as a keydown on the frame element, so it bubbles to the app's
 * window listeners as if the frame had not been there. Keys pressed anywhere
 * else already reached those listeners and are left alone. Returns whether
 * the key was replayed.
 */
export function replayFrameKey(k: FrameKey, doc: Document = document): boolean {
  const frame = doc.activeElement
  if (!frame || frame.tagName !== 'IFRAME') return false
  frame.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: k.key,
      code: k.code,
      shiftKey: k.shift,
      ctrlKey: k.control,
      altKey: k.alt,
      metaKey: k.meta,
      repeat: k.repeat,
      bubbles: true,
      cancelable: true
    })
  )
  return true
}
