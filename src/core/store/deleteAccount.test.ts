import { beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { closeDb, getDb, initDb } from './db.js'
import { deleteAccount, getSettings, setSetting } from './repo.js'

let file = ''

beforeEach(() => {
  closeDb()
  file = join(mkdtempSync(join(tmpdir(), 'delacct-')), 't.db')
  initDb(file)
  const db = getDb()
  db.prepare("INSERT INTO accounts (id,email) VALUES (1,'a@b.test'),(10,'c@d.test')").run()
  db.prepare("INSERT INTO folders (id, account_id, path) VALUES (1,1,'INBOX'),(2,10,'INBOX')").run()
  db.prepare(
    `INSERT INTO messages (id, account_id, folder_id, subject, body_text) VALUES
       (100,1,1,'quote for spindles','hello'),(101,1,1,'no files','x'),(200,10,2,'other inbox','y')`
  ).run()
  db.prepare(
    `INSERT INTO attachments (message_id, filename, storage_path) VALUES
       (100,'a.pdf','/x/100/0-a.pdf'),(100,'b.pdf','/x/100/1-b.pdf'),(101,'big.zip',NULL),(200,'c.pdf','/x/200/0-c.pdf')`
  ).run()
  setSetting('account.1.name', 'Ann')
  setSetting('account.1.avatar', 'data:')
  setSetting('signature:1', '<b>Ann</b>')
  setSetting('account.10.name', 'Cat')
  setSetting('signature:10', 'Cat')
  setSetting('theme', 'dark')
})

describe('deleteAccount', () => {
  it('removes the inbox, its mail and its own settings, and names the messages with files', () => {
    expect(deleteAccount(1)).toEqual([100])
    const db = getDb()
    const count = (sql: string): number => (db.prepare(sql).get() as { n: number }).n
    expect(count('SELECT count(*) n FROM accounts WHERE id = 1')).toBe(0)
    expect(count('SELECT count(*) n FROM messages WHERE account_id = 1')).toBe(0)
    expect(count('SELECT count(*) n FROM folders WHERE account_id = 1')).toBe(0)
    expect(count('SELECT count(*) n FROM attachments WHERE message_id IN (100, 101)')).toBe(0)
    expect(count('SELECT count(*) n FROM list_dirty WHERE account_id = 1')).toBe(0)
    // Search no longer finds its mail.
    expect(count("SELECT count(*) n FROM messages_fts WHERE messages_fts MATCH 'spindles'")).toBe(0)
    // account.1.* is not account.10.*: the other inbox keeps everything.
    expect(getSettings()).toEqual({ 'account.10.name': 'Cat', 'signature:10': 'Cat', theme: 'dark' })
    expect(count('SELECT count(*) n FROM messages WHERE account_id = 10')).toBe(1)
    expect(count('SELECT count(*) n FROM attachments WHERE message_id = 200')).toBe(1)
    expect(db.pragma('integrity_check', { simple: true })).toBe('ok')
  })

  it('leaves no word of the gone mail in the database file', () => {
    deleteAccount(1)
    closeDb()
    expect(readFileSync(file).includes('spindles')).toBe(false)
    expect(readFileSync(file).includes('other inbox')).toBe(true)
  })

  it('leaves secure_delete as it found it', () => {
    const before = getDb().pragma('secure_delete', { simple: true })
    deleteAccount(10)
    expect(getDb().pragma('secure_delete', { simple: true })).toBe(before)
  })
})
