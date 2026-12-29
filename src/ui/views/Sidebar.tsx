import { type CSSProperties } from 'react'
import { CheckSquare, Clock, Keyboard, PanelLeft, PenSquare, Plus, Search, Settings as SettingsIcon } from 'lucide-react'
import type { AccountSummary } from '../../../electron/preload'
import { AccountSwitcher } from './AccountSwitcher'
import type { Folder } from '../../core/store/types'
import type { FolderRole } from '../../core/store/folderRoles'
import { folderLabel } from '../format'
import { folderIcon } from '../folderIcons'
import { chipLabel, type ChipId } from '../chips'
import type { SidebarLabel } from '../labelChips'
import { REMINDERS_VIEW_ID, SEARCH_VIEW_ID } from '../store'

interface Props {
  email: string | null
  accounts: AccountSummary[]
  activeAccountId: number | null
  onSwitchAccount: (accountId: number) => void
  onAddAccount: () => void
  onReconnectAccount: (account: AccountSummary) => void
  folders: Folder[]
  activeFolderId: number | null
  onSelect: (id: number) => void
  onSettings: () => void
  onShortcuts: () => void
  onTasks: () => void
  onSearch: () => void
  onCompose: () => void
  tasksActive: boolean
  openTasks: number
  unread?: Record<number, number>
  /** Labels every inbox has: Important and the AI categories that show. */
  defaultLabels: SidebarLabel[]
  /** The inbox's own: Gmail labels, then Settings → AI labels. Listed above the defaults;
      null until read, and no labels show before that, so the defaults never jump down. */
  yourLabels: SidebarLabel[] | null
  /** The chip the Inbox is filtered on when it came from here, else null. */
  activeChip: ChipId | null
  onLabel: (chip: ChipId) => void
  /** Settings → AI with the new label form open. */
  onNewLabel: () => void
  /** ⌘B: fold the sidebar away (the tab bar shows the button while it is folded). */
  onHide: () => void
}

/** Special-use folders first, in the order a human expects them. */
const ORDER: FolderRole[] = ['inbox', 'drafts', 'sent', 'archive', 'all', 'junk', 'trash']

function rank(f: Folder): number {
  const i = f.role ? ORDER.indexOf(f.role) : -1
  return i === -1 ? ORDER.length : i
}

