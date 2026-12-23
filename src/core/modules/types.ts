import type { RouteObject } from 'react-router'
import type { IconName } from '../ui/symbols/names'
import type { Db, Row } from '../db/types'
import type { Migration } from '../db/migrate'
import type { Attachment, Owner } from '../attachments'
import type { AttachmentKind } from '../ui/AttachmentsSection'
import type { FileSource, FileStore } from '../files/types'

/** Un archivo guardado, para su miniatura. */
export type PaperFile = Pick<Attachment, 'storagePath' | 'mimeType'>

export interface SearchHit {
  /** Su primera página, si es un papel: se enseña en vez del icono. */
  thumb?: PaperFile
  /** Clave única global, p. ej. `inventory:item:<id>`. */
  key: string
  title: string
  subtitle?: string
  icon: IconName
  to: string
  /** Dado de baja (vendido, regalado, desechado): se muestra atenuado. */
  archived?: boolean
  /** Si se le pueden adjuntar archivos (p. ej. desde «Compartir»), a quién se adjuntan. */
  owner?: Owner
  /** Tipos de documento propios de ese dueño (si no, los genéricos). */
  kinds?: AttachmentKind[]
}

/** Un dato por el que se encuentra una ficha, con el nombre que tiene en ella: se dice en los resultados. */
export interface SearchField {
  label: string
  value: string | null | undefined
  /** Dato que ha escrito el usuario con su propio nombre: también se busca por el nombre («póliza»). */
  own?: boolean
}

export interface SearchEntry extends SearchHit {
  /** Lo que se busca además del título y el subtítulo. */
  fields: SearchField[]
}

/** Un archivo capturado al añadir (foto, galería, archivo, escaneo o recibido de otra app). */
export interface QuickFile {
  fileName: string
  mimeType: string
  source: FileSource
  /** Cómo se llama si su nombre de archivo no dice nada («Escaneo del 3 dic…»). */
  title?: string
}

/** Lo que se guarda por el camino rápido: un nombre, unos archivos o un enlace, o varias cosas. */
export interface QuickAddInput {
  /** Puede ir vacío: no se inventa ninguno. */
  name: string
  files: QuickFile[]
  /** Enlace web compartido desde otra app: va a los enlaces de la ficha. */
  url?: string | null
  /** «Por completar» (ver core/pending.ts). */
  pending: boolean
  /** Lo que ya sabe la pantalla desde la que se añade (p. ej. la habitación). */
  preset?: Record<string, string>
}

/**
 * Lo que se puede dar de alta con la hoja «Añadir» (Cosa de casa, Vehículo, Documento).
 * Ver docs/decisiones/0015-guardar-facil.md.
 */
export interface AddKind {
  id: string
  label: string
  icon: IconName
  order: number
  /** Pantallas desde las que la hoja se abre con esto ya elegido (p. ej. '/casa'). */
  paths: string[]
  /** Una elección de un toque dentro de esto (coche o moto), con la primera ya puesta. Llega a `quickSave` en `preset[key]`. */
  variant?: { key: string; label: string; options: { value: string; label: string; icon?: IconName }[] }
  /** Solo cuando una pantalla lo pide (el accesorio de un vehículo): no se ofrece entre los demás. */
  onlyWhenAsked?: boolean
  /** Guarda lo capturado y devuelve la ruta de la ficha nueva. */
  quickSave(s: { db: Db; files: FileStore }, input: QuickAddInput): Promise<string>
}

/** Algo «por completar» (lo decidió el usuario al guardarlo), para la lista de Inicio. */
export interface PendingEntry {
  key: string
  title: string
  subtitle?: string
  icon: IconName
  to: string
  /** Desde cuándo (marca ISO). */
  since: string
  /** Ficha, para enseñar su foto principal si la tiene. */
  owner: Owner
  /** Su primera página, si es un papel. */
  thumb?: PaperFile
}

/** Algo dado de alta hace poco, para «Lo último» de Inicio. */
export interface RecentEntry {
  key: string
  title: string
  subtitle?: string
  icon: IconName
  to: string
  /** Fecha de alta (marca ISO). */
  createdAt: string
  owner: Owner
  /** Su primera página, si es un papel. */
  thumb?: PaperFile
}

export interface UpcomingEntry {
  key: string
  /** Fecha `YYYY-MM-DD`. Puede ser pasada (p. ej. una ITV caducada). */
  date: string
  /** Etiqueta corta: «ITV», «Seguro», «Garantía»… */
  kind: string
  title: string
  /** Lo que vence es la propia ficha (un documento), no algo de ella: en las listas, su título va primero. */
  itself?: boolean
  icon: IconName
  to: string
  /**
   * Vence por uso, no por fecha (el aceite a los 90.000 km): este texto dice cuánto falta («faltan 500 km») y `date` es
   * el día en que se calcula que tocará (hoy, si ya toca), solo para ordenar. No se avisa en el móvil.
   */
  dueText?: string
  /** Si vence por uso pero también tiene fecha, esa fecha: es con la que avisa el móvil. */
  remindDate?: string
  /** Vence por uso y ya le toca (los que tienen fecha se miran por ella). */
  overdue?: boolean
  /** Qué vencimiento es, para «Ya no hace falta»: si cambia, vuelve a avisar. Sin él, es la fecha. */
  mark?: string
  /** Dónde se pone al día cuando ya ha vencido: su ficha, con la hoja de la fecha abierta. */
  renew?: { label: string; to: string }
}

