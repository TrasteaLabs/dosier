import initSqlJs from 'sql.js'
// Vite empaqueta el .wasm de la versión instalada: siempre coincide con el código de sql.js.
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { sqljsDriver } from './sqljsDriver'
import type { Driver } from './types'

/**
 * Driver para el navegador (desarrollo y futura versión web): SQLite en WebAssembly (sql.js)
 * y el archivo de la base de datos guardado en IndexedDB tras cada escritura.
 */
const IDB_NAME = 'personalos'
const STORE = 'files'
const KEY = 'personalos.sqlite'

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function load(): Promise<Uint8Array | undefined> {
  const db = await idb()
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).get(KEY)
    req.onsuccess = () => resolve(req.result as Uint8Array | undefined)
    req.onerror = () => reject(req.error)
  })
}

async function save(data: Uint8Array): Promise<void> {
  const db = await idb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(data, KEY)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function webDriver(): Promise<Driver> {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl })
  const driver = sqljsDriver(SQL, await load())
  let timer: ReturnType<typeof setTimeout> | undefined
  return {
    ...driver,
    afterWrite() {
      clearTimeout(timer)
      timer = setTimeout(() => void save(driver.raw.export()), 150)
    },
  }
}
