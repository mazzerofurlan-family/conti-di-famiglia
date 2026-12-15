import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { defaultSettings } from '../lib/defaults'
import { createHousehold, joinHousehold, takenKeysForCode } from '../data/cloud'
import type { Settings } from '../types'

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="onboard">
      <div className="logo" aria-hidden>
        €
      </div>
      <h1>Conti di Famiglia</h1>
      <p className="muted center">{title}</p>
      {children}
    </div>
  )
}

function Names({ a, b, me, setA, setB, setMe }: { a: string; b: string; me: string; setA: (v: string) => void; setB: (v: string) => void; setMe: (v: string) => void }) {
  return (
    <>
      <div className="row two">
        <label className="field">
          <span>Prima persona</span>
          <input value={a} onChange={(e) => setA(e.target.value)} />
        </label>
        <label className="field">
          <span>Seconda persona</span>
          <input value={b} onChange={(e) => setB(e.target.value)} />
        </label>
      </div>
      <label className="field">
        <span>Chi sta usando questo telefono?</span>
        <select value={me} onChange={(e) => setMe(e.target.value)}>
          <option value="m1">{a || 'Prima persona'}</option>
          <option value="m2">{b || 'Seconda persona'}</option>
        </select>
      </label>
      <p className="muted small">I nomi si potranno cambiare in seguito dalle impostazioni.</p>
    </>
  )
}

export function LocalSetup({ onDone }: { onDone: (s: Settings, me: string) => void }) {
  const [a, setA] = useState('Giacomo')
  const [b, setB] = useState('Alessia')
  const [me, setMe] = useState('m1')
  return (
    <Shell title="Benvenuti! Iniziamo scegliendo i nomi.">
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          onDone(defaultSettings(a.trim() || 'Persona 1', b.trim() || 'Persona 2'), me)
        }}
      >
        <Names a={a} b={b} me={me} setA={setA} setB={setB} setMe={setMe} />
        <button className="btn primary block">Inizia</button>
      </form>
    </Shell>
  )
}

const authError = (m: string) => {
  if (/invalid login/i.test(m)) return 'Email o password non corretti.'
  if (/already registered/i.test(m)) return 'Esiste già un account con questa email: usa "Accedi".'
  if (/password should be/i.test(m)) return 'La password deve avere almeno 6 caratteri.'
  if (/email not confirmed/i.test(m)) return "Devi prima confermare l'email: controlla la posta."
  if (/failed to fetch|network/i.test(m)) return 'Nessuna connessione a internet.'
  return m
}

export function AuthScreen({ client }: { client: SupabaseClient }) {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    setMsg('')
    try {
      if (mode === 'in') {
        const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
      } else {
        const { data, error } = await client.auth.signUp({ email: email.trim(), password })
        if (error) throw error
        if (!data.session) setMsg("Account creato. Apri l'email di conferma che ti abbiamo inviato, poi torna qui e accedi.")
      }
    } catch (x) {
      setErr(authError((x as Error).message))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell title={mode === 'in' ? 'Accedi al tuo account personale.' : 'Crea il tuo account personale.'}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>Email</span>
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {err && (
          <p className="error" role="alert">
            {err}
          </p>
        )}
        {msg && <p className="ok">{msg}</p>}
        <button className="btn primary block" disabled={busy}>
          {busy ? 'Un momento…' : mode === 'in' ? 'Accedi' : 'Crea account'}
        </button>
        <button type="button" className="btn ghost block" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
          {mode === 'in' ? 'Non hai un account? Registrati' : 'Hai già un account? Accedi'}
        </button>
      </form>
    </Shell>
  )
}

export function HouseholdSetup({ client, onDone, onSignOut }: { client: SupabaseClient; onDone: () => void; onSignOut: () => void }) {
  const [mode, setMode] = useState<'create' | 'join'>('create')
  const [a, setA] = useState('Giacomo')
  const [b, setB] = useState('Alessia')
  const [me, setMe] = useState('m1')
  const [code, setCode] = useState('')
  const [taken, setTaken] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      const s = defaultSettings(a.trim() || 'Persona 1', b.trim() || 'Persona 2')
      await createHousehold(client, s.familyName, me, s)
      onDone()
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const check = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      const t = await takenKeysForCode(client, code)
      setTaken(t)
      setMe(t.includes('m1') ? 'm2' : 'm1')
    } catch (x) {
      setErr((x as Error).message || 'Codice non valido')
    } finally {
      setBusy(false)
    }
  }

  const join = async () => {
    setBusy(true)
    setErr('')
    try {
      await joinHousehold(client, code, me)
      onDone()
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell title="Ora colleghiamo il vostro nucleo familiare.">
      <div className="seg">
        <button className={mode === 'create' ? 'on' : ''} onClick={() => setMode('create')}>
          Crea nuovo
        </button>
        <button className={mode === 'join' ? 'on' : ''} onClick={() => setMode('join')}>
          Ho un codice
        </button>
      </div>
      {mode === 'create' ? (
        <form className="form" onSubmit={create}>
          <p className="small">Lo fa una persona sola. Poi condividerà un codice con l'altra, che lo inserirà dopo aver creato il suo account.</p>
          <Names a={a} b={b} me={me} setA={setA} setB={setB} setMe={setMe} />
          {err && <p className="error">{err}</p>}
          <button className="btn primary block" disabled={busy}>
            {busy ? 'Un momento…' : 'Crea il nucleo familiare'}
          </button>
        </form>
      ) : taken === null ? (
        <form className="form" onSubmit={check}>
          <label className="field">
            <span>Codice di invito</span>
            <input value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="none" autoComplete="off" required />
          </label>
          {err && <p className="error">{err}</p>}
          <button className="btn primary block" disabled={busy}>
            {busy ? 'Verifico…' : 'Continua'}
          </button>
        </form>
      ) : (
        <div className="form">
          <label className="field">
            <span>Chi sei?</span>
            <select value={me} onChange={(e) => setMe(e.target.value)}>
              {['m1', 'm2'].map((k) => (
                <option key={k} value={k} disabled={taken.includes(k)}>
                  {k === 'm1' ? 'Prima persona' : 'Seconda persona'}
                  {taken.includes(k) ? ' (già collegata)' : ''}
                </option>
              ))}
            </select>
          </label>
          {err && <p className="error">{err}</p>}
          <button className="btn primary block" disabled={busy || taken.includes(me)} onClick={() => void join()}>
            {busy ? 'Un momento…' : 'Unisciti al nucleo familiare'}
          </button>
        </div>
      )}
      <button className="btn ghost block" onClick={onSignOut}>
        Esci
      </button>
    </Shell>
  )
}