/** Cómo se muestra una ficha a la que apunta un enlace. */
export interface RefCard {
  /** Su primera página, si es un papel: se enseña en vez del icono. */
  thumb?: PaperFile
  title: string
  subtitle?: string
  icon: IconName
  to: string
}

/** Ficha que se puede proponer como destino de un enlace (el coche, Mi casa…). */
export interface LinkTarget extends RefCard {
  ref: Owner
}

/**
 * Papeles de un módulo que se pueden vincular a fichas de otros (los documentos de la tele):
 * el bloque «Papeles» de una ficha los junta con sus adjuntos. Los dos lados enseñan lo mismo.
 */
export interface PapersProvider {
  /** «documento»: para «Vincular un documento». */
  noun: string
  /** Lo de este módulo vinculado a la ficha. */
  linkedTo(db: Db, target: Owner): Promise<LinkTarget[]>
  /** Para elegir qué vincular: lo que encaja con la búsqueda o, sin búsqueda, lo último. */
  candidates(db: Db, terms: string[]): Promise<LinkTarget[]>
  link(db: Db, paper: Owner, target: Owner): Promise<void>
  unlink(db: Db, paper: Owner, target: Owner): Promise<void>
  /**
   * Guarda un papel nuevo, ya vinculado a esas fichas (la renovación del seguro, desde su vehículo). Así quien lo
   * guarda no toca las tablas de este módulo. Devuelve el papel.
   */
  create(s: { db: Db; files: FileStore }, paper: NewPaper, targets: Owner[]): Promise<Owner>
}

export interface NewPaper {
  title: string
  /** Qué es: el código de un tipo de serie («insurance»). */
  type: string
  issuer?: string | null
  personId?: string | null
  files: QuickFile[]
}

export interface BackupSpec {
  /** Versión del formato de los datos de este módulo dentro de la copia. */
  version: number
  /** Tablas que se exportan completas (incluidas las filas con borrado lógico). */
  tables: string[]
  /** Convierte datos de una copia antigua al formato actual. */
  upgrade?(tables: Record<string, Row[]>, fromVersion: number): Record<string, Row[]>
  /**
   * Se ejecuta al importar, con todos los módulos ya cargados y dentro de la misma
   * transacción (p. ej. para convertir datos de otros módulos que guarda el núcleo).
   * Debe poder repetirse sin efecto. `fromVersion` es la versión de este módulo en la copia
   * (0 si la copia es anterior al módulo).
   */
  afterRestore?(tx: Db, fromVersion: number): Promise<unknown>
}

export interface ModuleNav {
  label: string
  icon: IconName
  path: string
  order: number
}

/** Datos de un módulo: migraciones y qué entra en la copia de seguridad. Sin dependencias de interfaz. */
export interface ModuleData {
  id: string
  migrations: Migration[]
  backup?: BackupSpec
}

/**
 * Un módulo de Dosier. El núcleo solo conoce esta interfaz: no sabe nada de hogares
 * ni de vehículos. Ver docs/decisiones/0007-app-contenedor-de-modulos.md.
 */
export interface AppModule {
  id: string
  name: string
  /** Entrada en la barra de navegación. */
  nav?: ModuleNav
  routes?: RouteObject[]
  /** Pantallas de ajustes propias del módulo. */
  settings?: { label: string; description: string; icon: IconName; path: string }[]
  /** Todo lo suyo, con sus datos, para el buscador (core/search.ts). En el orden en que se enseñaría. */
  searchable?(db: Db): Promise<SearchEntry[]>
  upcoming?(db: Db, today: string): Promise<UpcomingEntry[]>
  /** Lo que el usuario dejó «por completar», para la lista de Inicio. */
  pending?(db: Db): Promise<PendingEntry[]>
  /** Lo último dado de alta, para Inicio. */
  recent?(db: Db, limit: number): Promise<RecentEntry[]>
  /** Lo que este módulo deja añadir con la hoja «Añadir». */
  addKinds?: AddKind[]
  /** Describe una ficha propia a la que apunta un enlace (o null si ya no existe). */
  describe?(db: Db, ref: Owner): Promise<RefCard | null>
  /** Fichas principales propias que se ofrecen al enlazar algo, sin tener que buscarlas. */
  linkTargets?(db: Db): Promise<LinkTarget[]>
  /** Papeles propios que se vinculan a fichas de otros módulos (bloque «Papeles»). */
  papers?: PapersProvider
}
