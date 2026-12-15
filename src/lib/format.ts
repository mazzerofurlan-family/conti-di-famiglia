const num = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' })

/** 123456 -> "€ 1.234,56" (come nelle bozze dell'interfaccia) */
export const money = (cents: number) => `${cents < 0 ? '−' : ''}€ ${num.format(Math.abs(cents) / 100)}`

/** "12,50" o "12.5" -> 1250 (centesimi). Restituisce null se non valido. */
export function parseAmount(input: string): number | null {
  const s = input.trim().replace(/\s/g, '').replace('€', '')
  if (!s) return null
  let n = s
  if (n.includes(',')) n = n.replace(/\./g, '').replace(',', '.')
  const v = Number(n)
  if (!Number.isFinite(v) || v < 0) return null
  return Math.round(v * 100)
}

export const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')

const pad = (n: number) => String(n).padStart(2, '0')

export function todayISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

export function relDate(iso: string): string {
  const today = todayISO()
  if (iso === today) return 'Oggi'
  const t = new Date()
  t.setDate(t.getDate() - 1)
  const yest = `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`
  if (iso === yest) return 'Ieri'
  return fmtDate(iso)
}

export const MONTHS = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
]

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
      })

export const pct = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v))}%`
