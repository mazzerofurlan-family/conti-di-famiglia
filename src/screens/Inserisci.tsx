import { useEffect, useRef, useState } from 'react'
import { useStore } from '../data/store'
import { ReceiptThumb } from '../components/ui'
import { IconCamera } from '../components/Icons'
import { COMMON, PAYMENT_METHODS, TAX_CATEGORIES, guessTaxCategory } from '../lib/defaults'
import { centsToInput, parseAmount, todayISO, uid } from '../lib/format'
import { compressImage } from '../lib/files'
import type { Tx, TxType } from '../types'

export default function Inserisci({ editing, onDone }: { editing: Tx | null; onDone: () => void }) {
  const { settings, me, saveTx, removeTx, notify } = useStore()
  const [type, setType] = useState<TxType>(editing?.type ?? 'expense')
  const [amount, setAmount] = useState(editing ? centsToInput(editing.amount) : '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const kindCats = settings.categories.filter((c) => c.kind === type)
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? '')
  const [subId, setSubId] = useState(editing?.subId ?? '')
  const [date, setDate] = useState(editing?.date ?? todayISO())
  const [paidBy, setPaidBy] = useState(editing?.paidBy ?? me)
  const [method, setMethod] = useState(editing?.method ?? PAYMENT_METHODS[0])
  const [tax, setTax] = useState(editing?.tax ?? false)
  const [taxCategory, setTaxCategory] = useState(editing?.taxCategory ?? '')
  const [taxOwner, setTaxOwner] = useState(editing?.taxOwner ?? '')
  const [taxStatus, setTaxStatus] = useState<NonNullable<Tx['taxStatus']>>(editing?.taxStatus ?? 'to_verify')
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [removeOldPhoto, setRemoveOldPhoto] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const amountRef = useRef<HTMLInputElement>(null)

  // categoria valida per il tipo scelto
  const cat = kindCats.find((c) => c.id === categoryId) ?? kindCats[0]
  useEffect(() => {
    if (cat && cat.id !== categoryId) {
      setCategoryId(cat.id)
      setSubId('')
    }
  }, [cat, categoryId])

  useEffect(() => {
    if (!editing) amountRef.current?.focus()
  }, [editing])

  useEffect(() => {
    if (!photo) return setPhotoUrl(null)
    const u = URL.createObjectURL(photo)
    setPhotoUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [photo])

  const onPhoto = async (f: File | undefined) => {
    if (!f) return
    try {
      setPhoto(await compressImage(f))
      setRemoveOldPhoto(false)
    } catch {
      setError('Non riesco a leggere questa foto.')
    }
  }

  const switchType = (t: TxType) => {
    setType(t)
    setCategoryId('')
    setSubId('')
    if (t === 'income') setTax(false)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cents = parseAmount(amount)
    if (cents === null || cents <= 0) return setError("Inserisci un importo maggiore di zero, ad esempio 12,50.")
    if (!cat) return setError('Aggiungi prima una categoria dalle impostazioni.')
    setError('')
    setBusy(true)
    const now = new Date().toISOString()
    const useTax = tax && type === 'expense'
    const sub = cat.subs.find((s) => s.id === subId)
    const tx: Tx = {
      id: editing?.id ?? uid(),
      type,
      amount: cents,
      description: description.trim() || sub?.name || cat.name,
      categoryId: cat.id,
      subId: sub ? sub.id : null,
      date,
      paidBy,
      method,
      tax: useTax,
      taxCategory: useTax ? taxCategory || guessTaxCategory(cat.id) : null,
      taxOwner: useTax ? taxOwner || (paidBy === COMMON ? me : paidBy) : null,
      taxStatus: useTax ? taxStatus : null,
      receipt: removeOldPhoto ? null : (editing?.receipt ?? null),
      createdBy: editing?.createdBy ?? me,
      createdAt: editing?.createdAt ?? now,
      updatedAt: now,
    }
    await saveTx(tx, photo)
    notify(editing ? 'Movimento aggiornato' : 'Movimento salvato')
    setBusy(false)
    onDone()
  }

  const del = async () => {
    if (!editing) return
    if (!window.confirm('Eliminare questo movimento? L\'operazione non si può annullare.')) return
    await removeTx(editing.id)
    notify('Movimento eliminato')
    onDone()
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <h2 className="page-title">{editing ? 'Modifica movimento' : 'Nuovo movimento'}</h2>

      <div className="seg big" role="tablist" aria-label="Tipo di movimento">
        <button type="button" role="tab" aria-selected={type === 'expense'} className={type === 'expense' ? 'on out' : ''} onClick={() => switchType('expense')}>
          Uscita
        </button>
        <button type="button" role="tab" aria-selected={type === 'income'} className={type === 'income' ? 'on in' : ''} onClick={() => switchType('income')}>
          Entrata
        </button>
      </div>

      <label className="field amount">
        <span>Importo</span>
        <div className="amount-box">
          <b>€</b>
          <input ref={amountRef} inputMode="decimal" autoComplete="off" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
      </label>

      <label className="field">
        <span>Descrizione</span>
        <input placeholder="Es. Spesa supermercato" value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>

      <div className="row two">
        <label className="field">
          <span>Categoria</span>
          <select value={cat?.id ?? ''} onChange={(e) => { setCategoryId(e.target.value); setSubId('') }}>
            {kindCats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Sottocategoria</span>
          <select value={subId} onChange={(e) => setSubId(e.target.value)}>
            <option value="">—</option>
            {cat?.subs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="row two">
        <label className="field">
          <span>Data</span>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
        <label className="field">
          <span>{type === 'income' ? 'Ricevuto da' : 'Pagato da'}</span>
          <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {settings.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
            <option value={COMMON}>Spesa comune</option>
          </select>
        </label>
      </div>

      <label className="field">
        <span>Metodo di pagamento</span>
        <select value={method} onChange={(e) => setMethod(e.target.value)}>
          {PAYMENT_METHODS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>

      {type === 'expense' && (
        <div className="card inset">
          <label className="check">
            <input type="checkbox" checked={tax} onChange={(e) => setTax(e.target.checked)} />
            <span>
              <strong>Spesa da considerare per il 730</strong>
              <small className="muted">Attiva questa opzione per conservare la documentazione fiscale.</small>
            </span>
          </label>
          {tax && (
            <div className="row two">
              <label className="field">
                <span>Categoria fiscale</span>
                <select value={taxCategory || guessTaxCategory(cat?.id ?? '')} onChange={(e) => setTaxCategory(e.target.value)}>
                  {TAX_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Intestatario</span>
                <select value={taxOwner || (paidBy === COMMON ? me : paidBy)} onChange={(e) => setTaxOwner(e.target.value)}>
                  {settings.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field span2">
                <span>Stato</span>
                <select value={taxStatus} onChange={(e) => setTaxStatus(e.target.value as NonNullable<Tx['taxStatus']>)}>
                  <option value="to_verify">Da verificare</option>
                  <option value="verified">Verificata</option>
                  <option value="unusable">Non utilizzabile</option>
                </select>
              </label>
            </div>
          )}
        </div>
      )}

      <div className="field">
        <span>Scontrino o ricevuta</span>
        <div className="photo-row">
          {photoUrl ? (
            <img className="thumb" src={photoUrl} alt="Anteprima scontrino" />
          ) : editing?.receipt && !removeOldPhoto ? (
            <ReceiptThumb refId={editing.receipt} />
          ) : null}
          <label className="btn ghost">
            <IconCamera /> Scatta foto
            <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => void onPhoto(e.target.files?.[0])} />
          </label>
          <label className="btn ghost">
            Dalla galleria
            <input type="file" accept="image/*" hidden onChange={(e) => void onPhoto(e.target.files?.[0])} />
          </label>
          {(photo || (editing?.receipt && !removeOldPhoto)) && (
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setPhoto(null)
                setRemoveOldPhoto(true)
              }}
            >
              Rimuovi
            </button>
          )}
        </div>
        <small className="muted">La foto viene conservata insieme al movimento. La lettura automatica dei dati dello scontrino arriverà in una versione successiva.</small>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <button className="btn primary block" disabled={busy}>
        {busy ? 'Salvataggio…' : 'SALVA MOVIMENTO'}
      </button>
      <button type="button" className="btn ghost block" onClick={onDone}>
        Annulla
      </button>
      {editing && (
        <button type="button" className="btn danger block" onClick={() => void del()}>
          Elimina movimento
        </button>
      )}
    </form>
  )
}
