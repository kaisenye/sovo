import { beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { closeDb, getDb, initDb } from './db.js'
import { upsertMessage } from './repo.js'
import { listWhere, searchMessages } from './search.js'

let uid = 0

beforeEach(() => {
  closeDb()
  initDb(join(mkdtempSync(join(tmpdir(), 'searchops-')), 't.db'))
  uid = 0
  const db = getDb()
  db.prepare("INSERT INTO accounts (id,email) VALUES (1,'me@x.test'),(2,'you@y.test')").run()
  db.prepare(
    `INSERT INTO folders (id,account_id,path,name,role) VALUES
       (1,1,'INBOX','INBOX','inbox'),(2,1,'Archive','Archive','archive'),
       (3,1,'Projects','Projects',NULL),(4,2,'INBOX','INBOX','inbox')`
  ).run()
})

function add(o: {
  subject: string
  body?: string
  from?: string
  to?: string
  cc?: string
  folder?: number
  account?: number
  date?: number
}): number {
  uid++
  return upsertMessage({
    account_id: o.account ?? 1,
    folder_id: o.folder ?? 1,
    uid,
    message_id: `<s${uid}@t>`,
    thread_id: `<s${uid}@t>`,
    in_reply_to: null,
    from_addr: o.from ?? 'x@z.test',
    from_name: null,
    to_addrs: o.to ?? '[]',
    cc_addrs: o.cc ?? '[]',
    subject: o.subject,
    date: o.date ?? uid * 1000,
    snippet: null,
    body_text: o.body ?? null
  })
}

const ids = (q: string, account = 1) =>
  searchMessages(account, q)
    .map((r) => r.id)
    .sort((a, b) => a - b)

describe('search order', () => {
  it('lists hits newest first, however well an older one matches', () => {
    const day = 86_400_000
    const now = Date.now()
    // Rare words score high: without other mail every relevance score is near zero.
    for (let i = 0; i < 40; i++) add({ subject: `filler ${i}`, body: 'nothing here', date: now })
    const subject = add({ subject: 'joe joe joe', from: 'joe@z.test', date: now - 21 * day })
    const newest = add({ subject: 'Re: tools', body: 'thanks joe', date: now - day })
    const middle = add({ subject: 'Fw: joe', date: now - 8 * day })
    expect(searchMessages(1, 'joe').map((r) => r.id)).toEqual([newest, middle, subject])
    // The cap keeps the newest, not the best scored.
    expect(searchMessages(1, 'joe', 1).map((r) => r.id)).toEqual([newest])
  })
})

describe('search operators', () => {
  it('ORs terms and operators, Gmail-style (OR binds tighter than AND)', () => {
    const a = add({ subject: 'invoice march', from: 'ann@z.test' })
    const b = add({ subject: 'receipt april', from: 'bob@z.test' })
    add({ subject: 'hello', from: 'cy@z.test' })
    expect(ids('invoice OR receipt')).toEqual([a, b])
    expect(ids('from:ann OR from:bob')).toEqual([a, b])
    expect(ids('march invoice OR receipt')).toEqual([a])
  })

  it('drops a -term and a -operator', () => {
    add({ subject: 'invoice march', from: 'ann@z.test' })
    const may = add({ subject: 'invoice may', from: 'bob@z.test' })
    expect(ids('invoice -march')).toEqual([may])
    expect(ids('invoice -from:ann')).toEqual([may])
  })

  it('matches a "phrase" as words in that order', () => {
    const a = add({ subject: 'quarterly report due' })
    add({ subject: 'report on the quarterly numbers' })
    expect(ids('"quarterly report"')).toEqual([a])
  })

  it('filters in: by role or folder name; in:done means the Done folder', () => {
    const inbox = add({ subject: 'plan' })
    const done = add({ subject: 'plan', folder: 2 })
    const proj = add({ subject: 'plan', folder: 3 })
    expect(ids('plan in:inbox')).toEqual([inbox])
    expect(ids('plan in:done')).toEqual([done])
    expect(ids('plan in:projects')).toEqual([proj])
  })

  it('treats in:constructor / in:__proto__ as a folder name, not a prototype key', () => {
    add({ subject: 'plan' })
    expect(() => ids('plan in:constructor')).not.toThrow()
    expect(ids('plan in:constructor')).toEqual([])
    expect(ids('plan in:__proto__')).toEqual([])
    expect(ids('plan in:tostring')).toEqual([])
  })

  it('filters label: on the Gmail labels of the same account', () => {
    const a = add({ subject: 'plan' })
    add({ subject: 'plan' })
    const db = getDb()
    const label = Number(db.prepare("INSERT INTO labels (account_id, name) VALUES (1, 'Work')").run().lastInsertRowid)
    db.prepare('INSERT INTO message_labels (message_id, label_id) VALUES (?, ?)').run(a, label)
    expect(ids('label:work')).toEqual([a])
    expect(ids('plan -label:Work').length).toBe(1)
  })

  it('filters before: and after: by day, and treats a bad date as text', () => {
    const jan10 = add({ subject: 'plan', date: new Date(2026, 0, 10, 12).getTime() })
    const jan20 = add({ subject: 'plan', date: new Date(2026, 0, 20, 12).getTime() })
    expect(ids('plan after:2026/01/15')).toEqual([jan20])
    expect(ids('plan before:2026-01-15')).toEqual([jan10])
    expect(ids('after:2026/01/20')).toEqual([jan20])
    expect(ids('plan before:2026-13-40')).toEqual([])
  })

  it('keeps every search inside its account', () => {
    const mine = add({ subject: 'budget' })
    add({ subject: 'budget', account: 2, folder: 4 })
    expect(ids('budget OR nothing')).toEqual([mine])
  })
})

const to = (...addrs: [string, string | null][]) => JSON.stringify(addrs.map(([address, name]) => ({ address, name })))

describe('searching by address', () => {
  it('finds mail by who it went to: an address, its domain or a name, in To or Cc', () => {
    const sent = add({ subject: 'Pricing', from: 'me@x.test', to: to(['bob.smith@globex.io', 'Bob Smith']) })
    const cc = add({ subject: 'Kickoff', from: 'ann@z.test', cc: to(['carol@globex.io', 'Carol']) })
    add({ subject: 'Unrelated', from: 'dan@z.test', to: to(['me@x.test', null]) })
    expect(ids('bob.smith@globex.io')).toEqual([sent])
    expect(ids('Bob')).toEqual([sent])
    expect(ids('globex.io')).toEqual([sent, cc])
    expect(ids('carol@globex.io')).toEqual([cc])
    expect(ids('to:bob')).toEqual([sent])
    expect(ids('cc:carol')).toEqual([cc])
  })

  it('matches an address whole, not its parts scattered through the mail', () => {
    const a = add({ subject: 'Quote', from: 'ann@z.test' })
    add({ subject: 'z test', body: 'ann said hi' })
    expect(ids('ann@z.test')).toEqual([a])
    // Still prefix-matches the address being typed.
    expect(ids('ann@z.te')).toEqual([a])
  })

  it('does not match the JSON keys of the address columns', () => {
    add({ subject: 'Hello', to: to(['bob@globex.io', 'Bob']) })
    expect(ids('name')).toEqual([])
    expect(ids('address')).toEqual([])
    expect(ids('to:name')).toEqual([])
  })

  it('keeps the index right through flag, subject and recipient changes', () => {
    const id = add({ subject: 'Pricing', to: to(['bob@globex.io', 'Bob']) })
    const db = getDb()
    db.prepare(`UPDATE messages SET flags = '["\\Seen"]' WHERE id = ?`).run(id)
    expect(ids('pricing')).toEqual([id])
    db.prepare("UPDATE messages SET subject = 'Renamed', to_addrs = ? WHERE id = ?").run(to(['eve@initech.io', 'Eve']), id)
    expect(ids('pricing')).toEqual([])
    expect(ids('bob')).toEqual([])
    expect(ids('renamed eve')).toEqual([id])
    db.exec("INSERT INTO messages_fts (messages_fts) VALUES ('integrity-check')")
  })
})

describe('searching Chinese', () => {
  it('finds a word inside a run of Han characters, short or long', () => {
    const a = add({ subject: '关于刀柄询价单的回复', body: '请查收附件中的报价' })
    add({ subject: '会议纪要' })
    expect(ids('询价')).toEqual([a])
    expect(ids('询价单')).toEqual([a])
    expect(ids('报价')).toEqual([a])
    expect(ids('刀柄 报价')).toEqual([a])
    expect(ids('采购')).toEqual([])
  })

  it('finds a Chinese recipient name, mixes with English words and operators, and negates', () => {
    const a = add({ subject: 'HIPPSC 报价', from: 'li@hippsc.cn', to: to(['wang@client.cn', '王经理']) })
    const b = add({ subject: '报价 draft', from: 'zhou@z.cn' })
    expect(ids('经理')).toEqual([a])
    expect(ids('报价 hippsc')).toEqual([a])
    expect(ids('报价 from:zhou')).toEqual([b])
    expect(ids('报价 -经理')).toEqual([b])
  })

  it('filters a list by a Chinese word', () => {
    const w = listWhere('询价')
    expect(w.sql).toContain('LIKE')
    expect(w.params).toEqual(['%询价%', '%询价%'])
  })
})
