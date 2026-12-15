import type { ReactNode } from 'react'
import { MONTHS } from '../lib/format'

export interface Slice {
  label: string
  value: number
  color: string
}

const R = 44
const C = 2 * Math.PI * R

/** Grafico a torta (ad anello). I valori sono importi in centesimi. */
export function Donut({ slices, center }: { slices: Slice[]; center?: ReactNode }) {
  const total = slices.reduce((s, x) => s + x.value, 0)
  let acc = 0
  return (
    <svg viewBox="0 0 120 120" className="donut" role="img" aria-label="Grafico a torta delle uscite per categoria">
      <circle cx="60" cy="60" r={R} fill="none" stroke="var(--track)" strokeWidth="18" />
      {total > 0 &&
        slices
          .filter((s) => s.value > 0)
          .map((s) => {
            const len = (s.value / total) * C
            const el = (
              <circle
                key={s.label}
                cx="60"
                cy="60"
                r={R}
                fill="none"
                stroke={s.color}
                strokeWidth="18"
                strokeDasharray={`${len} ${C - len}`}
                strokeDashoffset={-acc}
                transform="rotate(-90 60 60)"
              />
            )
            acc += len
            return el
          })}
      {center && (
        <text x="60" y="64" textAnchor="middle" className="donut-center">
          {center}
        </text>
      )}
    </svg>
  )
}

function niceMax(euro: number): number {
  if (euro <= 0) return 100
  const mag = Math.pow(10, Math.floor(Math.log10(euro)))
  for (const k of [1, 2, 2.5, 5, 10]) if (k * mag >= euro) return k * mag
  return 10 * mag
}

const short = (euro: number) => (euro >= 1000 ? `${(euro / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })}k` : String(Math.round(euro)))

export interface BarPoint {
  label: string
  a: number // entrate (centesimi)
  b: number // uscite (centesimi)
}

/** Istogramma doppio: entrate e uscite per mese. */
export function Bars({ data, aLabel = 'Entrate', bLabel = 'Uscite' }: { data: BarPoint[]; aLabel?: string; bLabel?: string }) {
  const W = 360
  const H = 190
  const left = 34
  const top = 10
  const bottom = 24
  const plotW = W - left - 4
  const plotH = H - top - bottom
  const max = niceMax(Math.max(...data.map((d) => Math.max(d.a, d.b))) / 100)
  const slot = plotW / data.length
  const bw = Math.min(14, slot * 0.34)
  const y = (euro: number) => top + plotH - (euro / max) * plotH
  const label = `Entrate e uscite per mese. ${data.map((d, i) => `${MONTHS[i] ?? d.label}: entrate ${Math.round(d.a / 100)}, uscite ${Math.round(d.b / 100)}`).join('; ')}`
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="bars" role="img" aria-label={label}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={left} x2={W - 4} y1={y(max * f)} y2={y(max * f)} stroke="var(--grid)" strokeWidth="1" />
            <text x={left - 5} y={y(max * f) + 3} textAnchor="end" className="axis">
              {short(max * f)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = left + slot * i + slot / 2
          return (
            <g key={i}>
              <rect x={cx - bw - 1} y={y(d.a / 100)} width={bw} height={Math.max(0, top + plotH - y(d.a / 100))} rx="2" fill="var(--inc)" />
              <rect x={cx + 1} y={y(d.b / 100)} width={bw} height={Math.max(0, top + plotH - y(d.b / 100))} rx="2" fill="var(--exp)" />
              <text x={cx} y={H - 8} textAnchor="middle" className="axis">
                {d.label}
              </text>
            </g>
          )
        })}
      </svg>
      <div className="legend-inline">
        <span>
          <i style={{ background: 'var(--inc)' }} /> {aLabel}
        </span>
        <span>
          <i style={{ background: 'var(--exp)' }} /> {bLabel}
        </span>
      </div>
    </div>
  )
}