export function Sidebar({
  email,
  accounts,
  activeAccountId,
  onSwitchAccount,
  onAddAccount,
  onReconnectAccount,
  folders,
  activeFolderId,
  onSelect,
  onSettings,
  onShortcuts,
  onTasks,
  onSearch,
  onCompose,
  tasksActive,
  openTasks,
  unread,
  defaultLabels,
  yourLabels,
  activeChip,
  onLabel,
  onNewLabel,
  onHide
}: Props) {
  // Tasks opens over the current view; while it is open nothing else in the
  // sidebar is the current page.
  const current = tasksActive ? null : activeFolderId
  const sorted = [...folders].sort((a, b) => rank(a) - rank(b) || a.path.localeCompare(b.path))
  // A label view is its own place: the label is highlighted, not the Inbox under it.
  const labelOn = chipLabel(activeChip) !== null
  const labelItem = (l: SidebarLabel) => (
    <li key={l.chip}>
      <button
        className="folder-item"
        aria-current={!tasksActive && activeChip === l.chip}
        onClick={(e) => {
          e.currentTarget.blur()
          onLabel(l.chip)
        }}
      >
        <span
          className="label-dot"
          data-tone={l.color ? 'custom' : l.tone}
          style={l.color ? ({ '--tone': l.color } as CSSProperties) : undefined}
          aria-hidden="true"
        />
        <span className="folder-name">{l.name}</span>
      </button>
    </li>
  )

  const addLabel = (
    <button
      type="button"
      className="sidebar-labels-add"
      title="New label"
      aria-label="New label"
      onClick={(e) => {
        e.currentTarget.blur()
        onNewLabel()
      }}
    >
      <Plus size={13} strokeWidth={1.75} />
    </button>
  )

  return (
    <nav className="sidebar">
      {/* The traffic lights' row: the hide button sits at its right end. */}
      <div className="sidebar-top">
        <button
          className="tab-nav"
          title="Hide sidebar (⌘B)"
          aria-label="Hide sidebar"
          onClick={(e) => {
            e.currentTarget.blur()
            onHide()
          }}
        >
          <PanelLeft size={16} strokeWidth={2} />
        </button>
      </div>
      {/* Compose and Search first, above the mailbox (Scape). */}
      <div className="sidebar-actions">
        <button
          className="folder-item sidebar-compose"
          title="Compose (c)"
          onClick={(e) => {
            e.currentTarget.blur()
            onCompose()
          }}
        >
          <PenSquare className="folder-icon" size={15} strokeWidth={1.75} />
          <span className="folder-name">Compose</span>
          <kbd className="folder-key">c</kbd>
        </button>
        <button
          className="folder-item"
          title="Search (/)"
          aria-current={current === SEARCH_VIEW_ID}
          onClick={(e) => {
            e.currentTarget.blur()
            onSearch()
          }}
        >
          <Search className="folder-icon" size={15} strokeWidth={1.75} />
          <span className="folder-name">Search</span>
          <kbd className="folder-key">/</kbd>
        </button>
      </div>
      {/* Renders at any account count: "Add account" lives in this menu, so
          gating it on a second account made the first one impossible to add. */}
      {accounts.length > 0 ? (
        <AccountSwitcher
          accounts={accounts}
          activeAccountId={activeAccountId}
          onSwitch={onSwitchAccount}
          onAdd={onAddAccount}
          onReconnect={onReconnectAccount}
        />
      ) : (
        <div className="sidebar-account" title={email ?? undefined}>
          {email}
        </div>
      )}
      {/* Folders and labels scroll together; Reminders and Tasks stay pinned below. */}
      <div className="sidebar-nav">
        <ul className="folder-list">
          {sorted.map((f) => {
            const Icon = folderIcon(f)
            const count = unread?.[f.id] ?? 0
            return (
              <li key={f.id}>
                <button
                  className="folder-item"
                  aria-current={f.id === current && !labelOn}
                  onClick={(e) => {
                    // Keep focus on the document so j/k keeps working after a click.
                    e.currentTarget.blur()
                    onSelect(f.id)
                  }}
                >
                  <Icon className="folder-icon" size={15} strokeWidth={1.75} />
                  <span className="folder-name">{folderLabel(f)}</span>
                  {count > 0 && <span className="folder-count">{count}</span>}
                </button>
              </li>
            )
          })}
        </ul>

        {/* Labels under the folders (Scape's colour dots); each one filters the Inbox.
            Yours first; the + sits on whichever title comes first. */}
        {yourLabels && yourLabels.length > 0 && (
          <div className="sidebar-labels">
            <div className="sidebar-labels-head">
              <h2>Your labels</h2>
              {addLabel}
            </div>
            <ul className="folder-list">{yourLabels.map(labelItem)}</ul>
          </div>
        )}
        {yourLabels && (
          <div className="sidebar-labels">
            <div className="sidebar-labels-head">
              <h2>{yourLabels.length > 0 ? 'Default labels' : 'Labels'}</h2>
              {yourLabels.length === 0 && addLabel}
            </div>
            <ul className="folder-list">{defaultLabels.map(labelItem)}</ul>
          </div>
        )}
      </div>

      <div className="sidebar-tasks">
        <button
          className="folder-item"
          aria-current={current === REMINDERS_VIEW_ID}
          onClick={(e) => {
            e.currentTarget.blur()
            onSelect(REMINDERS_VIEW_ID)
          }}
        >
          <Clock className="folder-icon" size={15} strokeWidth={1.75} />
          <span className="folder-name">Reminders</span>
        </button>
        <button
          className="folder-item"
          aria-current={tasksActive}
          onClick={(e) => {
            e.currentTarget.blur()
            onTasks()
          }}
        >
          <CheckSquare className="folder-icon" size={15} strokeWidth={1.75} />
          <span className="folder-name">Tasks</span>
          {openTasks > 0 && <span className="folder-count">{openTasks}</span>}
        </button>
      </div>

      <div className="sidebar-footer">
        <button
          className="folder-item"
          title="Settings (⌘,)"
          onClick={(e) => {
            e.currentTarget.blur()
            onSettings()
          }}
        >
          <SettingsIcon className="folder-icon" size={15} strokeWidth={1.75} />
          <span className="folder-name">Settings</span>
        </button>
        <button
          className="sidebar-shortcuts"
          title="Keyboard shortcuts (⌘.)"
          aria-label="Keyboard shortcuts"
          onClick={(e) => {
            e.currentTarget.blur()
            onShortcuts()
          }}
        >
          <Keyboard size={15} strokeWidth={1.75} />
        </button>
      </div>
    </nav>
  )
}
