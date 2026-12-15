import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Repo, Settings, Snapshot, Tx } from '../types'
import { idbDel, idbGet, idbSet } from '../lib/idb'
import { newPeriod, type Period } from '../lib/period'
import { todayISO } from '../lib/format'
import { setLocalMe } from './localRepo'

type Op = { kind: 'tx'; tx: Tx } | { kind: 'del'; id: string } | { kind: 'settings'; settings: Settings }

export interface Store {
  mode: 'local' | 'cloud'
  settings: Settings
  txs: Tx[]
  me: string
  setMe: (id: string) => void
  period: Period
  setPeriod: (p: Period) => void
  compare: boolean
  setCompare: (v: boolean) => void
  pending: number
  online: boolean
  toast: string | null
  notify: (msg: string) => void
  saveTx: (tx: Tx, photo?: Blob | null) => Promise<void>
  removeTx: (id: string) => Promise<void>
  saveSettings: (s: Settings) => Promise<void>
  receiptUrl: (ref: string) => Promise<string | null>
  reload: () => Promise<void>
  replaceAll: (snap: Snapshot) => Promise<void>
  inviteCode: string
  signOut?: () => void
}

const Ctx = createContext<Store | null>(null)

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('Store mancante')
  return s
}

function applyOutbox(snap: Snapshot, ops: Op[]): Snapshot {
  let { settings, txs } = snap
  txs = [...txs]
  for (const op of ops) {
    if (op.kind === 'settings') settings = op.settings
    else if (op.kind === 'del') txs = txs.filter((t) => t.id !== op.id)
    else {
      const i = txs.findIndex((t) => t.id === op.tx.id)
      if (i >= 0) txs[i] = op.tx
      else txs.push(op.tx)
    }
  }
  return { settings, txs }
}

interface Props {
  repo: Repo
  initialMe: string
  inviteCode?: string
  onSignOut?: () => void
  children: ReactNode
}

