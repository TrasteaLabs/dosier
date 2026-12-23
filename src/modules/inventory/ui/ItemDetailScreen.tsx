import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { displayName, formatDate, formatMoney, moneyInput, parseMoney, remainingText } from '../../../core/format'
import { useDbMutation, useDbQuery } from '../../../core/services'
import { PapersSection } from '../../../core/ui/AttachmentsSection'
import { CoverPicker, usePhotoScene } from '../../../core/ui/CoverImage'
import { Chip, EmptyState, IconButton, ListItem, ProgressBar, Skeleton, Tag } from '../../../core/ui/components'
import { Dialog, useConfirm } from '../../../core/ui/Dialog'
import { ChoiceSheet, FieldSheet, valueOrNull } from '../../../core/ui/editSheets'
import { PendingBanner, useRememberOpened } from '../../../core/ui/entries'
import { iconFor, roomIcon } from '../../../core/ui/icons'
import { useSnackbar } from '../../../core/ui/Snackbar'
import { Icon } from '../../../core/ui/symbols/Icon'
import { Page, TopAppBar } from '../../../core/ui/TopAppBar'
import { useWebLinks, WebLinkSheet, WebLinksSection } from '../../../core/ui/WebLinksSection'
import { useOpenFromLink } from '../../../core/ui/openFromLink'
import { useToday } from '../../../core/ui/today'
import { addYears, daysBetween, todayIso } from '../../../core/util'
import { inventoryConfig } from '../config'
import {
  createCategory,
  createLocation,
  deleteItem,
  deletedAtOf,
  distinctValues,
  extraLabelSuggestions,
  getItem,
  ITEM_STATUSES,
  listCategories,
  listLocations,
  markItemDone,
  markItemPending,
  restoreItem,
  setItemStatus,
  statusLabel,
  updateItem,
  type Item,
  type ItemInput,
  type ItemStatus,
} from '../repo'
import { AddDataButton, AddDataSheet, Block, BlockRows, ExtraSheet, Plate, PersonDot, PersonSheet, usePeople, type AddDataOption } from './blocks'

/** Atajos de la garantía, contados desde la compra: lo que dan casi todas. */
export const warrantyShortcuts = (purchaseDate: string | null) =>
  purchaseDate ? [2, 3].map((years) => ({ label: `${years} años`, value: addYears(purchaseDate, years) })) : undefined

/** Tarjeta de garantía: vigente (con tiempo restante y progreso) o vencida. */
export function WarrantyCard({ item, today, onEdit }: { item: Item; today: string; onEdit?: () => void }) {
  if (!item.warrantyUntil) return null
  const left = daysBetween(today, item.warrantyUntil)
  const edit = onEdit ? <IconButton icon="edit" label="Cambiar la garantía" onClick={onEdit} /> : null
  if (left < 0) {
    return (
      <div className="warranty-card warranty-card--expired">
        <Icon name="warning" size="l" />
        <div>
          <strong>Garantía vencida</strong>
          <span>Terminó el {formatDate(item.warrantyUntil)}</span>
        </div>
        {edit}
      </div>
    )
  }
  const total = item.purchaseDate ? daysBetween(item.purchaseDate, item.warrantyUntil) : 0
  const elapsed = total > 0 ? 1 - left / total : null
  const soon = left <= 30
  return (
    <div className={`warranty-card${soon ? ' warranty-card--soon' : ''}`}>
      <Icon name="verified_user" size="l" />
      <div>
        <strong>En garantía · {remainingText(item.warrantyUntil, today)}</strong>
        <span>Hasta el {formatDate(item.warrantyUntil)}</span>
        {elapsed !== null && <ProgressBar value={elapsed} label="Tiempo de garantía transcurrido" tone={soon ? 'warning' : 'primary'} />}
      </div>
      {edit}
    </div>
  )
}

type SheetKey =
  | 'add'
  | 'name'
  | 'plate'
  | 'purchase'
  | 'warranty'
  | 'location'
  | 'category'
  | 'person'
  | 'papers'
  | 'link'
  | 'extra'
  | 'notes'
  | 'menu'
  | 'status'

/**
 * La ficha de una cosa (encargo 002): el objeto y su placa de datos. Arriba la foto grande y el
 * nombre; debajo la placa (marca, modelo, número de serie) y solo los bloques que tienen algo.
 * «Añadir dato» abre los que faltan; cada uno se edita en su sitio.
 */
