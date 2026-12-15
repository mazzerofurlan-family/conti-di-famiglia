import type { Settings, Tx } from '../types'
import { categoryName, personName, subName } from './stats'
import { fmtDate } from './format'

export function download(filename: string, content: BlobPart, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

const cell = (v: string | number) => {
  const s = String(v)
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const num = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')

const STATUS: Record<string, string> = { to_verify: 'Da verificare', verified: 'Verificata', unusable: 'Non utilizzabile' }

/** CSV con separatore ';' e BOM: si apre correttamente in Excel italiano. */
export function txToCsv(txs: Tx[], s: Settings, withTax = false): string {
  const head = ['Data', 'Tipo', 'Importo', 'Descrizione', 'Categoria', 'Sottocategoria', 'Pagato da', 'Metodo']
  if (withTax) head.push('Categoria fiscale', 'Intestatario', 'Stato', 'Documento')
  else head.push('Per 730')
  const rows = [...txs]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => {
      const r: (string | number)[] = [
        fmtDate(t.date),
        t.type === 'income' ? 'Entrata' : 'Uscita',
        num(t.amount),
        t.description,
        categoryName(s, t.categoryId),
        subName(s, t.categoryId, t.subId),
        personName(s, t.paidBy),
        t.method,
      ]
      if (withTax) r.push(t.taxCategory ?? '', personName(s, t.taxOwner), t.taxStatus ? STATUS[t.taxStatus] : '', t.receipt ? 'Sì' : 'No')
      else r.push(t.tax ? 'Sì' : '')
      return r.map(cell).join(';')
    })
  return '﻿' + [head.join(';'), ...rows].join('\r\n')
}

/** Ridimensiona e comprime una foto prima di salvarla. */
export async function compressImage(file: File, maxSide = 1400, quality = 0.72): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('Immagine non leggibile'))
      i.src = url
    })
    const k = Math.min(1, maxSide / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * k)
    canvas.height = Math.round(img.height * k)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Compressione fallita'))), 'image/jpeg', quality),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}
