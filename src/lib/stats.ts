import type { Settings, Tx } from '../types'
import { COMMON } from './defaults'

export const total = (txs: Tx[], type: 'income' | 'expense') =>
  txs.reduce((s, t) => (t.type === type ? s + t.amount : s), 0)

export function byCategory(txs: Tx[], type: 'income' | 'expense'): Map<string, number> {
  const m = new Map<string, number>()
  for (const t of txs) if (t.type === type) m.set(t.categoryId, (m.get(t.categoryId) ?? 0) + t.amount)
  return m
}

export function byPerson(txs: Tx[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const t of txs) if (t.type === 'expense') m.set(t.paidBy, (m.get(t.paidBy) ?? 0) + t.amount)
  return m
}

export interface MonthPoint {
  income: number
  expense: number
}

export function monthly(txs: Tx[], year: number): MonthPoint[] {
  const out: MonthPoint[] = Array.from({ length: 12 }, () => ({ income: 0, expense: 0 }))
  for (const t of txs) {
    if (!t.date.startsWith(`${year}-`)) continue
    const mi = Number(t.date.slice(5, 7)) - 1
    if (t.type === 'income') out[mi].income += t.amount
    else out[mi].expense += t.amount
  }
  return out
}

/** variazione percentuale; null se il periodo di confronto è a zero */
export const delta = (now: number, before: number): number | null =>
  before === 0 ? null : ((now - before) / before) * 100

export function categoryName(s: Settings, id: string): string {
  return s.categories.find((c) => c.id === id)?.name ?? 'Senza categoria'
}

export function subName(s: Settings, catId: string, subId: string | null): string {
  if (!subId) return ''
  return s.categories.find((c) => c.id === catId)?.subs.find((x) => x.id === subId)?.name ?? ''
}

export function personName(s: Settings, id: string | null): string {
  if (!id || id === COMMON) return 'Comune'
  return s.members.find((m) => m.id === id)?.name ?? '—'
}

export function categoryIndex(s: Settings, id: string): number {
  const i = s.categories.findIndex((c) => c.id === id)
  return i < 0 ? s.categories.length : i
}