export function ItemDetailScreen() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const snackbar = useSnackbar()
  const confirm = useConfirm()
  const [sheet, setSheet] = useState<SheetKey | null>(null)
  useOpenFromLink((key) => setSheet(key as SheetKey))
  const today = useToday()
  const owner = { module: 'inventory', type: 'item', id }
  usePhotoScene(owner, null)
  useRememberOpened(owner)

  const { data, isLoading } = useDbQuery(['item', id], async ({ db }) => {
    const item = await getItem(db, id)
    if (!item) return null
    const config = inventoryConfig(item.module)
    const [categories, locations, parentName] = await Promise.all([
      listCategories(db, item.module),
      config.useLocations ? listLocations(db, item.module) : [],
      item.parentId && config.parent ? config.parent.options(db).then((o) => o.find((p) => p.id === item.parentId)?.name ?? null) : null,
    ])
    return { item, categories, locations, parentName, config }
  })
  const { data: suggestions } = useDbQuery(['item-suggestions', data?.item.module, data?.item.categoryId], async ({ db }) => ({
    brands: await distinctValues(db, 'brand'),
    stores: await distinctValues(db, 'store'),
    labels: data ? await extraLabelSuggestions(db, data.item.module, data.item.categoryId) : [],
  }))
  const { data: people = [] } = usePeople()
  const { data: links = [] } = useWebLinks(owner)

  const patch = useDbMutation(({ db }, p: Partial<ItemInput>) => updateItem(db, id, p))
  const newCategory = useDbMutation(({ db }, name: string) => createCategory(db, data!.item.module, name))
  const newRoom = useDbMutation(({ db }, name: string) => createLocation(db, data!.item.module, name, roomIcon(name)))
  const done = useDbMutation(({ db }) => markItemDone(db, id))
  const undoDone = useDbMutation(({ db }, since: string) => markItemPending(db, id, since))
  const setStatus = useDbMutation(({ db }, s: ItemStatus) => setItemStatus(db, id, s))
  const remove = useDbMutation(async ({ db }) => {
    await deleteItem(db, id)
    return deletedAtOf(db, id)
  })
  const undo = useDbMutation(({ db }, deletedAt: string) => restoreItem(db, id, deletedAt))

  if (isLoading) return <Skeleton />
  if (!data) {
    return (
      <>
        <TopAppBar title="Cosa" back />
        <Page>
          <EmptyState icon="block" title="Esta cosa ya no existe" />
        </Page>
      </>
    )
  }

  const { item, categories, locations, parentName, config } = data
  const category = categories.find((c) => c.id === item.categoryId) ?? null
  const location = locations.find((l) => l.id === item.locationId) ?? null
  const person = people.find((p) => p.id === item.personId) ?? null
  const title = displayName(item.name, item.createdAt)
  const unnamed = !item.name.trim()
  const close = () => setSheet(null)
  const save = (p: Partial<ItemInput>) => patch.mutateAsync(p)
  const hasPurchase = item.purchaseDate || item.purchasePriceCents != null || item.store

  async function onDelete() {
    close()
    const ok = await confirm({
      title: `Borrar «${title}»`,
      message: 'Úsalo si la apuntaste por error. Si la has vendido o tirado, mejor cambia su estado: así conservas su historia.',
      confirmLabel: 'Borrar',
      destructive: true,
    })
    if (!ok) return
    const deletedAt = await remove.mutateAsync(undefined)
    navigate(item.parentId && config.parent ? config.parent.path(item.parentId) : config.homePath, { replace: true })
    snackbar(`«${title}» borrada`, deletedAt ? { label: 'Deshacer', onClick: () => undo.mutate(deletedAt) } : undefined)
  }

  const missing: AddDataOption[] = [
    ...(unnamed ? [{ key: 'name', label: 'Nombre', icon: 'edit' as const }] : []),
    ...(!item.brand || !item.model || !item.serialNumber
      ? [{ key: 'plate', label: 'Marca, modelo y número de serie', supporting: 'La placa de datos', icon: 'badge' as const }]
      : []),
    ...(!category ? [{ key: 'category', label: 'Categoría', icon: 'category' as const }] : []),
    ...(config.useLocations && !location ? [{ key: 'location', label: 'Dónde está', supporting: 'La habitación', icon: 'location_on' as const }] : []),
    ...(!person ? [{ key: 'person', label: 'De quién es', icon: 'person' as const }] : []),
    ...(!hasPurchase ? [{ key: 'purchase', label: 'Compra', supporting: 'Fecha, precio y tienda', icon: 'shopping_bag' as const }] : []),
    ...(!item.warrantyUntil ? [{ key: 'warranty', label: 'Garantía', supporting: 'Hasta cuándo', icon: 'verified_user' as const }] : []),
    { key: 'papers', label: 'Papel', supporting: 'Factura, manual, garantía… o vincular un documento', icon: 'attach_file' },
    { key: 'link', label: 'Enlace web', supporting: 'El manual en la web, la página del pedido', icon: 'link' },
    { key: 'extra', label: 'Dato propio', supporting: 'Capacidad, color, potencia…', icon: 'tune' },
    ...(!item.notes ? [{ key: 'notes', label: 'Notas', icon: 'notes' as const }] : []),
  ]

  return (
    <>
      <TopAppBar title={title} titleOnScroll back actions={<IconButton icon="more_horiz" label="Más opciones" onClick={() => setSheet('menu')} />} />
      <Page>
        <div className="ficha-photo">
          <CoverPicker owner={owner} icon={iconFor(category?.icon, 'package_2')} label="Foto" variant="banner" />
        </div>
        <button type="button" className={`ficha-name${unnamed ? ' ficha-name--unnamed' : ''}`} onClick={() => setSheet('name')}>
          <h1>{title}</h1>
          <span className="sr-only">Cambiar el nombre</span>
        </button>

        <div className="chip-row ficha-chips">
          {category && (
            <Chip icon={iconFor(category.icon)} onClick={() => setSheet('category')}>
              {category.name}
            </Chip>
          )}
          {location && (
            <Chip icon="location_on" onClick={() => setSheet('location')}>
              {location.name}
            </Chip>
          )}
          {person && (
            <button type="button" className="chip" onClick={() => setSheet('person')} aria-label={`De ${person.name}. Cambiar`}>
              <PersonDot person={person} />
              {person.name}
            </button>
          )}
          {parentName && config.parent && (
            <Link to={config.parent.path(item.parentId!)} className="chip">
              {config.parent.label}: {parentName}
            </Link>
          )}
          {item.status !== 'active' && <Tag tone="warning">{statusLabel(item.status)}</Tag>}
        </div>

        <PendingBanner since={item.pendingSince} onDone={() => done.mutateAsync(undefined)} onUndo={(since) => undoDone.mutateAsync(since)} />

        <Plate
          rows={[
            { key: 'brand', label: 'Marca', value: item.brand },
            { key: 'model', label: 'Modelo', value: item.model, code: true },
            { key: 'serial', label: 'Nº de serie', value: item.serialNumber, code: true },
          ]}
          onEdit={() => setSheet('plate')}
        />

        <WarrantyCard item={item} today={today} onEdit={() => setSheet('warranty')} />
        {config.Whereabouts && item.status === 'active' && <config.Whereabouts itemId={item.id} />}

        {hasPurchase && (
          <Block title="Compra" onEdit={() => setSheet('purchase')}>
            <BlockRows
              rows={[
                ...(item.purchaseDate ? [{ label: 'Fecha', value: formatDate(item.purchaseDate), code: true }] : []),
                ...(item.purchasePriceCents != null ? [{ label: 'Precio', value: formatMoney(item.purchasePriceCents), code: true }] : []),
                ...(item.store ? [{ label: 'Tienda', value: item.store }] : []),
              ]}
            />
          </Block>
        )}

        <PapersSection owner={owner} kinds={config.attachmentKinds} adding={sheet === 'papers'} onAddingChange={(o) => setSheet(o ? 'papers' : null)} />
        <WebLinksSection owner={owner} links={links} />

        {item.extra.length > 0 && (
          <Block title="Datos propios" onEdit={() => setSheet('extra')}>
            <BlockRows rows={item.extra.map((f) => ({ label: f.label, value: f.value }))} onEdit={() => setSheet('extra')} />
          </Block>
        )}

        {item.notes && (
          <Block title="Notas" onEdit={() => setSheet('notes')}>
            <p className="notes">{item.notes}</p>
          </Block>
        )}

        <AddDataButton onClick={() => setSheet('add')} />

        <p className="meta-line">
          Añadida el {formatDate(todayIso(new Date(item.createdAt)))}
          {item.updatedAt.slice(0, 10) !== item.createdAt.slice(0, 10) && ` · cambiada el ${formatDate(todayIso(new Date(item.updatedAt)))}`}
        </p>
      </Page>

      <AddDataSheet open={sheet === 'add'} onClose={close} options={missing} onPick={(k) => setSheet(k as SheetKey)} />

      <FieldSheet
        open={sheet === 'name'}
        onClose={close}
        title="Nombre"
        fields={[{ key: 'name', label: 'Nombre', supporting: 'Por ejemplo, «Tele del salón»' }]}
        initial={{ name: item.name }}
        onSave={(v) => save({ name: v.name })}
      />
      <FieldSheet
        open={sheet === 'plate'}
        onClose={close}
        title="Placa de datos"
        fields={[
          { key: 'brand', label: 'Marca', suggestions: suggestions?.brands },
          { key: 'model', label: 'Modelo' },
          { key: 'serial', label: 'Número de serie', supporting: 'Suele estar en una pegatina, detrás o debajo' },
        ]}
        initial={{ brand: item.brand ?? '', model: item.model ?? '', serial: item.serialNumber ?? '' }}
        onSave={(v) => save({ brand: valueOrNull(v.brand), model: valueOrNull(v.model), serialNumber: valueOrNull(v.serial) })}
      />
      <FieldSheet
        open={sheet === 'purchase'}
        onClose={close}
        title="Compra"
        fields={[
          { key: 'date', label: 'Fecha de compra', type: 'date' },
          { key: 'price', label: 'Precio', type: 'money' },
          { key: 'store', label: 'Tienda', suggestions: suggestions?.stores },
        ]}
        initial={{ date: item.purchaseDate ?? '', price: moneyInput(item.purchasePriceCents), store: item.store ?? '' }}
        onSave={(v) => save({ purchaseDate: valueOrNull(v.date), purchasePriceCents: v.price.trim() ? parseMoney(v.price) : null, store: valueOrNull(v.store) })}
        onRemove={hasPurchase ? () => save({ purchaseDate: null, purchasePriceCents: null, store: null }) : undefined}
      />
      <FieldSheet
        open={sheet === 'warranty'}
        onClose={close}
        title="Garantía"
        fields={[{ key: 'until', label: 'En garantía hasta', type: 'date', shortcuts: warrantyShortcuts(item.purchaseDate) }]}
        initial={{ until: item.warrantyUntil ?? '' }}
        onSave={(v) => save({ warrantyUntil: valueOrNull(v.until) })}
        onRemove={item.warrantyUntil ? () => save({ warrantyUntil: null }) : undefined}
      />
      <FieldSheet
        open={sheet === 'notes'}
        onClose={close}
        title="Notas"
        fields={[{ key: 'notes', label: 'Notas', type: 'textarea' }]}
        initial={{ notes: item.notes ?? '' }}
        onSave={(v) => save({ notes: valueOrNull(v.notes) })}
        onRemove={item.notes ? () => save({ notes: null }) : undefined}
      />
      <ChoiceSheet
        open={sheet === 'category'}
        onClose={close}
        title="Categoría"
        choices={categories.map((c) => ({ value: c.id, label: c.name, icon: iconFor(c.icon) }))}
        current={category?.id ?? null}
        onPick={(v) => save({ categoryId: v })}
        noneLabel="Sin categoría"
        create={{ label: 'Nueva categoría', field: 'Nombre de la categoría', onCreate: newCategory.mutateAsync }}
      />
      <ChoiceSheet
        open={sheet === 'location'}
        onClose={close}
        title="Dónde está"
        choices={locations.map((l) => ({ value: l.id, label: l.name, icon: iconFor(l.icon, 'door_front') }))}
        current={location?.id ?? null}
        onPick={(v) => save({ locationId: v })}
        noneLabel="Sin indicar"
        create={{ label: 'Nueva habitación', field: 'Nombre de la habitación', onCreate: newRoom.mutateAsync }}
      />
      <PersonSheet open={sheet === 'person'} onClose={close} current={item.personId} onPick={(v) => save({ personId: v })} />
      <ExtraSheet open={sheet === 'extra'} onClose={close} initial={item.extra} suggestions={suggestions?.labels ?? []} onSave={(extra) => save({ extra })} />
      <WebLinkSheet owner={owner} open={sheet === 'link'} onClose={close} />

      <Dialog open={sheet === 'menu'} onClose={close} title={title} sheet>
        <ul className="sheet-list">
          <ListItem leading="sell" headline="Cambiar estado" supporting={`Ahora: ${statusLabel(item.status)}`} onClick={() => setSheet('status')} />
          <ListItem leading="delete" leadingTone="error" headline="Borrar" supporting="Si la apuntaste por error" onClick={onDelete} />
        </ul>
      </Dialog>

      <Dialog open={sheet === 'status'} onClose={close} title="Estado" sheet>
        <ul className="sheet-list" role="radiogroup" aria-label="Estado">
          {ITEM_STATUSES.map((s) => (
            <ListItem
              key={s.value}
              headline={s.label}
              supporting={s.value === 'active' ? 'Se muestra en las listas' : 'Deja de verse en las listas, pero se conserva y aparece en el buscador'}
              trailing={item.status === s.value ? <Icon name="check" size="l" label="Seleccionado" /> : undefined}
              onClick={async () => {
                close()
                if (s.value !== item.status) {
                  await setStatus.mutateAsync(s.value)
                  snackbar(`Estado: ${s.label}`)
                }
              }}
            />
          ))}
        </ul>
      </Dialog>
    </>
  )
}
