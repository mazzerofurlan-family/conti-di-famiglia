import { useEffect, useState, type ReactNode } from 'react'
import { useStore } from '../data/store'
import type { Tx } from '../types'
import { fmtDate, money, relDate } from '../lib/format'
import { label, range, shift, type PeriodMode } from '../lib/period'
import { categoryIndex, categoryName, personName, subName } from '../lib/stats'
import { CHART_COLORS } from '../lib/defaults'
import { IconClose, IconLeft, IconRight } from './Icons'

export function Modal({ children, onClose, title }: { children: ReactNode; onClose: () => void; title?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="modal-body" onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn modal-close" onClick={onClose} aria-label="Chiudi">
          <IconClose />
        </button>
        {children}
      </div>
    </div>
  )
}

const MODES: { id: PeriodMode; name: string }[] = [
  { id: 'month', name: 'Mese' },
  { id: 'semester', name: 'Semestre' },
  { id: 'year', name: 'Anno' },
  { id: 'custom', name: 'Periodo' },
]

export function PeriodBar({ showCompare = false }: { showCompare?: boolean }) {
  const { period, setPeriod, compare, setCompare } = useStore()
  const r = range(period)
  return (
    <section className="card period">
      <div className="seg" role="tablist" aria-label="Tipo di periodo">
        {MODES.map((m) => (
          <button
            key={m.id}
            role="tab"
            aria-selected={period.mode === m.id}
            className={period.mode === m.id ? 'on' : ''}
            onClick={() => setPeriod(m.id === 'custom' ? { ...period, mode: 'custom', from: r.from, to: r.to } : { ...period, mode: m.id })}
          >
            {m.name}
          </button>
        ))}
      </div>
      {period.mode === 'custom' ? (
        <div className="row two">
          <label className="field">
            <span>Dal</span>
            <input type="date" value={period.from} onChange={(e) => e.target.value && setPeriod({ ...period, from: e.target.value, anchor: e.target.value })} />
          </label>
          <label className="field">
            <span>Al</span>
            <input type="date" value={period.to} onChange={(e) => e.target.value && setPeriod({ ...period, to: e.target.value })} />
          </label>
        </div>
      ) : (
        <div className="stepper">
          <button className="icon-btn" onClick={() => setPeriod(shift(period, -1))} aria-label="Periodo precedente">
            <IconLeft />
          </button>
          <strong aria-live="polite">{label(period)}</strong>
          <button className="icon-btn" onClick={() => setPeriod(shift(period, 1))} aria-label="Periodo successivo">
            <IconRight />
          </button>
        </div>
      )}
      {showCompare && (
        <label className="check">
          <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} />
          <span>Confronta con il periodo precedente</span>
        </label>
      )}
    </section>
  )
}

export function Delta({ now, before, invert = false }: { now: number; before: number; invert?: boolean }) {
  if (before === 0 && now === 0) return <span className="delta flat">—</span>
  if (before === 0) return <span className="delta flat">nuovo</span>
  const d = ((now - before) / before) * 100
  const up = d > 0
  const good = invert ? !up : up
  const cls = Math.abs(d) < 0.5 ? 'flat' : good ? 'good' : 'bad'
  return (
    <span className={`delta ${cls}`}>
      {up ? '▲' : d < 0 ? '▼' : ''} {Math.abs(Math.round(d))}%
    </span>
  )
}

export function TxRow({ tx, onClick }: { tx: Tx; onClick?: () => void }) {
  const { settings } = useStore()
  const cat = categoryName(settings, tx.categoryId)
  const sub = subName(settings, tx.categoryId, tx.subId)
  const color = CHART_COLORS[categoryIndex(settings, tx.categoryId) % CHART_COLORS.length]
  const income = tx.type === 'income'
  return (
    <button className="tx" onClick={onClick}>
      <span className="dot" style={{ background: color }} aria-hidden>
        {cat.charAt(0).toUpperCase()}
      </span>
      <span className="tx-main">
        <strong>{tx.description || sub || cat}</strong>
        <small>
          {cat}
          {sub ? ` · ${sub}` : ''} · {personName(settings, tx.paidBy)} · {relDate(tx.date)}
        </small>
        {(tx.tax || tx.receipt) && (
          <span className="tags">
            {tx.tax && <em>730</em>}
            {tx.receipt && <em>foto</em>}
          </span>
        )}
      </span>
      <span className={`amt ${income ? 'in' : 'out'}`}>
        {income ? '+' : '−'} {money(tx.amount)}
      </span>
    </button>
  )
}

export function ReceiptThumb({ refId }: { refId: string }) {
  const { receiptUrl } = useStore()
  const [url, setUrl] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let alive = true
    void receiptUrl(refId).then((u) => alive && setUrl(u))
    return () => {
      alive = false
    }
  }, [refId, receiptUrl])
  if (!url) return <span className="thumb empty">…</span>
  return (
    <>
      <button type="button" className="thumb" onClick={() => setOpen(true)} aria-label="Apri la foto dello scontrino">
        <img src={url} alt="Scontrino" />
      </button>
      {open && (
        <Modal onClose={() => setOpen(false)} title="Scontrino">
          <img className="receipt-full" src={url} alt="Scontrino" />
        </Modal>
      )}
    </>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>
}

export function DateHeading({ date }: { date: string }) {
  return <h3 className="day">{relDate(date) === fmtDate(date) ? fmtDate(date) : `${relDate(date)} · ${fmtDate(date)}`}</h3>
}
