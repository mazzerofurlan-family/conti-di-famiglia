import { useMemo, useState } from 'react'
import { useStore } from '../data/store'
import { Bars, Donut } from '../components/Charts'
import { Delta, Empty, PeriodBar } from '../components/ui'
import { IconLeft, IconRight } from '../components/Icons'
import { CHART_COLORS, COMMON } from '../lib/defaults'
import { download, txToCsv } from '../lib/files'
import { MONTHS, money, pct } from '../lib/format'
import { inRange, previousLabel, previousRange, range } from '../lib/period'
import { byCategory, byPerson, categoryIndex, categoryName, delta, monthly, personName, total } from '../lib/stats'

export default function Analisi() {
  const [tab, setTab] = useState<'over' | 'year'>('over')
  return (
    <>
      <div className="seg">
        <button className={tab === 'over' ? 'on' : ''} onClick={() => setTab('over')}>
          Panoramica
        </button>
        <button className={tab === 'year' ? 'on' : ''} onClick={() => setTab('year')}>
          Resoconto annuale
        </button>
      </div>
      {tab === 'over' ? <Overview /> : <YearReport />}
    </>
  )
}

function Overview() {
  const { txs, settings, period, compare } = useStore()
  const r = range(period)
  const inP = useMemo(() => txs.filter((t) => inRange(t.date, r)), [txs, r.from, r.to]) // eslint-disable-line react-hooks/exhaustive-deps
  const pr = previousRange(period)
  const prev = useMemo(() => txs.filter((t) => inRange(t.date, pr)), [txs, pr.from, pr.to]) // eslint-disable-line react-hooks/exhaustive-deps
  const out = total(inP, 'expense')
  const cur = byCategory(inP, 'expense')
  const bef = byCategory(prev, 'expense')
  const rows = [...cur].map(([id, value]) => ({ id, value, before: bef.get(id) ?? 0 })).sort((a, b) => b.value - a.value)
  const slices = rows.map((x) => ({ label: categoryName(settings, x.id), value: x.value, color: CHART_COLORS[categoryIndex(settings, x.id) % CHART_COLORS.length] }))
  const persons = [...byPerson(inP)].sort((a, b) => b[1] - a[1])
  const year = Number(period.anchor.slice(0, 4))
  const series = monthly(txs, year).map((m, i) => ({ label: MONTHS[i].charAt(0), a: m.income, b: m.expense }))

  return (
    <>
      <PeriodBar showCompare />
      <section className="card">
        <h2>Distribuzione delle uscite</h2>
        {rows.length === 0 ? (
          <Empty>Nessuna uscita in questo periodo.</Empty>
        ) : (
          <>
            <div className="pie-wrap center">
              <Donut slices={slices} center={money(out)} />
            </div>
            <table className="table">
              <thead>
                <tr>
                  <th>Categoria</th>
                  <th className="num">Importo</th>
                  <th className="num">%</th>
                  {compare && <th className="num">vs prec.</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((x, i) => (
                  <tr key={x.id}>
                    <td>
                      <i className="sw" style={{ background: slices[i].color }} /> {slices[i].label}
                    </td>
                    <td className="num">{money(x.value)}</td>
                    <td className="num">{Math.round((x.value / out) * 100)}%</td>
                    {compare && (
                      <td className="num">
                        <Delta now={x.value} before={x.before} invert />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {compare && <p className="muted small">Confronto con {previousLabel(period)}.</p>}
          </>
        )}
      </section>

      <section className="card">
        <h2>Chi ha speso</h2>
        {persons.length === 0 ? (
          <Empty>Nessuna uscita in questo periodo.</Empty>
        ) : (
          <div className="hbars">
            {persons.map(([id, v]) => (
              <div key={id}>
                <div className="hb-top">
                  <span>{personName(settings, id)}</span>
                  <b>{money(v)}</b>
                </div>
                <div className="track">
                  <div className="fill" style={{ width: `${(v / persons[0][1]) * 100}%`, background: id === COMMON ? 'var(--muted)' : 'var(--brand)' }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <h2>Entrate e uscite nel {year}</h2>
        <Bars data={series} />
      </section>
    </>
  )
}

function YearReport() {
  const { txs, settings, period } = useStore()
  const [year, setYear] = useState(Number(period.anchor.slice(0, 4)))
  const cur = useMemo(() => txs.filter((t) => t.date.startsWith(`${year}-`)), [txs, year])
  const prev = useMemo(() => txs.filter((t) => t.date.startsWith(`${year - 1}-`)), [txs, year])
  const inc = total(cur, 'income')
  const out = total(cur, 'expense')
  const saving = inc - out
  const savingPct = inc > 0 ? (saving / inc) * 100 : 0
  const m = monthly(cur, year)
  const worst = m.reduce((best, x, i) => (x.expense > m[best].expense ? i : best), 0)
  const c1 = byCategory(cur, 'expense')
  const c0 = byCategory(prev, 'expense')
  const ids = [...new Set([...c1.keys(), ...c0.keys()])]
  const rows = ids
    .map((id) => ({ id, now: c1.get(id) ?? 0, before: c0.get(id) ?? 0 }))
    .sort((a, b) => b.now - a.now)
  const risen = rows.filter((x) => x.now > x.before).sort((a, b) => b.now - b.before - (a.now - a.before))[0]
  const hasPrev = prev.length > 0

  return (
    <div className="print-area">
      <section className="card period">
        <div className="stepper">
          <button className="icon-btn" onClick={() => setYear(year - 1)} aria-label="Anno precedente">
            <IconLeft />
          </button>
          <strong>Anno {year}</strong>
          <button className="icon-btn" onClick={() => setYear(year + 1)} aria-label="Anno successivo">
            <IconRight />
          </button>
        </div>
      </section>

      {cur.length === 0 ? (
        <Empty>Nessun movimento registrato nel {year}.</Empty>
      ) : (
        <>
          <section className="cards2">
            <div className="card stat">
              <span className="muted small">Entrate totali</span>
              <strong className="in">{money(inc)}</strong>
            </div>
            <div className="card stat">
              <span className="muted small">Uscite totali</span>
              <strong className="out">{money(out)}</strong>
            </div>
            <div className="card stat">
              <span className="muted small">Risparmio annuale</span>
              <strong className={saving >= 0 ? 'in' : 'out'}>{money(saving)}</strong>
            </div>
            <div className="card stat">
              <span className="muted small">Risparmio %</span>
              <strong>{inc > 0 ? `${Math.round(savingPct)}%` : '—'}</strong>
            </div>
          </section>

          <section className="card">
            <h2>In sintesi</h2>
            <ul className="facts">
              <li>
                Mese con maggiori uscite: <b>{m[worst].expense > 0 ? `${MONTHS[worst]} (${money(m[worst].expense)})` : '—'}</b>
              </li>
              <li>
                Categoria con il maggiore aumento: <b>{risen && hasPrev ? `${categoryName(settings, risen.id)} (+${money(risen.now - risen.before)})` : '—'}</b>
              </li>
              {!hasPrev && <li className="muted">Nel {year - 1} non ci sono movimenti: i confronti compariranno dal prossimo anno.</li>}
            </ul>
          </section>

          <section className="card">
            <h2>Andamento mensile</h2>
            <Bars data={m.map((x, i) => ({ label: MONTHS[i].charAt(0), a: x.income, b: x.expense }))} />
          </section>

          <section className="card">
            <h2>Confronto con il {year - 1}</h2>
            <table className="table">
              <thead>
                <tr>
                  <th>Categoria</th>
                  <th className="num">{year}</th>
                  <th className="num">Var. vs {year - 1}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => {
                  const d = delta(x.now, x.before)
                  return (
                    <tr key={x.id}>
                      <td>{categoryName(settings, x.id)}</td>
                      <td className="num">{money(x.now)}</td>
                      <td className="num">
                        {hasPrev ? (
                          <>
                            {x.now - x.before >= 0 ? '+' : '−'}
                            {money(Math.abs(x.now - x.before))}
                            {d !== null && <small className="muted"> ({pct(d)})</small>}
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  )
                })}
                <tr className="sum">
                  <td>Totale uscite</td>
                  <td className="num">{money(out)}</td>
                  <td className="num">{hasPrev ? `${out - total(prev, 'expense') >= 0 ? '+' : '−'}${money(Math.abs(out - total(prev, 'expense')))}` : '—'}</td>
                </tr>
              </tbody>
            </table>
          </section>

          <div className="row two no-print">
            <button className="btn" onClick={() => download(`conti-${year}.csv`, txToCsv(cur, settings), 'text/csv;charset=utf-8')}>
              Esporta per Excel
            </button>
            <button className="btn" onClick={() => window.print()}>
              Stampa / salva PDF
            </button>
          </div>
        </>
      )}
    </div>
  )
}
