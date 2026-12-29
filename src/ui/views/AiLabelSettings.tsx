import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import { Check } from 'lucide-react'
import type { AccountSummary, AiLabel } from '../../../electron/preload'
import { LABEL_COLORS, type LabelColor } from '../../core/labelColors'
import { DEFAULT_SIDEBAR_LABELS } from '../labelChips'

/** The built-in labels, the first few by name (the sidebar lists them all). */
const FIXED = `${DEFAULT_SIDEBAR_LABELS.slice(0, 3).map((l) => l.name).join(', ')} and friends`

/** The Inbox split a label can add (Tab cycles splits); deleting the label removes it again. */
const splitQuery = (name: string): string => `ai:"${name}"`

interface Props {
  accounts: AccountSummary[]
  activeAccountId: number | null
  /** The classifier is on (with a key): only then does anything get labelled. */
  classifyOn: boolean
  /** Settings' Esc calls this first while the form is open. */
  closeForm: MutableRefObject<(() => void) | null>
  /** Start with the new label form open (the sidebar's +). */
  newLabel: boolean
}

/**
 * Settings → AI → Labels. The classifier always sorts into the fixed
 * categories; an inbox's own labels are only applied once the user adds them
 * here. Saving one sorts that inbox's last 14 days in the background, unless
 * only its colour changed. The form opens in the card: on top for a new label,
 * in the row's place for an edit.
 */
