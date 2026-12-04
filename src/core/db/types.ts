export type SqlValue = string | number | null

export type Row = Record<string, SqlValue>

/** Acceso a la base de datos. Toda la app habla con esta interfaz, nunca con el plugin directamente. */
export interface Db {
  query<T = Row>(sql: string, params?: SqlValue[]): Promise<T[]>
  run(sql: string, params?: SqlValue[]): Promise<void>
  /** Varias sentencias separadas por `;`, sin parámetros (migraciones). */
  exec(sql: string): Promise<void>
  /** Ejecuta `fn` en una transacción. Si `fn` lanza, se deshace todo. */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>
}

/** Lo mínimo que tiene que ofrecer cada motor (plugin nativo, sql.js en tests). */
export interface Driver {
  query(sql: string, params: SqlValue[]): Promise<Row[]>
  run(sql: string, params: SqlValue[]): Promise<void>
  exec(sql: string): Promise<void>
  begin(): Promise<void>
  commit(): Promise<void>
  rollback(): Promise<void>
  /** Se llama tras cada escritura confirmada (en web, para persistir en IndexedDB). */
  afterWrite?(): void
}
