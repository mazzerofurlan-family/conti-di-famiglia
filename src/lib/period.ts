import { MONTHS, fmtDate } from './format'

export type PeriodMode = 'month' | 'semester' | 'year' | 'custom'

export interface Period {
  mode: PeriodMode
  anchor: string // una data (AAAA-MM-GG) interna al periodo
  from: string // usati solo per 'custom'
  to: string
}

export interface Range {
  from: string
  to: string
}

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()

function parts(s: string) {
  const [y, m, d] = s.split('-').map(Number)
  return { y, m, d }
}

function addDays(s: string, n: number): string {
  const { y, m, d } = parts(s)
  const dt = new Date(Date.UTC(y, m - 1, d + n))
  return iso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate())
}

function addMonths(s: string, n: number): string {
  const { y, m, d } = parts(s)
  const t = y * 12 + (m - 1) + n
  const ny = Math.floor(t / 12)
  const nm = (t % 12) + 1
  return iso(ny, nm, Math.min(d, lastDay(ny, nm)))
}

function daysBetween(a: string, b: string): number {
  const pa = parts(a)
  const pb = parts(b)
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86400000)
}

export function newPeriod(today: string): Period {
  return { mode: 'month', anchor: today, from: today, to: today }
}

export function range(p: Period): Range {
  const { y, m } = parts(p.anchor)
  switch (p.mode) {
    case 'month':
      return { from: iso(y, m, 1), to: iso(y, m, lastDay(y, m)) }
    case 'semester':
      return m <= 6 ? { from: iso(y, 1, 1), to: iso(y, 6, 30) } : { from: iso(y, 7, 1), to: iso(y, 12, 31) }
    case 'year':
      return { from: iso(y, 1, 1), to: iso(y, 12, 31) }
    default:
      return p.from <= p.to ? { from: p.from, to: p.to } : { from: p.to, to: p.from }
  }
}

export function label(p: Period): string {
  const { y, m } = parts(p.anchor)
  switch (p.mode) {
    case 'month':
      return `${MONTHS[m - 1]} ${y}`
    case 'semester':
      return `${m <= 6 ? '1°' : '2°'} semestre ${y}`
    case 'year':
      return String(y)
    default: {
      const r = range(p)
      return `${fmtDate(r.from)} – ${fmtDate(r.to)}`
    }
  }
}

export function shift(p: Period, dir: 1 | -1): Period {
  switch (p.mode) {
    case 'month':
      return { ...p, anchor: addMonths(p.anchor, dir) }
    case 'semester':
      return { ...p, anchor: addMonths(p.anchor, 6 * dir) }
    case 'year':
      return { ...p, anchor: addMonths(p.anchor, 12 * dir) }
    default: {
      const r = range(p)
      const len = daysBetween(r.from, r.to) + 1
      const from = addDays(r.from, len * dir)
      const to = addDays(r.to, len * dir)
      return { ...p, from, to, anchor: from }
    }
  }
}

/** Intervallo immediatamente precedente, per i confronti. */
export function previousRange(p: Period): Range {
  if (p.mode === 'custom') {
    const r = range(p)
    const len = daysBetween(r.from, r.to) + 1
    return { from: addDays(r.from, -len), to: addDays(r.from, -1) }
  }
  return range(shift(p, -1))
}

export function previousLabel(p: Period): string {
  if (p.mode === 'custom') return 'periodo precedente'
  return label(shift(p, -1))
}

export const inRange = (date: string, r: Range) => date >= r.from && date <= r.to
