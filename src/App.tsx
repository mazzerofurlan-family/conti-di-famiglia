import { useCallback, useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { StoreProvider, useStore } from './data/store'
import { cloudRepo, getMembership, loadConfig, makeClient, type Membership } from './data/cloud'
import { getLocalMe, initLocal, localRepo, readLocal } from './data/localRepo'
import type { Repo, Tx } from './types'
import { AuthScreen, HouseholdSetup, LocalSetup } from './screens/Onboarding'
import Home from './screens/Home'
import Movimenti from './screens/Movimenti'
import Inserisci from './screens/Inserisci'
import Analisi from './screens/Analisi'
import Fiscale from './screens/Fiscale'
import Settings from './screens/Settings'
import { IconChart, IconDoc, IconGear, IconHome, IconList, IconPlus } from './components/Icons'

type Boot =
  | { phase: 'loading' }
  | { phase: 'error'; msg: string }
  | { phase: 'local-setup' }
  | { phase: 'auth'; client: SupabaseClient }
  | { phase: 'household'; client: SupabaseClient }
  | { phase: 'ready'; repo: Repo; me: string; invite: string; client?: SupabaseClient }

export default function App() {
  const [boot, setBoot] = useState<Boot>({ phase: 'loading' })
  const [client, setClient] = useState<SupabaseClient | null>(null)

  const resolveCloud = useCallback(async (c: SupabaseClient) => {
    try {
      const { data } = await c.auth.getSession()
      const user = data.session?.user
      if (!user) return setBoot({ phase: 'auth', client: c })
      const m: Membership | null = await getMembership(c, user.id)
      if (!m) return setBoot({ phase: 'household', client: c })
      setBoot({ phase: 'ready', repo: cloudRepo(c, m.householdId), me: m.memberKey, invite: m.inviteCode, client: c })
    } catch (e) {
      setBoot({ phase: 'error', msg: (e as Error).message || 'Impossibile contattare il servizio.' })
    }
  }, [])

  const start = useCallback(async () => {
    setBoot({ phase: 'loading' })
    const cfg = await loadConfig()
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) {
      const snap = readLocal()
      if (!snap) return setBoot({ phase: 'local-setup' })
      const me = getLocalMe() ?? snap.settings.members[0]?.id ?? 'm1'
      return setBoot({ phase: 'ready', repo: localRepo(), me, invite: '' })
    }
    const c = await makeClient(cfg)
    setClient(c)
    await resolveCloud(c)
  }, [resolveCloud])

  useEffect(() => {
    void start()
  }, [start])

  // reagisce a login / logout
  useEffect(() => {
    if (!client) return
    const { data } = client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') void resolveCloud(client)
    })
    return () => data.subscription.unsubscribe()
  }, [client, resolveCloud])

  const signOut = useCallback(async () => {
    if (!client) return
    localStorage.removeItem('cdf:membership')
    await client.auth.signOut()
  }, [client])

  const repo = boot.phase === 'ready' ? boot.repo : null
  const ready = useMemo(() => (boot.phase === 'ready' ? boot : null), [boot])

  switch (boot.phase) {
    case 'loading':
      return (
        <div className="splash">
          <p className="muted">Caricamento…</p>
        </div>
      )
    case 'error':
      return (
        <div className="splash">
          <p>Non riesco a collegarmi al servizio.</p>
          <p className="muted small">{boot.msg}</p>
          <button className="btn" onClick={() => void start()}>
            Riprova
          </button>
        </div>
      )
    case 'local-setup':
      return (
        <LocalSetup
          onDone={(s, me) => {
            initLocal(s, me)
            setBoot({ phase: 'ready', repo: localRepo(), me, invite: '' })
          }}
        />
      )
    case 'auth':
      return <AuthScreen client={boot.client} />
    case 'household':
      return <HouseholdSetup client={boot.client} onDone={() => void resolveCloud(boot.client)} onSignOut={() => void signOut()} />
    case 'ready':
      return (
        <StoreProvider key={repo!.key} repo={repo!} initialMe={ready!.me} inviteCode={ready!.invite} onSignOut={ready!.client ? () => void signOut() : undefined}>
          <Main />
        </StoreProvider>
      )
  }
}

type Tab = 'home' | 'movimenti' | 'inserisci' | 'analisi' | 'fiscale'

const TITLES: Record<Tab, string> = {
  home: 'Riepilogo',
  movimenti: 'Movimenti',
  inserisci: 'Inserisci',
  analisi: 'Analisi',
  fiscale: '730',
}

function Main() {
  const { settings, toast, online, pending, mode } = useStore()
  const [tab, setTab] = useState<Tab>('home')
  const [back, setBack] = useState<Tab>('home')
  const [editing, setEditing] = useState<Tx | null>(null)
  const [showSettings, setShowSettings] = useState(false)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab, showSettings])

  const go = (t: Tab) => {
    setEditing(null)
    setTab(t)
  }
  const edit = (t: Tx) => {
    setBack(tab === 'inserisci' ? 'home' : tab)
    setEditing(t)
    setTab('inserisci')
  }
  const add = () => {
    setBack(tab === 'inserisci' ? 'home' : tab)
    setEditing(null)
    setTab('inserisci')
  }
  const done = () => {
    setEditing(null)
    setTab(back)
  }

  const items: { id: Tab; name: string; icon: React.ReactNode }[] = [
    { id: 'home', name: 'Home', icon: <IconHome /> },
    { id: 'movimenti', name: 'Movimenti', icon: <IconList /> },
    { id: 'inserisci', name: 'Inserisci', icon: <IconPlus /> },
    { id: 'analisi', name: 'Analisi', icon: <IconChart /> },
    { id: 'fiscale', name: '730', icon: <IconDoc /> },
  ]

  if (showSettings) return <Settings onClose={() => setShowSettings(false)} />

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>{settings.familyName}</h1>
          <span className="muted small">{TITLES[tab]}</span>
        </div>
        <div className="top-right">
          {mode === 'cloud' && (!online || pending > 0) && <span className="pill warn">{!online ? 'Offline' : `${pending} da inviare`}</span>}
          {mode === 'local' && <span className="pill">Solo questo telefono</span>}
          <button className="icon-btn" onClick={() => setShowSettings(true)} aria-label="Impostazioni">
            <IconGear />
          </button>
        </div>
      </header>
      <main className="content">
        {tab === 'home' && <Home onEdit={edit} onAdd={add} />}
        {tab === 'movimenti' && <Movimenti onEdit={edit} />}
        {tab === 'inserisci' && <Inserisci key={editing?.id ?? 'new'} editing={editing} onDone={done} />}
        {tab === 'analisi' && <Analisi />}
        {tab === 'fiscale' && <Fiscale onEdit={edit} />}
      </main>
      <nav className="bottom" aria-label="Navigazione principale">
        {items.map((i) => (
          <button key={i.id} className={`${tab === i.id ? 'on' : ''} ${i.id === 'inserisci' ? 'center' : ''}`} aria-current={tab === i.id ? 'page' : undefined} onClick={() => (i.id === 'inserisci' ? add() : go(i.id))}>
            <span className="ico">{i.icon}</span>
            <span>{i.name}</span>
          </button>
        ))}
      </nav>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
