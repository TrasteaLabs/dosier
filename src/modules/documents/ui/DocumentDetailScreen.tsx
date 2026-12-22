import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import type { Owner } from '../../../core/attachments'
import { displayName, formatDate } from '../../../core/format'
import { refKey } from '../../../core/links'
import { pagesToSend } from '../../../core/send'
import { useDbMutation, useDbQuery } from '../../../core/services'
import { Button, Chip, EmptyState, IconButton, ListGroup, ListItem, SectionHeader, Skeleton } from '../../../core/ui/components'
import { Dialog, useConfirm } from '../../../core/ui/Dialog'
import { ChoiceSheet, FieldSheet, valueOrNull } from '../../../core/ui/editSheets'
import { PendingBanner, useRememberOpened } from '../../../core/ui/entries'
import { LinkPicker, useRefCards } from '../../../core/ui/links'
import { useScene } from '../../../core/ui/scene'
import { useSnackbar } from '../../../core/ui/Snackbar'
import { useSend } from '../../../core/ui/useSend'
import { Page, TopAppBar } from '../../../core/ui/TopAppBar'
import { useWebLinks, WebLinkSheet, WebLinksSection } from '../../../core/ui/WebLinksSection'
import { useOpenFromLink } from '../../../core/ui/openFromLink'
import { useToday } from '../../../core/ui/today'
import { AddDataButton, AddDataSheet, Block, BlockRows, ExtraSheet, PersonDot, PersonSheet, type AddDataOption } from '../../inventory/ui/blocks'
import {
  DOCUMENTS_MODULE,
  documentLinks,
  documentRef,
  getDocument,
  linkDocument,
  markDocumentDone,
  markDocumentPending,
  removeDocument,
  restoreDocument,
  unlinkDocument,
  updateDocument,
  type DocumentInput,
} from '../repo'
import { expiryText, expiryTone, typeIcon, useDocMeta } from './common'
import { PagesSection, usePages } from './PagesSection'

type SheetKey = 'add' | 'title' | 'type' | 'person' | 'expiry' | 'data' | 'keyData' | 'notes' | 'link' | 'linking' | 'menu'

/**
 * La ficha de un documento (encargo 002): sus páginas delante; su tipo, de quién es y cuándo
 * vence; y los bloques que tengan algo. A qué está vinculado se ve aquí y en la otra ficha.
 */
