import { useMemo, useState } from 'react'
import { useStore } from '../data/store'
import { Empty, ReceiptThumb } from '../components/ui'
import { IconLeft, IconRight } from '../components/Icons'
import { TAX_CATEGORIES } from '../lib/defaults'
import { download, txToCsv } from '../lib/files'
import { fmtDate, money } from '../lib/format'
import { categoryName, personName } from '../lib/stats'
import type { Tx, TaxStatus } from '../types'

const STATUS: { id: TaxStatus; name: string }[] = [
  { id: 'to_verify', name: 'Da verificare' },
  { id: 'verified', name: 'Verificata' },
  { id: 'unusable', name: 'Non utilizzabile' },
]

export default function Fiscale({ onEdit }: { onEdit: (t: Tx) => void }) {
  const { txs, settings, period, saveTx, notify } = useStore()
  const [year, setYear] = useState(Number(period.anchor.slice(0, 4)))
  const [who, setWho] = useState('')
  const list = useMemo(
    () =>
      txs
        .filter((t) => t.tax && t.date.startsWith(`${year}-`))
        .filter((t) => (who ? t.taxOwner === who : true))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [txs, year, who],
  )
  const count = (s: TaxStatus) => list.filter((t) => t.taxStatus === s).length
  const usable = list.filter((t) => t.taxStatus !== 'unusable')
  const catsInData = [...new Set(usable.map((t) => t.taxCategory ?? 'Altre spese agevolabili'))]
  const cats = [...TAX_CATEGORIES, ...catsInData.filter((c) => !TAX_CATEGORIES.includes(c))]
  const sumCat = (c: string) => usable.filter((t) => (t.taxCategory ?? 'Altre spese agevolabili') === c).reduce((s, t) => s + t.amount, 0)

  const setStatus = async (t: Tx, taxStatus: TaxStatus) => {
    await saveTx({ ...t, taxStatus, updatedAt: new Date().toISOString() })
    notify('Stato aggiornato')
  }

  return (
    <>
      <section className="card period">
        <div className="stepper">
          <button className="icon-btn" onClick={() => setYear(year - 1)} aria-label="Anno precedente">
            <IconLeft />
          </button>
          <strong>Archivio fiscale {year}</strong>
          <button className="icon-btn" onClick={() => setYear(year + 1)} aria-label="Anno successivo">
            <IconRight />
          </button>
        </div>
        <label className="field">
          <span>Intestatario</span>
          <select value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">Tutti</option>
            {settings.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="cards3">
        <div className="card stat">
          <span className="muted small">Documenti archiviati</span>
          <strong>{list.length}</strong>
        </div>
        <div className="card stat">
          <span className="muted small">Da verificare</span>
          <strong className="warn">{count('to_verify')}</strong>
        </div>
        <div className="card stat">
          <span className="muted small">Verificati</span>
          <strong className="in">{count('verified')}</strong>
        </div>
      </section>

      <section className="card">
        <h2>Categorie fiscali</h2>
        <table className="table">
          <tbody>
            {cats.map((c) => (
              <tr key={c}>
                <td>{c}</td>
                <td className="num">{money(sumCat(c))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">Gli importi escludono le spese segnate "Non utilizzabile". Non ogni spesa sanitaria o assicurativa è detraibile: l'ammissibilità dipende dal tipo di spesa e dai requisiti fiscali. In caso di dubbio chiedi al tuo CAF o commercialista.</p>
        <button className="btn block" disabled={list.length === 0} onClick={() => download(`archivio-fiscale-${year}.csv`, txToCsv(list, settings, true), 'text/csv;charset=utf-8')}>
          Esporta archivio fiscale
        </button>
      </section>

      <section>
        <h2 className="section-title">Spese segnate per il 730</h2>
        {list.length === 0 ? (
          <Empty>Nessuna spesa segnata per il 730 nel {year}. Quando inserisci una spesa attiva l'opzione "Spesa da considerare per il 730".</Empty>
        ) : (
          list.map((t) => (
            <div className="card tax-item" key={t.id}>
              <div className="tax-top">
                <button className="linklike" onClick={() => onEdit(t)}>
                  <strong>{t.description}</strong>
                  <small className="muted">
                    {fmtDate(t.date)} · {categoryName(settings, t.categoryId)} · {t.taxCategory} · {personName(settings, t.taxOwner)} · {t.method}
                  </small>
                </button>
                <b>{money(t.amount)}</b>
              </div>
              <div className="tax-bottom">
                <label className="field inline">
                  <span className="sr">Stato</span>
                  <select value={t.taxStatus ?? 'to_verify'} onChange={(e) => void setStatus(t, e.target.value as TaxStatus)}>
                    {STATUS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                {t.receipt ? <ReceiptThumb refId={t.receipt} /> : <span className="muted small">Nessun documento</span>}
              </div>
            </div>
          ))
        )}
      </section>
    </>
  )
}
