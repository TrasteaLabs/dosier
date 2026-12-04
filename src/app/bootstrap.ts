import { capacitorDriver } from '../core/db/capacitorDriver'
import { createDb } from '../core/db/createDb'
import { migrate } from '../core/db/migrate'
import { capacitorFileStore } from '../core/files/capacitorStore'
import type { Services } from '../core/services'
import { migrationPlan } from './modules'
import { appModules } from './registry'

/** Abre la base de datos, aplica las migraciones pendientes y prepara los servicios. */
export async function bootstrap(): Promise<Services> {
  const db = createDb(await capacitorDriver())
  await migrate(db, migrationPlan)
  return { db, files: capacitorFileStore(), modules: appModules }
}
