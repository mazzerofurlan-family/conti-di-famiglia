import type { Category, Settings, TxType } from '../types'

export const COMMON = 'common'
export const PAYMENT_METHODS = ['Carta', 'Contanti', 'Bonifico', 'Altro']
export const TAX_CATEGORIES = [
  'Spese sanitarie',
  'Mutuo e oneri collegati',
  'Assicurazioni',
  'Istruzione',
  'Altre spese agevolabili',
]
export const CHART_COLORS = [
  '#0f766e',
  '#2563eb',
  '#d97706',
  '#9333ea',
  '#e11d48',
  '#0891b2',
  '#65a30d',
  '#db2777',
  '#64748b',
  '#ca8a04',
  '#4f46e5',
  '#059669',
]

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export function makeCategory(name: string, kind: TxType, subs: string[]): Category {
  const id = slug(name) || 'cat'
  return { id, name, kind, subs: subs.map((s) => ({ id: `${id}-${slug(s)}`, name: s })) }
}

export function defaultSettings(nameA: string, nameB: string): Settings {
  return {
    familyName: 'Conti di Famiglia',
    members: [
      { id: 'm1', name: nameA },
      { id: 'm2', name: nameB },
    ],
    categories: [
      makeCategory('Entrate', 'income', [`Stipendio ${nameA}`, `Stipendio ${nameB}`, 'Rimborsi', 'Altre entrate']),
      makeCategory('Auto', 'expense', ['Assicurazione', 'Bollo', 'Carburante', 'Riparazioni', 'Manutenzione']),
      makeCategory('Casa', 'expense', ['Mutuo', 'Assicurazione', 'Utenze', 'Manutenzione', 'Condominio']),
      makeCategory('Viaggi', 'expense', ['Trasporti', 'Pernottamenti', 'Ristoranti', 'Attività']),
      makeCategory('Attività quotidiane', 'expense', ['Generi alimentari', 'Supermercato', 'Uscite', 'Bar', 'Ristoranti']),
      makeCategory('Salute', 'expense', ['Allenamento', 'Farmaci', 'Visite mediche', 'Visite patente']),
      makeCategory('Svago', 'expense', ['Streaming', 'Intrattenimento', 'Internet fisso', 'Telefonia mobile']),
      makeCategory('Spese personali', 'expense', ['Abbigliamento', 'Parrucchiere/Barbiere', 'Estetista']),
      makeCategory('Altro', 'expense', ['Spese occasionali']),
    ],
  }
}

/** Categoria fiscale suggerita in base alla categoria di spesa. */
export function guessTaxCategory(categoryId: string): string {
  if (categoryId === 'salute') return 'Spese sanitarie'
  if (categoryId === 'casa') return 'Mutuo e oneri collegati'
  return 'Altre spese agevolabili'
}
