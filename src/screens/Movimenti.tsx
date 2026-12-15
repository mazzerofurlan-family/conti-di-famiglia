import { useMemo, useState } from 'react'
import { useStore } from '../data/store'
import { DateHeading, Empty, PeriodBar, TxRow } from '../components/ui'
import { COMMON } from '../lib/defaults'
import { money } from '../lib/format'
import { inRange, range } from '../lib/period'
import { categoryName, personName, subName, total } from '../lib/stats'
import type { Tx } from '../types'

export default function Movimenti({ onEdit }: { onEdit: (t: Tx) => void }) {
  const { txs, settings, period } = useStore()
  const [q, setQ] = useState('')
  const [type, setType] = useState<'all' | 'expense' | 'income'>('all')
  const [cat, setCat] = useState('')
  const [who, setWho] = useState('')
  const [scope, setScope] = useState<'period' | 'all'>('period')
  const r = range(period)

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return txs
      .filter((t) => (scope === 'all' ? true : inRange(t.date, r)))
      .filter((t) => (type === 'all' ? true : t.type === type))
      .filter((t) => (cat ? t.categoryId === cat : true))
      .filter((t) => (who ? t.paidBy === who : true))
      .filter((t) => {
        if (!needle) return true
        const hay = `${t.description} ${categoryName(settings, t.categoryId)} ${subName(settings, t.categoryId, t.subId)} ${personName(settings, t.paidBy)} ${t.method}`.toLowerCase()
        return hay.includes(needle)
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  }, [txs, settings, q, type, cat, who, scope, r.from, r.to]) // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => {
    const g: { date: string; items: Tx[] }[] = []
    for (const t of list) {
      const last = g[g.length - 1]
      if (last && last.date === t.date) last.items.push(t)
      else g.push({ date: t.date, items: [t] })
    }
    return g
  }, [list])

  return (
    <>
      <section className="card">
        <label className="field">
          <span>Cerca</span>
          <input type="search" placeholder="Descrizione, categoria, persona…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="seg">
          {(
            [
              ['all', 'Tutti'],
              ['expense', 'Uscite'],
              ['income', 'Entrate'],
            ] as const
          ).map(([id, name]) => (
            <button key={id} className={type === id ? 'on' : ''} onClick={() => setType(id)}>
              {name}
            </button>
          ))}
        </div>
        <div className="row two">
          <label className="field">
            <span>Categoria</span>
            <select value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="">Tutte</option>
              {settings.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Persona</span>
            <select value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="">Tutte</option>
              {settings.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
              <option value={COMMON}>Comune</option>
            </select>
          </label>
        </div>
        <div className="seg">
          <button className={scope === 'period' ? 'on' : ''} onClick={() => setScope('period')}>
            Periodo selezionato
          </button>
          <button className={scope === 'all' ? 'on' : ''} onClick={() => setScope('all')}>
            Tutto l'archivio
          </button>
        </div>
      </section>
      {scope === 'period' && <PeriodBar />}

      <p className="muted small center">
        {list.length} movimenti · entrate {money(total(list, 'income'))} · uscite {money(total(list, 'expense'))}
      </p>

      {groups.length === 0 ? (
        <Empty>Nessun movimento trovato.</Empty>
      ) : (
        groups.map((g) => (
          <section key={g.date}>
            <DateHeading date={g.date} />
            <div className="card list">
              {g.items.map((t) => (
                <TxRow key={t.id} tx={t} onClick={() => onEdit(t)} />
              ))}
            </div>
          </section>
        ))
      )}
    </>
  )
}