export function DocumentDetailScreen() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const snackbar = useSnackbar()
  const confirm = useConfirm()
  const today = useToday()
  const [sheet, setSheet] = useState<SheetKey | null>(null)
  useOpenFromLink((key) => setSheet(key as SheetKey))
  const owner = documentRef(id)
  useRememberOpened(owner)

  const { data: meta } = useDocMeta()
  const { data, isLoading } = useDbQuery(['document', id], async ({ db }) => {
    const doc = await getDocument(db, id)
    return doc ? { doc, links: await documentLinks(db, id) } : null
  })
  const { data: linkCards = [] } = useRefCards(data?.links ?? [])
  const { data: webLinks = [] } = useWebLinks(owner)
  const { data: pages = [] } = usePages(id)
  const send = useSend()
  useScene({ tint: data && meta ? (meta.person(data.doc.personId)?.color ?? null) : null })

  const patch = useDbMutation(({ db }, p: Partial<DocumentInput>) => updateDocument(db, id, p))
  const done = useDbMutation(({ db }) => markDocumentDone(db, id))
  const undoDone = useDbMutation(({ db }, since: string) => markDocumentPending(db, id, since))
  const link = useDbMutation(({ db }, target: Owner) => linkDocument(db, id, target))
  const unlink = useDbMutation(({ db }, target: Owner) => unlinkDocument(db, id, target))
  const remove = useDbMutation(({ db }) => removeDocument(db, id))
  const undo = useDbMutation(({ db }) => restoreDocument(db, id))

  if (isLoading || !meta) return <Skeleton />
  if (!data) {
    return (
      <>
        <TopAppBar title="Documento" back />
        <Page>
          <EmptyState icon="unknown_document" title="Este documento ya no existe" />
        </Page>
      </>
    )
  }

  const { doc } = data
  const type = meta.type(doc.typeId)
  const person = meta.person(doc.personId)
  const title = displayName(doc.title, doc.createdAt, 'm')
  const unnamed = !doc.title.trim()
  const tone = expiryTone(doc.expiresOn, today)
  const close = () => setSheet(null)
  const save = (p: Partial<DocumentInput>) => patch.mutateAsync(p)
  const hasData = doc.documentDate || doc.issuer

  async function onDelete() {
    close()
    if (!(await confirm({ title: `Borrar «${title}»`, message: 'Se quitará de Documentos con sus páginas.', confirmLabel: 'Borrar', destructive: true }))) return
    await remove.mutateAsync(undefined)
    navigate(-1)
    snackbar(`«${title}» borrado`, { label: 'Deshacer', onClick: () => undo.mutate(undefined) })
  }

  async function onUnlink(target: Owner, name: string) {
    await unlink.mutateAsync(target)
    snackbar(`Ya no está vinculado a «${name}»`, { label: 'Deshacer', onClick: () => link.mutate(target) })
  }

  const missing: AddDataOption[] = [
    ...(unnamed ? [{ key: 'title', label: 'Nombre', icon: 'edit' as const }] : []),
    ...(!type ? [{ key: 'type', label: 'Tipo', supporting: 'DNI, receta, contrato…', icon: 'category' as const }] : []),
    ...(!person ? [{ key: 'person', label: 'De quién es', icon: 'person' as const }] : []),
    ...(!doc.expiresOn ? [{ key: 'expiry', label: 'Caducidad', supporting: 'Cuándo vence', icon: 'event' as const }] : []),
    ...(!hasData ? [{ key: 'data', label: 'Fecha y emisor', supporting: 'Quién lo da: el banco, el médico…', icon: 'badge' as const }] : []),
    { key: 'keyData', label: 'Dato propio', supporting: 'Nº de póliza, de cliente…', icon: 'tune' },
    { key: 'linking', label: 'Vincular a una cosa', supporting: 'El coche, la tele, Mi casa…', icon: 'link' },
    { key: 'link', label: 'Enlace web', icon: 'open_in_new' },
    ...(!doc.notes ? [{ key: 'notes', label: 'Notas', icon: 'notes' as const }] : []),
  ]

  return (
    <>
      <TopAppBar
        title={title}
        titleOnScroll
        back
        actions={
          <>
            {pages.length > 0 && <IconButton icon="share" label="Enviar" onClick={() => send(pagesToSend(doc.title, pages))} />}
            <IconButton icon="more_horiz" label="Más opciones" onClick={() => setSheet('menu')} />
          </>
        }
      />
      <Page>
        <button type="button" className={`ficha-name${unnamed ? ' ficha-name--unnamed' : ''}`} onClick={() => setSheet('title')}>
          <h1>{title}</h1>
          <span className="sr-only">Cambiar el nombre</span>
        </button>

        <div className="chip-row ficha-chips">
          <Chip icon={typeIcon(type)} onClick={() => setSheet('type')}>
            {type?.name ?? 'Sin tipo'}
          </Chip>
          {person && (
            <button type="button" className="chip" onClick={() => setSheet('person')} aria-label={`De ${person.name}. Cambiar`}>
              <PersonDot person={person} />
              {person.name}
            </button>
          )}
        </div>

        <PendingBanner since={doc.pendingSince} onDone={() => done.mutateAsync(undefined)} onUndo={(since) => undoDone.mutateAsync(since)} />

        <PagesSection documentId={id} title={doc.title} />

        {doc.expiresOn && (
          <button type="button" className={`key-date key-date--${tone} key-date--button doc-expiry-card`} onClick={() => setSheet('expiry')}>
            <span className="key-date__label">Caduca</span>
            <span className="key-date__value">{formatDate(doc.expiresOn)}</span>
            <span className="key-date__rel">{expiryText(doc.expiresOn, today)}</span>
          </button>
        )}

        {hasData && (
          <Block title="Datos" onEdit={() => setSheet('data')} editLabel="Cambiar la fecha y el emisor">
            <BlockRows
              rows={[
                ...(doc.documentDate ? [{ label: 'Fecha', value: formatDate(doc.documentDate), code: true }] : []),
                ...(doc.issuer ? [{ label: 'Emisor', value: doc.issuer }] : []),
              ]}
            />
          </Block>
        )}

        {doc.keyData.length > 0 && (
          <Block title="Datos propios" onEdit={() => setSheet('keyData')}>
            <BlockRows rows={doc.keyData.map((f) => ({ label: f.label, value: f.value }))} onEdit={() => setSheet('keyData')} />
          </Block>
        )}

        {doc.notes && (
          <Block title="Notas" onEdit={() => setSheet('notes')}>
            <p className="notes">{doc.notes}</p>
          </Block>
        )}

        {linkCards.length > 0 && (
          <section aria-labelledby="links-title">
            <SectionHeader
              id="links-title"
              action={
                <Button variant="text" icon="add" onClick={() => setSheet('linking')}>
                  Vincular
                </Button>
              }
            >
              Vinculado a
            </SectionHeader>
            <ListGroup label="Vinculado a">
              {linkCards.map(({ ref, card }) => (
                <ListItem
                  key={refKey(ref)}
                  to={card.to}
                  leading={card.icon}
                  headline={card.title}
                  supporting={card.subtitle}
                  trailing={
                    <IconButton
                      icon="link_off"
                      label={`Desvincular de ${card.title}`}
                      onClick={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        void onUnlink(ref, card.title)
                      }}
                    />
                  }
                />
              ))}
            </ListGroup>
          </section>
        )}

        <WebLinksSection owner={owner} links={webLinks} />

        <AddDataButton onClick={() => setSheet('add')} />
      </Page>

      <AddDataSheet open={sheet === 'add'} onClose={close} options={missing} onPick={(k) => setSheet(k as SheetKey)} />

      <FieldSheet
        open={sheet === 'title'}
        onClose={close}
        title="Nombre"
        fields={[{ key: 'title', label: 'Nombre', supporting: 'Por ejemplo, «DNI de Marta» o «Seguro del coche 2027»' }]}
        initial={{ title: doc.title }}
        onSave={(v) => save({ title: v.title.trim() })}
      />
      <FieldSheet
        open={sheet === 'expiry'}
        onClose={close}
        title="Caducidad"
        fields={[{ key: 'date', label: 'Caduca el', type: 'date' }]}
        initial={{ date: doc.expiresOn ?? '' }}
        onSave={(v) => save({ expiresOn: valueOrNull(v.date) })}
        onRemove={doc.expiresOn ? () => save({ expiresOn: null }) : undefined}
      />
      <FieldSheet
        open={sheet === 'data'}
        onClose={close}
        title="Datos"
        fields={[
          { key: 'date', label: 'Fecha del documento', type: 'date' },
          { key: 'issuer', label: 'Emisor', supporting: 'Quién lo da: el banco, el médico, la aseguradora…' },
        ]}
        initial={{ date: doc.documentDate ?? '', issuer: doc.issuer ?? '' }}
        onSave={(v) => save({ documentDate: valueOrNull(v.date), issuer: valueOrNull(v.issuer) })}
        onRemove={hasData ? () => save({ documentDate: null, issuer: null }) : undefined}
      />
      <FieldSheet
        open={sheet === 'notes'}
        onClose={close}
        title="Notas"
        fields={[{ key: 'notes', label: 'Notas', type: 'textarea' }]}
        initial={{ notes: doc.notes ?? '' }}
        onSave={(v) => save({ notes: valueOrNull(v.notes) })}
        onRemove={doc.notes ? () => save({ notes: null }) : undefined}
      />
      <ChoiceSheet
        open={sheet === 'type'}
        onClose={close}
        title="Tipo"
        choices={meta.types.map((t) => ({ value: t.id, label: t.name, icon: typeIcon(t) }))}
        current={doc.typeId}
        onPick={(v) => save({ typeId: v })}
        noneLabel="Sin tipo"
      />
      <PersonSheet open={sheet === 'person'} onClose={close} current={doc.personId} onPick={(v) => save({ personId: v })} />
      <ExtraSheet open={sheet === 'keyData'} onClose={close} initial={doc.keyData} suggestions={[]} note="Lo que quieras tener a mano: nº de póliza, de cliente, teléfono de asistencia…" onSave={(keyData) => save({ keyData })} />
      <WebLinkSheet owner={owner} open={sheet === 'link'} onClose={close} />
      <LinkPicker
        open={sheet === 'linking'}
        onClose={close}
        exclude={data.links}
        excludeModule={DOCUMENTS_MODULE}
        onPick={async (t) => {
          close()
          await link.mutateAsync(t.ref)
          snackbar(`Vinculado a «${t.title}»`)
        }}
      />

      <Dialog open={sheet === 'menu'} onClose={close} title={title} sheet>
        <ul className="sheet-list">
          <ListItem leading="link" headline="Vincular a una cosa" supporting="Se verá también desde su ficha" onClick={() => setSheet('linking')} />
          <ListItem leading="delete" leadingTone="error" headline="Borrar" supporting="Si lo apuntaste por error" onClick={onDelete} />
        </ul>
      </Dialog>
    </>
  )
}