export function AiLabelSettings({ accounts, activeAccountId, classifyOn, closeForm, newLabel }: Props) {
  const [accountId, setAccountId] = useState<number | null>(
    accounts.some((a) => a.accountId === activeAccountId) ? activeAccountId : (accounts[0]?.accountId ?? null)
  )
  const [labels, setLabels] = useState<AiLabel[]>([])
  /** The label being edited, 'new', or null with the form closed. */
  const [editing, setEditing] = useState<number | 'new' | null>(newLabel ? 'new' : null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState<LabelColor | null>(null)
  const [asTab, setAsTab] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  useEffect(() => {
    if (accountId == null) return
    let live = true
    void window.api.aiLabels(accountId).then((l) => live && setLabels(l))
    return () => {
      live = false
    }
  }, [accountId])

  const open = (l: AiLabel | null): void => {
    setEditing(l?.id ?? 'new')
    setName(l?.name ?? '')
    setDescription(l?.description ?? '')
    setColor(l?.color ?? null)
    setAsTab(true)
    setError(null)
    setSaved(null)
  }
  const close = (): void => {
    setEditing(null)
    setError(null)
  }
  const root = useRef<HTMLDivElement>(null)
  const saving = useRef(false)
  // The card sits below the AI settings: bring the form into view.
  useEffect(() => {
    if (newLabel) root.current?.querySelector('form')?.scrollIntoView({ block: 'center' })
  }, [newLabel])
  useEffect(() => {
    if (editing == null) return
    closeForm.current = close
    return () => {
      closeForm.current = null
      // The form took the focus with it: hand it back to the button that opened it.
      requestAnimationFrame(() => {
        if (document.activeElement === document.body)
          root.current?.querySelector<HTMLElement>(`[data-opens="${editing}"]`)?.focus()
      })
    }
  }, [editing, closeForm])

  const pick = (id: number): void => {
    setAccountId(id)
    setSaved(null)
    close()
  }

  const save = async (): Promise<void> => {
    if (accountId == null || saving.current) return
    saving.current = true
    try {
      await store(accountId)
    } finally {
      saving.current = false
    }
  }

  const store = async (accountId: number): Promise<void> => {
    const before = labels.find((l) => l.id === editing)
    const r = await window.api.aiSaveLabel({
      id: typeof editing === 'number' ? editing : undefined,
      accountId,
      name,
      description,
      color
    })
    if (!r.ok) return setError(r.error)
    const splits = await window.api.listSplits()
    // A renamed label takes its split along.
    const old = before && splits.find((s) => !s.builtin && s.query === splitQuery(before.name))
    if (old && before.name !== r.label.name) await window.api.saveSplit({ id: old.id, name: r.label.name, query: splitQuery(r.label.name) })
    else if (!before && asTab && !splits.some((s) => s.query === splitQuery(r.label.name)))
      await window.api.saveSplit({ name: r.label.name, query: splitQuery(r.label.name) })
    setLabels(await window.api.aiLabels(accountId))
    setSaved(r.sorting ? `Sorting the last 14 days into ${r.label.name}…` : null)
    close()
  }

  const remove = async (l: AiLabel): Promise<void> => {
    await window.api.aiDeleteLabel(l.id)
    // The split goes only when no other inbox still has a label by that name.
    const others = await Promise.all(
      accounts.filter((a) => a.accountId !== l.account_id).map((a) => window.api.aiLabels(a.accountId))
    )
    if (!others.flat().some((o) => o.name.toLowerCase() === l.name.toLowerCase())) {
      const tab = (await window.api.listSplits()).find((s) => !s.builtin && s.query === splitQuery(l.name))
      if (tab) await window.api.deleteSplit(tab.id)
    }
    if (editing === l.id) close()
    setLabels((ls) => ls.filter((x) => x.id !== l.id))
  }

  const form = (
    <form
      className="ai-label-form"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <div className="ai-label-look">
        <span className="row-label" data-tone={color ?? 'label'} aria-hidden="true">
          {name.trim() || 'Label'}
        </span>
        <div className="ai-label-swatches" role="radiogroup" aria-label="Color">
          {[null, ...LABEL_COLORS].map((c) => (
            <label key={c ?? 'gray'} data-tone={c ?? 'label'} title={c ? c[0].toUpperCase() + c.slice(1) : 'Gray'}>
              <input
                type="radio"
                name="label-color"
                aria-label={c ?? 'gray'}
                checked={color === c}
                onChange={() => setColor(c)}
              />
              {color === c && <Check size={11} strokeWidth={3} aria-hidden="true" />}
            </label>
          ))}
        </div>
      </div>
      <input
        aria-label="Label name"
        placeholder="Name, e.g. Customers"
        maxLength={40}
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <textarea
        aria-label="What mail belongs under this label"
        placeholder="What goes here, e.g. orders, quotes, deliveries"
        maxLength={500}
        rows={2}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      {error && <p className="settings-error">{error}</p>}
      <div className="ai-label-actions">
        {editing === 'new' && (
          <label className="picker-check" title="Shows as a split in the Inbox (⇥ cycles splits)">
            <input type="checkbox" checked={asTab} onChange={(e) => setAsTab(e.target.checked)} />
            Inbox split
          </label>
        )}
        <button type="button" className="settings-link" onClick={close}>
          Cancel
        </button>
        <button type="submit" className="settings-primary" disabled={!name.trim() || !description.trim()}>
          {editing === 'new' ? 'Add label' : 'Save'}
        </button>
      </div>
    </form>
  )

  return (
    <div className="ai-labels" ref={root}>
      <div className="settings-group-head">
        <h2>Labels</h2>
        <button type="button" className="settings-primary" data-opens="new" disabled={editing === 'new'} onClick={() => open(null)}>
          New label
        </button>
      </div>
      <p className="settings-note">
        Mail lands in {FIXED}. Add your own; one mail can wear a few.
        {classifyOn ? '' : ' Turn on Sort new mail to use them.'}
      </p>
      {accounts.length > 1 && (
        <div className="sig-inboxes" role="tablist" aria-label="Inbox">
          {accounts.map((a) => (
            <button
              key={a.accountId}
              type="button"
              role="tab"
              aria-selected={accountId === a.accountId}
              onClick={() => pick(a.accountId)}
            >
              {a.email}
            </button>
          ))}
        </div>
      )}
      <div className="settings-card">
        {editing === 'new' && <div className="setting-row">{form}</div>}
        {labels.map((l) =>
          editing === l.id ? (
            <div key={l.id} className="setting-row">
              {form}
            </div>
          ) : (
            <div key={l.id} className="setting-row">
              <div className="setting-text">
                <span className="row-label" data-tone={l.color ?? 'label'}>
                  {l.name}
                </span>
                <div className="setting-desc" title={l.description}>
                  {l.description}
                </div>
              </div>
              <button type="button" className="settings-link" data-opens={l.id} aria-label={`Edit ${l.name}`} onClick={() => open(l)}>
                Edit
              </button>
              <button
                type="button"
                className="settings-remove"
                aria-label={`Delete ${l.name}`}
                onClick={() => void remove(l)}
              >
                Delete
              </button>
            </div>
          )
        )}
        {!labels.length && editing == null && (
          <div className="setting-row">
            <div className="setting-desc">No labels of your own yet.</div>
          </div>
        )}
      </div>
      {saved && (
        <p className="settings-note" role="status">
          {saved}
        </p>
      )}
    </div>
  )
}
