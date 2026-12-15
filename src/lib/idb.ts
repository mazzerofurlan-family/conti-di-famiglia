// Piccolo archivio di blob (foto degli scontrini) in IndexedDB.
const DB = 'conti-di-famiglia'
const STORE = 'blobs'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export const idbGet = (key: string) => run<Blob | undefined>('readonly', (s) => s.get(key))
export const idbSet = (key: string, blob: Blob) => run('readwrite', (s) => s.put(blob, key))
export const idbDel = (key: string) => run('readwrite', (s) => s.delete(key))
