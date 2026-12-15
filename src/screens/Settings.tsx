import { useState } from 'react'
import { useStore } from '../data/store'
import { IconLeft } from '../components/Icons'
import { download, txToCsv } from '../lib/files'
import { makeCategory } from '../lib/defaults'
import type { Category, Snapshot, TxType } from '../types'

export default function Settings({ onClose }: { onClose: () => void }) {
  const { mode, settings, txs, me, setMe, saveSettings, replaceAll, notify, inviteCode, signOut, pending, online } = useStore()
  const [family, setFamily] = useState(settings.familyName)
  const [names, setNames] = useState(settings.members.map((m) => m.name))

  const saveNames = async () => {
    const clean = names.map((n, i) => n.trim() || settings.members[i].name)
    await saveSettings({ ...settings, familyName: family.trim() || 'Conti di Famiglia', members: settings.members.map((m, i) => ({ ...m, name: clean[i] })) })
    notify('Nomi aggiornati')
  }

  const backup = () => {
    const snap: Snapshot = { settings, txs }
    download(`conti-di-famiglia-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(snap), 'application/json')
  }

  const restore = async (f: File | undefined) => {
    if (!f) return
    try {
      const snap = JSON.parse(await f.text()) as Snapshot
      if (!snap?.settings?.categories || !Array.isArray(snap.txs)) throw new Error('formato')
      if (!window.confirm(`Importare ${snap.txs.length} movimenti? Quelli con lo stesso identificativo saranno sovrascritti e le categorie sostituite.`)) return
      await replaceAll(snap)
      notify('Backup importato')
    } catch {
      notify('File di backup non valido')
    }
  }

  return (
    <div className="screen-overlay">
      <header className="topbar">
        <button className="icon-btn" onClick={onClose} aria-label="Indietro">
          <IconLeft />
        </button>
        <h1>Impostazioni</h1>
        <span />
      </header>
      <main className="content">
        <section className="card">
          <h2>Nucleo familiare</h2>
          <label className="field">
            <span>Nome dell'app</span>
            <input value={family} onChange={(e) => setFamily(e.target.value)} />
          </label>
          <div className="row two">
            {settings.members.map((m, i) => (
              <label className="field" key={m.id}>
                <span>Persona {i + 1}</span>
                <input value={names[i] ?? ''} onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))} />
              </label>
            ))}
          </div>
          <button className="btn" onClick={() => void saveNames()}>
            Salva nomi
          </button>
          <p className="muted small">I nomi si possono cambiare in qualsiasi momento: i movimenti già inseriti seguono la persona, non il nome.</p>
        </section>

        <section className="card">
          <h2>Sincronizzazione</h2>
          {mode === 'cloud' ? (
            <>
              <p>
                Siete collegati al nucleo familiare condiviso. {online ? 'Connessione attiva.' : 'Siete offline: i dati si sincronizzeranno al ritorno della rete.'}
                {pending > 0 && ` ${pending} modifiche in attesa di invio.`}
              </p>
              {inviteCode && (
                <>
                  <span className="muted small">Codice per invitare l'altra persona</span>
                  <div className="code">{inviteCode}</div>
                  <button
                    className="btn ghost"
                    onClick={() => {
                      void navigator.clipboard?.writeText(inviteCode)
                      notify('Codice copiato')
                    }}
                  >
                    Copia il codice
                  </button>
                </>
              )}
              <p className="muted small">Stai usando l'app come {settings.members.find((m) => m.id === me)?.name}.</p>
            </>
          ) : (
            <>
              <p>
                <b>Modalità solo dispositivo.</b> I movimenti restano in questo telefono e non sono condivisi. Per sincronizzarli con l'altra persona va collegato il servizio Supabase: segui la guida nel file README del progetto.
              </p>
              <label className="field">
                <span>Chi sta usando questo telefono?</span>
                <select value={me} onChange={(e) => setMe(e.target.value)}>
                  {settings.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </section>

        <CategoryEditor />

        <section className="card">
          <h2>Dati</h2>
          <div className="row two">
            <button className="btn" onClick={() => download(`movimenti-${new Date().getFullYear()}.csv`, txToCsv(txs, settings), 'text/csv;charset=utf-8')}>
              Esporta tutto (Excel)
            </button>
            <button className="btn" onClick={backup}>
              Backup completo
            </button>
          </div>
          <label className="btn ghost block">
            Importa un backup
            <input type="file" accept="application/json,.json" hidden onChange={(e) => void restore(e.target.files?.[0])} />
          </label>
          {mode === 'local' && <p className="muted small">In modalità solo dispositivo il backup è l'unica copia di sicurezza: scaricalo ogni tanto. Le foto degli scontrini non sono incluse.</p>}
        </section>

        <section className="card">
          <h2>Installa l'app</h2>
          <p className="small">
            <b>iPhone:</b> apri il sito in Safari, tocca Condividi e poi "Aggiungi alla schermata Home".
            <br />
            <b>Android:</b> apri il sito in Chrome, tocca il menu ⋮ e poi "Installa app" o "Aggiungi a schermata Home".
          </p>
        </section>

        {signOut && (
          <button className="btn danger block" onClick={signOut}>
            Esci dall'account
          </button>
        )}
        <p className="muted small center">Conti di Famiglia · versione 0.1</p>
      </main>
    </div>
  )
}

function uniqueId(base: string, taken: Set<string>) {
  let id = base
  let n = 2
  while (taken.has(id)) id = `${base}-${n++}`
  return id
}

function CategoryEditor() {
  const { settings, txs, saveSettings, notify } = useStore()
  const [open, setOpen] = useState<string | null>(null)
  const [newCat, setNewCat] = useState('')
  const [newKind, setNewKind] = useState<TxType>('expense')
  const [newSub, setNewSub] = useState('')

  const save = (categories: Category[]) => saveSettings({ ...settings, categories })
  const patch = (id: string, fn: (c: Category) => Category) => save(settings.categories.map((c) => (c.id === id ? fn(c) : c)))

  const addCat = () => {
    const name = newCat.trim()
    if (!name) return
    const c = makeCategory(name, newKind, [])
    c.id = uniqueId(c.id, new Set(settings.categories.map((x) => x.id)))
    void save([...settings.categories, c])
    setNewCat('')
    setOpen(c.id)
  }

  const delCat = (c: Category) => {
    if (txs.some((t) => t.categoryId === c.id)) return notify('Ci sono movimenti in questa categoria: rinominala invece di eliminarla.')
    if (window.confirm(`Eliminare la categoria "${c.name}"?`)) void save(settings.categories.filter((x) => x.id !== c.id))
  }

  const addSub = (c: Category) => {
    const name = newSub.trim()
    if (!name) return
    const id = uniqueId(`${c.id}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, new Set(c.subs.map((s) => s.id)))
    void patch(c.id, (x) => ({ ...x, subs: [...x.subs, { id, name }] }))
    setNewSub('')
  }

  return (
    <section className="card">
      <h2>Categorie e sottocategorie</h2>
      <p className="muted small">Tocca una categoria per rinominarla o modificarne le sottocategorie. Le modifiche sono condivise con l'altra persona.</p>
      {(['expense', 'income'] as const).map((kind) => (
        <div key={kind}>
          <h3 className="day">{kind === 'expense' ? 'Uscite' : 'Entrate'}</h3>
          {settings.categories
            .filter((c) => c.kind === kind)
            .map((c) => (
              <div className="cat" key={c.id}>
                <button className="cat-head" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
                  <strong>{c.name}</strong>
                  <small className="muted">{c.subs.length} sottocategorie</small>
                </button>
                {open === c.id && (
                  <div className="cat-body">
                    <label className="field">
                      <span>Nome categoria</span>
                      <input defaultValue={c.name} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== c.name && void patch(c.id, (x) => ({ ...x, name: e.target.value.trim() }))} />
                    </label>
                    {c.subs.map((s) => (
                      <div className="sub" key={s.id}>
                        <input
                          aria-label={`Sottocategoria ${s.name}`}
                          defaultValue={s.name}
                          onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== s.name && void patch(c.id, (x) => ({ ...x, subs: x.subs.map((y) => (y.id === s.id ? { ...y, name: e.target.value.trim() } : y)) }))}
                        />
                        <button
                          className="btn ghost small-btn"
                          onClick={() => {
                            if (txs.some((t) => t.subId === s.id)) return notify('Ci sono movimenti con questa sottocategoria: rinominala invece di eliminarla.')
                            void patch(c.id, (x) => ({ ...x, subs: x.subs.filter((y) => y.id !== s.id) }))
                          }}
                        >
                          Elimina
                        </button>
                      </div>
                    ))}
                    <div className="sub">
                      <input placeholder="Nuova sottocategoria" value={newSub} onChange={(e) => setNewSub(e.target.value)} />
                      <button className="btn small-btn" onClick={() => addSub(c)}>
                        Aggiungi
                      </button>
                    </div>
                    <button className="btn danger" onClick={() => delCat(c)}>
                      Elimina categoria
                    </button>
                  </div>
                )}
              </div>
            ))}
        </div>
      ))}
      <h3 className="day">Nuova categoria</h3>
      <div className="sub">
        <input placeholder="Nome categoria" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
        <select value={newKind} onChange={(e) => setNewKind(e.target.value as TxType)} aria-label="Tipo">
          <option value="expense">Uscita</option>
          <option value="income">Entrata</option>
        </select>
        <button className="btn small-btn" onClick={addCat}>
          Aggiungi
        </button>
      </div>
    </section>
  )
}
