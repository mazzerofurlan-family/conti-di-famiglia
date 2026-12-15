import type { Repo, Settings, Snapshot, Tx } from '../types'
import { idbGet, idbSet } from '../lib/idb'

const KEY = 'cdf:local:snapshot'
const ME = 'cdf:local:me'

export function readLocal(): Snapshot | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Snapshot) : null
  } catch {
    return null
  }
}

function write(s: Snapshot) {
  localStorage.setItem(KEY, JSON.stringify(s))
}

export function initLocal(settings: Settings, me: string) {
  write({ settings, txs: [] })
  localStorage.setItem(ME, me)
}

export const getLocalMe = () => localStorage.getItem(ME)
export const setLocalMe = (id: string) => localStorage.setItem(ME, id)

export function restoreLocal(s: Snapshot) {
  write(s)
}

/** Modalità "solo questo dispositivo": nessun server, tutto in localStorage + IndexedDB. */
export function localRepo(): Repo {
  const cur = () => readLocal() ?? { settings: { familyName: '', members: [], categories: [] }, txs: [] }
  return {
    mode: 'local',
    key: 'local',
    async load() {
      return cur()
    },
    async upsertTx(tx: Tx) {
      const s = cur()
      const i = s.txs.findIndex((t) => t.id === tx.id)
      if (i >= 0) s.txs[i] = tx
      else s.txs.push(tx)
      write(s)
    },
    async removeTx(id) {
      const s = cur()
      s.txs = s.txs.filter((t) => t.id !== id)
      write(s)
    },
    async saveSettings(settings) {
      const s = cur()
      s.settings = settings
      write(s)
    },
    async putReceipt(blob, txId) {
      const ref = `local:${txId}-${Date.now()}`
      await idbSet(ref, blob)
      return ref
    },
    async receiptUrl(ref) {
      const b = await idbGet(ref)
      return b ? URL.createObjectURL(b) : null
    },
    subscribe() {
      return () => {}
    },
  }
}
