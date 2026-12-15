import { useMemo } from 'react'
import { useStore } from '../data/store'
import { Donut } from '../components/Charts'
import { Delta, Empty, PeriodBar, TxRow } from '../components/ui'
import { CHART_COLORS } from '../lib/defaults'
import { money } from '../lib/format'
import { inRange, previousLabel, previousRange, range } from '../lib/period'
import { byCategory, categoryIndex, categoryName, total } from '../lib/stats'
import type { Tx } from '../types'

export default function Home({ onEdit, onAdd }: { onEdit: (t: Tx) => void; onAdd: () => void }) {
  const { txs, settings, period, compare } = useStore()
  const r = range(period)
  const inP = useMemo(() => txs.filter((t) => inRange(t.date, r)), [txs, r.from, r.to]) // eslint-disable-line react-hooks/exhaustive-deps
  const prevR = previousRange(period)
  const prev = useMemo(() => txs.filter((t) => inRange(t.date, prevR)), [txs, prevR.from, prevR.to]) // eslint-disable-line react-hooks/exhaustive-deps
  const inc = total(inP, 'income')
  const out = total(inP, 'expense')
  const pInc = total(prev, 'income')
  const pOut = total(prev, 'expense')
  const cats = [...byCategory(inP, 'expense')]
    .map(([id, value]) => ({ id, value }))
    .sort((a, b) => b.value - a.value)
  const slices = cats.map((c) => ({
    label: categoryName(settings, c.id),
    value: c.value,
    color: CHART_COLORS[categoryIndex(settings, c.id) % CHART_COLORS.length],
  }))
  const latest = [...txs].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 6)

  return (
    <>
      <PeriodBar />
      <section className="cards3">
        <div className="card stat">
          <span className="muted small">Entrate</span>
          <strong className="in">{money(inc)}</strong>
          {compare && <Delta now={inc} before={pInc} />}
        </div>
        <div className="card stat">
          <span className="muted small">Uscite</span>
          <strong className="out">{money(out)}</strong>
          {compare && <Delta now={out} before={pOut} invert />}
        </div>
        <div className="card stat balance">
          <span className="muted small">Saldo del periodo</span>
          <strong className={inc - out >= 0 ? 'in' : 'out'}>{money(inc - out)}</strong>
          <span className="muted small">Entrate meno uscite</span>
        </div>
      </section>
      {compare && <p className="muted small center">Confronto con {previousLabel(period)}</p>}

      <section className="card">
        <h2>Uscite per categoria</h2>
        {slices.length === 0 ? (
          <Empty>Nessuna uscita in questo periodo.</Empty>
        ) : (
          <div className="pie-wrap">
            <Donut slices={slices} center={money(out)} />
            <ul className="legend">
              {slices.slice(0, 5).map((s) => (
                <li key={s.label}>
                  <i style={{ background: s.color }} />
                  <span>{s.label}</span>
                  <b>{Math.round((s.value / out) * 100)}%</b>
                </li>
              ))}
              {slices.length > 5 && <li className="muted small">e altre {slices.length - 5} categorie</li>}
            </ul>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Ultimi movimenti</h2>
        {latest.length === 0 ? (
          <>
            <Empty>Ancora nessun movimento.</Empty>
            <button className="btn block" onClick={onAdd}>
              Inserisci il primo movimento
            </button>
          </>
        ) : (
          <div className="list">
            {latest.map((t) => (
              <TxRow key={t.id} tx={t} onClick={() => onEdit(t)} />
            ))}
          </div>
        )}
      </section>
    </>
  )
}
