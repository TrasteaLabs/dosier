import type { ModuleMigrations } from '../core/db/migrate'
import type { BackupModule } from '../core/backup'
import type { ModuleData } from '../core/modules/types'
import { coreBackupTables, coreMigrations } from '../core/schema'
import {
  afterDocumentsRestore,
  documentBackupTables,
  documentMigrations,
  DOCUMENTS_BACKUP_VERSION,
  upgradeDocumentsBackup,
} from '../modules/documents/schema'
import { HOME_BACKUP_VERSION, homeBackupTables, homeMigrations } from '../modules/home/plan/schema'
import { inventoryBackupTables, inventoryMigrations } from '../modules/inventory/schema'
import { afterVehiclesRestore, vehicleBackupTables, VEHICLES_BACKUP_VERSION, vehicleMigrations } from '../modules/vehicles/repo'

/**
 * Datos de todos los módulos, en orden de dependencia (el núcleo primero).
 * Para añadir un módulo con tablas propias: añadir aquí su ModuleData.
 *
 * Versiones de la copia: subir la de un módulo cuando cambian sus tablas. Las columnas nuevas
 * que una copia antigua no trae toman su valor por defecto; si hace falta convertir algo, va
 * en `upgrade` (filas de la copia) o en `afterRestore` (con todo ya cargado).
 */
export const moduleData: ModuleData[] = [
  // 2: enlaces web de las fichas (migración 4).
  // 3: el orden de los papeles (migración 5).
  { id: 'core', migrations: coreMigrations, backup: { version: 3, tables: coreBackupTables } },
  // 2: de quién es cada cosa y «por completar» (migración 2).
  { id: 'inventory', migrations: inventoryMigrations, backup: { version: 2, tables: inventoryBackupTables } },
  // 1: el plano de la casa. Sus estancias apuntan a las habitaciones, así que va detrás del inventario.
  // 2: los muebles y las cosas en el plano (migración 2).
  { id: 'home', migrations: homeMigrations, backup: { version: HOME_BACKUP_VERSION, tables: homeBackupTables } },
  {
    id: 'vehicles',
    migrations: vehicleMigrations,
    // 2: historial (migración 3). 3: la próxima ITV que puso cada una (migración 4). 4: el seguro año a año
    // (migración 5). Las copias antiguas se convierten al entrar, en `afterVehiclesRestore`.
    backup: { version: VEHICLES_BACKUP_VERSION, tables: vehicleBackupTables, afterRestore: afterVehiclesRestore },
  },
  {
    id: 'documents',
    migrations: documentMigrations,
    backup: {
      // 2: carpetas con los tipos que guardan y tipos de serie nuevos (migración 3).
      // 3: sin carpetas; la bandeja pasa a «por completar» (migración 4).
      version: DOCUMENTS_BACKUP_VERSION,
      tables: documentBackupTables,
      upgrade: upgradeDocumentsBackup,
      // Las copias de la 0.1 traen los papeles como adjuntos del vehículo o de Mi casa.
      afterRestore: afterDocumentsRestore,
    },
  },
]

export const migrationPlan: ModuleMigrations[] = moduleData.map((m) => ({ module: m.id, migrations: m.migrations }))

export const backupModules: BackupModule[] = moduleData.flatMap((m) => (m.backup ? [{ id: m.id, backup: m.backup }] : []))

/**
 * Últimas migraciones de cada módulo publicadas en cada versión de la app. Sirven a los tests
 * para montar una base «como la dejaba» esa versión y comprobar que la actualización no pierde nada.
 */
export const PUBLISHED_SCHEMA: Record<'0.1' | '0.2' | '0.3' | '0.4' | '0.8' | '0.9' | '0.11', Record<string, number>> = {
  '0.1': { core: 2, inventory: 1, vehicles: 2, documents: 0 },
  '0.2': { core: 3, inventory: 1, vehicles: 2, documents: 3 },
  '0.3': { core: 3, inventory: 1, vehicles: 2, documents: 3 },
  '0.4': { core: 4, inventory: 2, vehicles: 2, documents: 4 },
  '0.8': { core: 5, inventory: 2, vehicles: 4, documents: 4 },
  '0.9': { core: 5, inventory: 2, vehicles: 5, documents: 4 },
  '0.11': { core: 5, inventory: 2, vehicles: 5, documents: 4, home: 1 },
}

export const migrationPlanUpTo = (versions: Record<string, number>): ModuleMigrations[] =>
  migrationPlan.map((m) => ({ ...m, migrations: m.migrations.filter((x) => x.version <= (versions[m.module] ?? 0)) }))
