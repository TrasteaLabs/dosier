import type { Db } from '../core/db/types'
import type { AppModule } from '../core/modules/types'
import { findEntries, indexEntries } from '../core/search'
import { searchTerms } from '../core/util'

/** Lo que encuentra el buscador en un módulo con lo que se escribiría. */
export const searchIn = async (db: Db, module: AppModule, query: string) => findEntries(indexEntries(await module.searchable!(db)), searchTerms(query))
