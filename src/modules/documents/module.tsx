import { addFiles, listFirstAttachments } from '../../core/attachments'
import type { Db } from '../../core/db/types'
import { countLabel, displayName, formatDate } from '../../core/format'
import { addWebLink } from '../../core/webLinks'
import { listPeople } from '../../core/people'
import type { AppModule } from '../../core/modules/types'
import {
  createDocument,
  type Document,
  documentRef,
  documentsLinkedTo,
  linkDocument,
  unlinkDocument,
  expiringDocuments,
  getDocument,
  listDocuments,
  listPendingDocuments,
  listRecentDocuments,
  listTypes,
  searchDocuments,
} from './repo'
import { EXPIRY_NOTICE_DAYS, typeIcon } from './ui/common'
import { DocumentDetailScreen } from './ui/DocumentDetailScreen'
import { DocumentsScreen } from './ui/DocumentsScreen'
import { PAGE_KIND } from './ui/PagesSection'
import { TypesSettingsScreen } from './ui/TypesSettingsScreen'

/** La primera página de cada documento, para su miniatura. */
const firstPages = (db: Db) => listFirstAttachments(db, 'documents', 'document')

/** Documentos en las listas de Inicio: título (o «Sin nombre…»), tipo y de quién es. */
async function documentCards(db: Db, docs: Document[]) {
  const [types, people, pages] = await Promise.all([listTypes(db), listPeople(db), firstPages(db)])
  return docs.map((d) => {
    const type = types.find((t) => t.id === d.typeId)
    return {
      key: `documents:document:${d.id}`,
      title: displayName(d.title, d.createdAt, 'm'),
      subtitle: [type?.name ?? 'Documento', people.find((p) => p.id === d.personId)?.name].filter(Boolean).join(' · '),
      icon: typeIcon(type),
      to: `/documentos/${d.id}`,
      owner: documentRef(d.id),
      thumb: pages.get(d.id),
      doc: d,
    }
  })
}

export const documentsModule: AppModule = {
  id: 'documents',
  name: 'Documentos',
  nav: { label: 'Documentos', icon: 'folder_open', path: '/documentos', order: 30 },
  async summary(db) {
    const all = await listDocuments(db)
    return all.length ? countLabel(all.length, 'documento', 'documentos') : 'Tus papeles'
  },
  addKinds: [
    {
      id: 'document',
      label: 'Documento',
      icon: 'description',
      order: 30,
      paths: ['/documentos'],
      async quickSave({ db, files }, input) {
        const id = await createDocument(db, { title: input.name }, { pending: input.pending })
        await addFiles(db, files, documentRef(id), input.files, { kind: () => PAGE_KIND })
        if (input.url) await addWebLink(db, documentRef(id), { url: input.url })
        return `/documentos/${id}`
      },
    },
  ],
  async describe(db, ref) {
    const doc = ref.type === 'document' ? await getDocument(db, ref.id) : null
    if (!doc) return null
    const [card] = await documentCards(db, [doc])
    return { title: card.title, subtitle: card.subtitle, icon: card.icon, to: card.to, thumb: card.thumb }
  },
  async pending(db) {
    return (await documentCards(db, await listPendingDocuments(db))).map(({ doc, ...c }) => ({ ...c, since: doc.pendingSince! }))
  },
  async recent(db, limit) {
    return (await documentCards(db, await listRecentDocuments(db, limit))).map(({ doc, ...c }) => ({ ...c, createdAt: doc.createdAt }))
  },
  routes: [
    { path: '/documentos', element: <DocumentsScreen /> },
    { path: '/documentos/:id', element: <DocumentDetailScreen /> },
    { path: '/ajustes/tipos-de-documento', element: <TypesSettingsScreen /> },
  ],
  settings: [
    { label: 'Tipos de documento', description: 'Informe médico, seguro… y los tuyos', icon: 'category', path: '/ajustes/tipos-de-documento' },
  ],
  async search(db, terms) {
    const [docs, types, people, pages] = await Promise.all([searchDocuments(db, terms), listTypes(db), listPeople(db), firstPages(db)])
    return docs.map((d) => {
      const type = types.find((t) => t.id === d.typeId)
      return {
        key: `documents:document:${d.id}`,
        title: displayName(d.title, d.createdAt, 'm'),
        subtitle: [type?.name, people.find((p) => p.id === d.personId)?.name, d.documentDate && formatDate(d.documentDate)]
          .filter(Boolean)
          .join(' · '),
        icon: typeIcon(type),
        to: `/documentos/${d.id}`,
        thumb: pages.get(d.id),
        // Desde «Compartir», lo recibido se añade como páginas del documento.
        owner: documentRef(d.id),
        kinds: [{ value: PAGE_KIND, label: 'Página', icon: 'description' }],
      }
    })
  },
  async upcoming(db, today) {
    const [docs, types] = await Promise.all([expiringDocuments(db, today, EXPIRY_NOTICE_DAYS), listTypes(db)])
    return docs.map((d) => {
      const type = types.find((t) => t.id === d.typeId)
      return {
        key: `documents:expiry:${d.id}`,
        date: d.expiresOn!,
        kind: type && type.code !== 'other' ? type.name : 'Caducidad',
        title: displayName(d.title, d.createdAt, 'm'),
        itself: true,
        icon: typeIcon(type),
        to: `/documentos/${d.id}`,
        renew: { label: 'Poner la fecha nueva', to: `/documentos/${d.id}?dato=expiry` },
      }
    })
  },
  papers: {
    noun: 'documento',
    async linkedTo(db, target) {
      return (await documentCards(db, await documentsLinkedTo(db, target))).map(({ doc: _doc, owner, ...c }) => ({ ...c, ref: owner }))
    },
    async candidates(db, terms) {
      const docs = terms.length ? await searchDocuments(db, terms) : await listRecentDocuments(db, 30)
      return (await documentCards(db, docs)).map(({ doc: _doc, owner, ...c }) => ({ ...c, ref: owner }))
    },
    async link(db, paper, target) {
      if (paper.module === 'documents') await linkDocument(db, paper.id, target)
    },
    async unlink(db, paper, target) {
      if (paper.module === 'documents') await unlinkDocument(db, paper.id, target)
    },
  },
}
