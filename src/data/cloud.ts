import type { SupabaseClient } from '@supabase/supabase-js'
import type { Repo, Settings, Tx } from '../types'

export interface AppConfig {
  supabaseUrl: string
  supabaseAnonKey: string
}

export async function loadConfig(): Promise<AppConfig> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}config.json`, { cache: 'no-store' })
    if (!res.ok) throw new Error('config')
    const j = (await res.json()) as Partial<AppConfig>
    return { supabaseUrl: j.supabaseUrl?.trim() ?? '', supabaseAnonKey: j.supabaseAnonKey?.trim() ?? '' }
  } catch {
    return { supabaseUrl: '', supabaseAnonKey: '' }
  }
}

export async function makeClient(cfg: AppConfig): Promise<SupabaseClient> {
  const { createClient } = await import('@supabase/supabase-js')
  return createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  })
}

export interface Membership {
  householdId: string
  memberKey: string
  inviteCode: string
}

const MEMBERSHIP_CACHE = 'cdf:membership'

export async function getMembership(client: SupabaseClient, userId: string): Promise<Membership | null> {
  try {
    const { data, error } = await client
      .from('household_members')
      .select('household_id, member_key, households(invite_code)')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) throw error
    if (!data) {
      localStorage.removeItem(MEMBERSHIP_CACHE)
      return null
    }
    const h = data.households as unknown as { invite_code: string } | { invite_code: string }[] | null
    const code = Array.isArray(h) ? h[0]?.invite_code : h?.invite_code
    const m: Membership = { householdId: data.household_id, memberKey: data.member_key, inviteCode: code ?? '' }
    localStorage.setItem(MEMBERSHIP_CACHE, JSON.stringify({ userId, m }))
    return m
  } catch (e) {
    // offline: usa l'ultima appartenenza nota
    try {
      const c = JSON.parse(localStorage.getItem(MEMBERSHIP_CACHE) ?? 'null') as { userId: string; m: Membership } | null
      if (c && c.userId === userId) return c.m
    } catch {
      /* ignora */
    }
    throw e
  }
}

export async function createHousehold(client: SupabaseClient, name: string, memberKey: string, settings: Settings) {
  const { data, error } = await client.rpc('create_household', { p_name: name, p_member_key: memberKey, p_settings: settings })
  if (error) throw error
  return data as string
}

export async function joinHousehold(client: SupabaseClient, code: string, memberKey: string) {
  const { data, error } = await client.rpc('join_household', { p_code: code.trim().toLowerCase(), p_member_key: memberKey })
  if (error) throw error
  return data as string
}

/** Chiavi già usate (m1/m2) in un nucleo, per proporre solo quella libera. */
export async function takenKeysForCode(client: SupabaseClient, code: string): Promise<string[]> {
  const { data, error } = await client.rpc('household_taken_keys', { p_code: code.trim().toLowerCase() })
  if (error) throw error
  return (data as string[]) ?? []
}

interface Row {
  id: string
  type: 'expense' | 'income'
  amount_cents: number
  description: string
  category_id: string
  sub_id: string | null
  date: string
  paid_by: string
  method: string
  tax: boolean
  tax_category: string | null
  tax_owner: string | null
  tax_status: Tx['taxStatus']
  receipt_path: string | null
  created_by: string
  created_at: string
  updated_at: string
}

const fromRow = (r: Row): Tx => ({
  id: r.id,
  type: r.type,
  amount: Number(r.amount_cents),
  description: r.description ?? '',
  categoryId: r.category_id,
  subId: r.sub_id,
  date: r.date,
  paidBy: r.paid_by,
  method: r.method ?? '',
  tax: r.tax,
  taxCategory: r.tax_category,
  taxOwner: r.tax_owner,
  taxStatus: r.tax_status,
  receipt: r.receipt_path,
  createdBy: r.created_by,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
})

const toRow = (t: Tx, householdId: string) => ({
  id: t.id,
  household_id: householdId,
  type: t.type,
  amount_cents: t.amount,
  description: t.description,
  category_id: t.categoryId,
  sub_id: t.subId,
  date: t.date,
  paid_by: t.paidBy,
  method: t.method,
  tax: t.tax,
  tax_category: t.taxCategory,
  tax_owner: t.taxOwner,
  tax_status: t.taxStatus,
  receipt_path: t.receipt,
  created_by: t.createdBy,
  created_at: t.createdAt,
  updated_at: t.updatedAt,
})

export function cloudRepo(client: SupabaseClient, householdId: string): Repo {
  return {
    mode: 'cloud',
    key: householdId,
    async load() {
      const h = await client.from('households').select('name, settings').eq('id', householdId).single()
      if (h.error) throw h.error
      const stored = (h.data.settings ?? {}) as Partial<Settings>
      const settings: Settings = {
        familyName: h.data.name,
        members: stored.members ?? [],
        categories: stored.categories ?? [],
      }
      const txs: Tx[] = []
      for (let from = 0; ; from += 1000) {
        const r = await client
          .from('transactions')
          .select('*')
          .eq('household_id', householdId)
          .order('date', { ascending: false })
          .range(from, from + 999)
        if (r.error) throw r.error
        txs.push(...(r.data as Row[]).map(fromRow))
        if (r.data.length < 1000) break
      }
      return { settings, txs }
    },
    async upsertTx(tx) {
      const { error } = await client.from('transactions').upsert(toRow(tx, householdId))
      if (error) throw error
    },
    async removeTx(id) {
      const { error } = await client.from('transactions').delete().eq('id', id).eq('household_id', householdId)
      if (error) throw error
    },
    async saveSettings(s) {
      const { error } = await client
        .from('households')
        .update({ name: s.familyName, settings: { members: s.members, categories: s.categories } })
        .eq('id', householdId)
      if (error) throw error
    },
    async putReceipt(blob, txId) {
      const path = `${householdId}/${txId}-${Date.now()}.jpg`
      const { error } = await client.storage.from('receipts').upload(path, blob, { contentType: 'image/jpeg' })
      if (error) throw error
      return path
    },
    async receiptUrl(ref) {
      const { data, error } = await client.storage.from('receipts').createSignedUrl(ref, 3600)
      return error ? null : data.signedUrl
    },
    subscribe(cb) {
      const ch = client
        .channel(`household-${householdId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions', filter: `household_id=eq.${householdId}` }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'households', filter: `id=eq.${householdId}` }, cb)
        .subscribe()
      return () => {
        void client.removeChannel(ch)
      }
    },
  }
}
