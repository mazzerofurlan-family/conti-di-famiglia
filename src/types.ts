export type TxType = 'expense' | 'income'
export type TaxStatus = 'to_verify' | 'verified' | 'unusable'

export interface Member {
  id: string // 'm1' | 'm2'
  name: string
}

export interface SubCategory {
  id: string
  name: string
}

export interface Category {
  id: string
  name: string
  kind: TxType
  subs: SubCategory[]
}

export interface Settings {
  familyName: string
  members: Member[]
  categories: Category[]
}

/** Importi sempre in centesimi (numeri interi). */
export interface Tx {
  id: string
  type: TxType
  amount: number
  description: string
  categoryId: string
  subId: string | null
  date: string // AAAA-MM-GG
  paidBy: string // id membro oppure 'common'
  method: string
  tax: boolean
  taxCategory: string | null
  taxOwner: string | null
  taxStatus: TaxStatus | null
  receipt: string | null // riferimento al documento (foto scontrino)
  createdBy: string
  createdAt: string
  updatedAt: string
}

export interface Snapshot {
  settings: Settings
  txs: Tx[]
}

export interface Repo {
  mode: 'local' | 'cloud'
  /** chiave usata per cache e coda offline */
  key: string
  load(): Promise<Snapshot>
  upsertTx(tx: Tx): Promise<void>
  removeTx(id: string): Promise<void>
  saveSettings(s: Settings): Promise<void>
  putReceipt(blob: Blob, txId: string): Promise<string>
  receiptUrl(ref: string): Promise<string | null>
  subscribe(cb: () => void): () => void
}