export function StoreProvider({ repo, initialMe, inviteCode = '', onSignOut, children }: Props) {
  const cacheKey = `cdf:cache:${repo.key}`
  const outKey = `cdf:outbox:${repo.key}`

  const [snap, setSnap] = useState<Snapshot | null>(() => {
    if (repo.mode === 'local') return null
    try {
      const raw = localStorage.getItem(cacheKey)
      return raw ? (JSON.parse(raw) as Snapshot) : null
    } catch {
      return null
    }
  })
  const [fatal, setFatal] = useState<string | null>(null)
  const [me, setMeState] = useState(initialMe)
  const [period, setPeriod] = useState<Period>(() => newPeriod(todayISO()))
  const [compare, setCompare] = useState(true)
  const [pending, setPending] = useState(0)
  const [online, setOnline] = useState(navigator.onLine)
  const [toast, setToast] = useState<string | null>(null)

  const outbox = useRef<Op[]>([])
  const flushing = useRef(false)
  const urlCache = useRef(new Map<string, string>())
  const toastTimer = useRef<number | undefined>(undefined)
  const debounce = useRef<number | undefined>(undefined)

  const notify = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3500)
  }, [])

  const persistOutbox = () => {
    localStorage.setItem(outKey, JSON.stringify(outbox.current))
    setPending(outbox.current.length)
  }

  const cache = useCallback(
    (s: Snapshot) => {
      if (repo.mode === 'cloud') {
        try {
          localStorage.setItem(cacheKey, JSON.stringify(s))
        } catch {
          /* quota piena: la cache è solo un aiuto */
        }
      }
    },
    [repo.mode, cacheKey],
  )

  const flush = useCallback(async () => {
    if (flushing.current) return
    flushing.current = true
    try {
      while (outbox.current.length) {
        const op = outbox.current[0]
        try {
          if (op.kind === 'tx') {
            let tx = op.tx
            if (tx.receipt?.startsWith('pending:')) {
              const pendingRef = tx.receipt
              const blob = await idbGet(pendingRef)
              if (blob) {
                const ref = await repo.putReceipt(blob, tx.id)
                tx = { ...tx, receipt: ref }
                const done = tx
                setSnap((p) => (p ? { ...p, txs: p.txs.map((t) => (t.id === done.id ? done : t)) } : p))
                await idbDel(pendingRef)
              } else {
                tx = { ...tx, receipt: null }
              }
            }
            await repo.upsertTx(tx)
          } else if (op.kind === 'del') {
            await repo.removeTx(op.id)
          } else {
            await repo.saveSettings(op.settings)
          }
          outbox.current.shift()
          persistOutbox()
        } catch (e) {
          const err = e as { code?: string; message?: string }
          if (err && err.code) {
            // rifiutata dal server (non è un problema di rete): la scarto per non bloccare la coda
            outbox.current.shift()
            persistOutbox()
            notify(`Operazione rifiutata dal server: ${err.message ?? err.code}`)
            continue
          }
          return // rete assente: riprovo più tardi
        }
      }
    } finally {
      flushing.current = false
      setPending(outbox.current.length)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, notify])

  const reload = useCallback(async () => {
    await flush()
    try {
      const fresh = await repo.load()
      const merged = applyOutbox(fresh, outbox.current)
      setSnap(merged)
      cache(fresh)
      setFatal(null)
    } catch (e) {
      setSnap((cur) => {
        if (!cur) setFatal((e as Error).message || 'Impossibile caricare i dati')
        return cur
      })
    }
  }, [flush, repo, cache])

  // avvio
  useEffect(() => {
    try {
      outbox.current = JSON.parse(localStorage.getItem(outKey) ?? '[]') as Op[]
    } catch {
      outbox.current = []
    }
    setPending(outbox.current.length)
    void reload()
    const unsub = repo.subscribe(() => {
      window.clearTimeout(debounce.current)
      debounce.current = window.setTimeout(() => void reload(), 500)
    })
    const on = () => {
      setOnline(true)
      void reload()
    }
    const off = () => setOnline(false)
    const vis = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    document.addEventListener('visibilitychange', vis)
    return () => {
      unsub()
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
      document.removeEventListener('visibilitychange', vis)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo])

  const mutate = useCallback(
    async (op: Op, apply: (s: Snapshot) => Snapshot) => {
      setSnap((cur) => {
        if (!cur) return cur
        const next = apply(cur)
        cache(next)
        return next
      })
      if (op.kind === 'settings') outbox.current = outbox.current.filter((o) => o.kind !== 'settings')
      if (op.kind === 'tx') outbox.current = outbox.current.filter((o) => !(o.kind === 'tx' && o.tx.id === op.tx.id))
      if (op.kind === 'del') outbox.current = outbox.current.filter((o) => !(o.kind === 'tx' && o.tx.id === op.id))
      outbox.current.push(op)
      persistOutbox()
      await flush()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [flush, cache],
  )

  const saveTx = useCallback(
    async (tx: Tx, photo?: Blob | null) => {
      let t = tx
      if (photo) {
        const ref = `pending:${tx.id}-${Date.now()}`
        await idbSet(ref, photo)
        t = { ...tx, receipt: ref }
      }
      await mutate({ kind: 'tx', tx: t }, (s) => {
        const txs = [...s.txs]
        const i = txs.findIndex((x) => x.id === t.id)
        if (i >= 0) txs[i] = t
        else txs.push(t)
        return { ...s, txs }
      })
    },
    [mutate],
  )

  const removeTx = useCallback(
    (id: string) => mutate({ kind: 'del', id }, (s) => ({ ...s, txs: s.txs.filter((t) => t.id !== id) })),
    [mutate],
  )

  const saveSettings = useCallback(
    (settings: Settings) => mutate({ kind: 'settings', settings }, (s) => ({ ...s, settings })),
    [mutate],
  )

  const replaceAll = useCallback(
    async (next: Snapshot) => {
      await saveSettings(next.settings)
      const have = new Set(snap?.txs.map((t) => t.id))
      for (const t of next.txs) await mutate({ kind: 'tx', tx: t }, (s) => ({ ...s, txs: have.has(t.id) ? s.txs.map((x) => (x.id === t.id ? t : x)) : [...s.txs, t] }))
    },
    [saveSettings, mutate, snap],
  )

  const receiptUrl = useCallback(
    async (ref: string) => {
      const hit = urlCache.current.get(ref)
      if (hit) return hit
      let url: string | null = null
      if (ref.startsWith('pending:')) {
        const b = await idbGet(ref)
        url = b ? URL.createObjectURL(b) : null
      } else {
        url = await repo.receiptUrl(ref)
      }
      if (url) urlCache.current.set(ref, url)
      return url
    },
    [repo],
  )

  const setMe = useCallback(
    (id: string) => {
      setMeState(id)
      if (repo.mode === 'local') setLocalMe(id)
    },
    [repo.mode],
  )

  const value = useMemo<Store | null>(
    () =>
      snap
        ? {
            mode: repo.mode,
            settings: snap.settings,
            txs: snap.txs,
            me,
            setMe,
            period,
            setPeriod,
            compare,
            setCompare,
            pending,
            online,
            toast,
            notify,
            saveTx,
            removeTx,
            saveSettings,
            receiptUrl,
            reload,
            replaceAll,
            inviteCode,
            signOut: onSignOut,
          }
        : null,
    [snap, repo.mode, me, setMe, period, compare, pending, online, toast, notify, saveTx, removeTx, saveSettings, receiptUrl, reload, replaceAll, inviteCode, onSignOut],
  )

  if (!value) {
    return (
      <div className="splash">
        {fatal ? (
          <>
            <p>Non riesco a caricare i dati.</p>
            <p className="muted small">{fatal}</p>
            <button className="btn" onClick={() => void reload()}>
              Riprova
            </button>
          </>
        ) : (
          <p className="muted">Caricamento…</p>
        )}
      </div>
    )
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
