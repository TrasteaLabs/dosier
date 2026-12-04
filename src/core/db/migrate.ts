import type { Db } from './types'

export interface Migration {
  /** Número creciente dentro del módulo, empezando en 1. Nunca se reutiliza ni se edita una ya publicada. */
  version: number
  description: string
  sql: string
  /**
   * Conversión de datos que no cabe en SQL (p. ej. textos sin tildes). Se ejecuta tras `sql`,
   * en la misma transacción. Como `sql`, no se cambia una vez publicada.
   */
  run?(tx: Db): Promise<void | number>
}

export interface ModuleMigrations {
  module: string
  migrations: Migration[]
}

const BOOTSTRAP = `
CREATE TABLE IF NOT EXISTS core_migrations (
  module TEXT NOT NULL,
  version INTEGER NOT NULL,
  description TEXT NOT NULL,
  applied_at TEXT NOT NULL,
  PRIMARY KEY (module, version)
);`

/** Aplica las migraciones pendientes de cada módulo, en orden. Cada una en su propia transacción. */
export async function migrate(db: Db, modules: ModuleMigrations[]): Promise<void> {
  await db.exec(BOOTSTRAP)
  for (const { module, migrations } of modules) {
    const versions = migrations.map((m) => m.version)
    if (new Set(versions).size !== versions.length) {
      throw new Error(`Migraciones duplicadas en el módulo ${module}`)
    }
    const applied = new Set(
      (await db.query<{ version: number }>('SELECT version FROM core_migrations WHERE module = ?', [module])).map(
        (r) => r.version,
      ),
    )
    const pending = [...migrations].sort((a, b) => a.version - b.version).filter((m) => !applied.has(m.version))
    for (const m of pending) {
      await db.transaction(async (tx) => {
        if (m.sql.trim()) await tx.exec(m.sql)
        await m.run?.(tx)
        await tx.run('INSERT INTO core_migrations (module, version, description, applied_at) VALUES (?, ?, ?, ?)', [
          module,
          m.version,
          m.description,
          new Date().toISOString(),
        ])
      })
    }
  }
}

/** Versión de esquema actual de un módulo (0 si no tiene ninguna migración aplicada). */
export async function schemaVersion(db: Db, module: string): Promise<number> {
  const rows = await db.query<{ v: number | null }>('SELECT MAX(version) AS v FROM core_migrations WHERE module = ?', [
    module,
  ])
  return rows[0]?.v ?? 0
}
