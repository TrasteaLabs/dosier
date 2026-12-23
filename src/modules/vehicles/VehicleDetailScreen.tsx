import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { listCovers } from '../../core/attachments'
import { displayName, formatDate, formatInt, formatMoney, moneyInput, parseMoney, relativeDays, shortDate } from '../../core/format'
import { useDbMutation, useDbQuery } from '../../core/services'
import { useAdd } from '../../core/ui/AddSheet'
import { DEFAULT_KINDS, PapersSection } from '../../core/ui/AttachmentsSection'
import { Button, Card, Chip, EmptyState, Fab, IconButton, ListGroup, ListItem, SectionHeader, Skeleton, Tag } from '../../core/ui/components'
import { CoverPicker, usePhotoScene } from '../../core/ui/CoverImage'
import { Dialog, useConfirm } from '../../core/ui/Dialog'
import { ChoiceSheet, FieldSheet, valueOrNull } from '../../core/ui/editSheets'
import { PendingBanner, useRememberOpened } from '../../core/ui/entries'
import { Sheet } from '../../core/ui/Sheet'
import { useSnackbar } from '../../core/ui/Snackbar'
import { Icon } from '../../core/ui/symbols/Icon'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { useWebLinks, WebLinkSheet, WebLinksSection } from '../../core/ui/WebLinksSection'
import { useOpenFromLink } from '../../core/ui/openFromLink'
import { useToday } from '../../core/ui/today'
import {
  deleteItem,
  deletedAtOf,
  extraLabelSuggestions,
  ITEM_STATUSES,
  listCategories,
  listItems,
  markItemDone,
  markItemPending,
  restoreItem,
  setItemStatus,
  statusLabel,
  type ItemInput,
  type ItemStatus,
} from '../inventory/repo'
import { AddDataButton, AddDataSheet, Block, BlockRows, ExtraSheet, Plate, PersonDot, PersonSheet, usePeople, type AddDataOption } from '../inventory/ui/blocks'
import { WarrantyCard, warrantyShortcuts } from '../inventory/ui/ItemDetailScreen'
import { ItemRow } from '../inventory/ui/ItemRow'
import { EcoBadge, ecoLabelName } from './EcoBadge'
import { eventTypeInfo, listEvents, listPlaces, odometerReadings, vehicleNext, type EventType } from './events'
import { EventSheet } from './EventSheet'
import { HistoryBlock, NextBlock } from './history'
import { deleteInsurance, listInsurance, listInsurers, restoreInsurance, type InsuranceTerm } from './insurance'
import { InsuranceBlock } from './InsuranceBlock'
import { papersByTerm } from './insurancePapers'
import { InsuranceSheet, type InsuranceMode } from './InsuranceSheet'
import { OdometerTrend } from './OdometerTrend'
import { ECO_LABELS, getVehicle, updateVehicle, VEHICLE_TYPES, vehicleRef, type EcoLabel, type VehicleDetails } from './repo'
import { KeyDate, vehicleIcon } from './VehiclesScreen'
import { insuranceCosts } from './yearCosts'

type SheetKey =
  | 'add'
  | 'name'
  | 'plate'
  | 'eco'
  | 'type'
  | 'data'
  | 'itv'
  | 'insurance'
  | 'insurance-edit'
  | 'renovar'
  | 'km'
  | 'km-fix'
  | 'apuntar'
  | 'purchase'
  | 'warranty'
  | 'person'
  | 'papers'
  | 'link'
  | 'extra'
  | 'notes'
  | 'menu'
  | 'status'

/** Distintivo ambiental: los de la DGT como en la pegatina, y «Sin etiqueta». */
function EcoSheet({ open, onClose, current, onPick }: { open: boolean; onClose: () => void; current: EcoLabel | null; onPick: (v: EcoLabel | null) => Promise<void> }) {
  return (
    <Sheet open={open} onClose={onClose} title="Etiqueta ambiental">
      <div className="eco-picker" role="radiogroup" aria-label="Etiqueta ambiental">
        {ECO_LABELS.map((l) => (
          <button
            key={l.value}
            type="button"
            role="radio"
            aria-checked={current === l.value}
            className="eco-option"
            aria-label={ecoLabelName(l.value)!}
            onClick={async () => {
              onClose()
              await onPick(current === l.value ? null : l.value)
            }}
          >
            {l.value === 'none' ? (
              <>
                <span className="eco-option__none" aria-hidden>
                  <Icon name="block" size="s" />
                </span>
                {l.label}
              </>
            ) : (
              <EcoBadge label={l.value} size={40} decorative />
            )}
          </button>
        ))}
      </div>
      <p className="section-note">Viene en la web de la DGT (Mi DGT) o en la pegatina del parabrisas.</p>
    </Sheet>
  )
}

/**
 * La ficha de un vehículo (encargo 002): la matrícula y el distintivo ambiental mandan; debajo,
 * la ITV, el seguro y los kilómetros, la placa (marca, modelo, bastidor) y los bloques que
 * tengan algo. Cada dato se edita en su sitio. Los accesorios cuelgan de él.
 */
export function VehicleDetailScreen() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const snackbar = useSnackbar()
  const confirm = useConfirm()
  const add = useAdd()
  const today = useToday()
  const [sheet, setSheet] = useState<SheetKey | null>(null)
  /** Lo que se apunta desde «Lo que vence»: ya elegido. */
  const [linkedType, setLinkedType] = useState<EventType>()
  /** El periodo del seguro que se corrige. */
  const [termId, setTermId] = useState<string | null>(null)
  useOpenFromLink((key, params) => {
    setLinkedType((params.get('tipo') as EventType | null) ?? undefined)
    setSheet(key as SheetKey)
  })
  const owner = vehicleRef(id)
  usePhotoScene(owner, null)
  useRememberOpened(owner)

  const { data, isLoading } = useDbQuery(['vehicle', id, today], async ({ db, modules }) => {
    const vehicle = await getVehicle(db, id)
    if (!vehicle) return null
    const insurance = await listInsurance(db, id)
    return {
      vehicle,
      accessories: await listItems(db, { module: 'vehicles', parentId: id, includeArchived: true }),
      accessoryCovers: await listCovers(db, 'inventory', 'item'),
      categories: await listCategories(db, 'vehicles'),
      labels: await extraLabelSuggestions(db, 'vehicles', null),
      events: await listEvents(db, id),
      readings: await odometerReadings(db, id),
      places: await listPlaces(db),
      next: await vehicleNext(db, id, today),
      insurance,
      insurancePapers: await papersByTerm(db, modules, insurance),
      insurers: await listInsurers(db),
    }
  })
  const { data: people = [] } = usePeople()
  const { data: links = [] } = useWebLinks(owner)

  const save = useDbMutation(async ({ db }, p: { item?: Partial<ItemInput>; details?: Partial<VehicleDetails> }) => {
    const current = await getVehicle(db, id)
    if (current) await updateVehicle(db, id, p.item ?? {}, { ...current.details, ...p.details })
  })
  const done = useDbMutation(({ db }) => markItemDone(db, id))
  const undoDone = useDbMutation(({ db }, since: string) => markItemPending(db, id, since))
  const setStatus = useDbMutation(({ db }, s: ItemStatus) => setItemStatus(db, id, s))
  const remove = useDbMutation(async ({ db }) => {
    await deleteItem(db, id)
    return deletedAtOf(db, id)
  })
  const undo = useDbMutation(({ db }, deletedAt: string) => restoreItem(db, id, deletedAt))
  const removeTerm = useDbMutation(({ db }, term: string) => deleteInsurance(db, term))
  const undoTerm = useDbMutation(({ db }, p: { id: string; deletedAt: string }) => restoreInsurance(db, p.id, p.deletedAt))

  if (isLoading) return <Skeleton />
  if (!data) {
    return (
      <>
        <TopAppBar title="Vehículo" back />
        <Page>
          <EmptyState icon="directions_car" title="Este vehículo ya no existe" />
        </Page>
      </>
    )
  }

  const { item, details } = data.vehicle
  const vIcon = vehicleIcon(details)
  const title = displayName(item.name, item.createdAt, 'm')
  const unnamed = !item.name.trim()
  const typeLabel = VEHICLE_TYPES.find((t) => t.value === details.vehicleType)?.label ?? 'Vehículo'
  const person = people.find((p) => p.id === item.personId) ?? null
  const close = () => setSheet(null)
  const saveItem = (p: Partial<ItemInput>) => save.mutateAsync({ item: p })
  const saveDetails = (p: Partial<VehicleDetails>) => save.mutateAsync({ details: p })
  const hasPurchase = item.purchaseDate || item.purchasePriceCents != null || item.store
  const [currentTerm] = data.insurance
  // «Renovar» sin nada que renovar es apuntarlo por primera vez.
  const insuranceMode: InsuranceMode = sheet === 'insurance-edit' ? 'edit' : currentTerm ? 'renew' : 'new'
  const insuranceTerm = sheet === 'insurance-edit' ? (data.insurance.find((t) => t.id === termId) ?? null) : (currentTerm ?? null)
  /** El apunte del que salen los kilómetros de la ficha: el más reciente que los trae. */
  const lastReading = data.events.find((e) => e.km != null) ?? null
  const ecoShown = details.ecoLabel && details.ecoLabel !== 'none'

  async function onDelete() {
    close()
    const ok = await confirm({
      title: `Borrar «${title}»`,
      message: 'Se borrará con sus accesorios. Úsalo si lo apuntaste por error; si lo has vendido, mejor cambia su estado.',
      confirmLabel: 'Borrar',
      destructive: true,
    })
    if (!ok) return
    const deletedAt = await remove.mutateAsync(undefined)
    navigate('/vehiculos', { replace: true })
    snackbar(`«${title}» borrado`, deletedAt ? { label: 'Deshacer', onClick: () => undo.mutate(deletedAt) } : undefined)
  }

  async function onDeleteTerm(term: InsuranceTerm) {
    const deletedAt = await removeTerm.mutateAsync(term.id)
    snackbar('Seguro borrado', deletedAt ? { label: 'Deshacer', onClick: () => undoTerm.mutate({ id: term.id, deletedAt }) } : undefined)
  }

  /** Tras apuntar: lo dice y, si es algo con factura, ofrece añadirla (en la página del apunte). */
  function onEventSaved(eventId: string, type: EventType) {
    if (type === 'odometer') return snackbar('Kilómetros apuntados')
    const withPaper = eventTypeInfo(type).fields.includes('cost')
    snackbar(
      `Apuntado: ${eventTypeInfo(type).label}`,
      withPaper ? { label: 'Añadir factura', onClick: () => navigate(`/vehiculos/${id}/apunte/${eventId}?papel=1`) } : undefined,
    )
  }

  const missing: AddDataOption[] = [
    ...(unnamed ? [{ key: 'name', label: 'Nombre', icon: 'edit' as const }] : []),
    ...(!details.plate ? [{ key: 'plate', label: 'Matrícula', icon: 'badge' as const }] : []),
    ...(!details.ecoLabel ? [{ key: 'eco', label: 'Etiqueta ambiental', icon: 'eco' as const }] : []),
    ...(!details.nextItv ? [{ key: 'itv', label: 'Próxima ITV', icon: 'event' as const }] : []),
    ...(!currentTerm ? [{ key: 'insurance', label: 'Seguro', supporting: 'Compañía, lo que cuesta, hasta cuándo y su papel', icon: 'verified_user' as const }] : []),
    ...(details.odometerKm == null ? [{ key: 'km', label: 'Kilómetros', supporting: 'Con la fecha de la lectura', icon: 'speed' as const }] : []),
    ...(!item.brand || !item.model || !details.vin
      ? [{ key: 'data', label: 'Marca, modelo y bastidor', supporting: 'También versión, año y matriculación', icon: 'directions_car' as const }]
      : []),
    ...(!person ? [{ key: 'person', label: 'De quién es', icon: 'person' as const }] : []),
    ...(!hasPurchase ? [{ key: 'purchase', label: 'Compra', supporting: 'Fecha, precio y vendedor', icon: 'shopping_bag' as const }] : []),
    ...(!item.warrantyUntil ? [{ key: 'warranty', label: 'Garantía', icon: 'verified_user' as const }] : []),
    { key: 'papers', label: 'Papel', supporting: 'Permiso de circulación, ficha técnica… o vincular un documento', icon: 'attach_file' },
    { key: 'link', label: 'Enlace web', icon: 'link' },
    { key: 'extra', label: 'Dato propio', supporting: 'Neumáticos, aceite, código de la radio…', icon: 'tune' },
    ...(!item.notes ? [{ key: 'notes', label: 'Notas', icon: 'notes' as const }] : []),
  ]

  return (
    <>
      <TopAppBar title={title} titleOnScroll back actions={<IconButton icon="more_horiz" label="Más opciones" onClick={() => setSheet('menu')} />} />
      <Page withFab>
        <div className="ficha-photo">
          <CoverPicker owner={owner} icon={vIcon} label="Foto" variant="banner" />
        </div>

        <div className="vehicle-id">
          {details.plate ? (
            <button type="button" className="plate plate--hero" onClick={() => setSheet('plate')} aria-label={`Matrícula ${details.plate}. Cambiar`}>
              {details.plate}
            </button>
          ) : (
            <button type="button" className="plate plate--hero plate--empty" onClick={() => setSheet('plate')}>
              Matrícula
            </button>
          )}
          {ecoShown && (
            <button type="button" className="vehicle-id__eco" onClick={() => setSheet('eco')} aria-label={`${ecoLabelName(details.ecoLabel)}. Cambiar`}>
              <EcoBadge label={details.ecoLabel} size={56} decorative />
            </button>
          )}
        </div>

        <button type="button" className={`ficha-name${unnamed ? ' ficha-name--unnamed' : ''}`} onClick={() => setSheet('name')}>
          <h1>{title}</h1>
          <span className="sr-only">Cambiar el nombre</span>
        </button>

        <div className="chip-row ficha-chips">
          <Chip icon={vIcon} onClick={() => setSheet('type')}>
            {typeLabel}
          </Chip>
          {details.ecoLabel === 'none' && (
            <Chip icon="block" onClick={() => setSheet('eco')}>
              Sin etiqueta
            </Chip>
          )}
          {person && (
            <button type="button" className="chip" onClick={() => setSheet('person')} aria-label={`De ${person.name}. Cambiar`}>
              <PersonDot person={person} />
              {person.name}
            </button>
          )}
          {item.status !== 'active' && <Tag tone="warning">{statusLabel(item.status)}</Tag>}
        </div>

        <PendingBanner since={item.pendingSince} onDone={() => done.mutateAsync(undefined)} onUndo={(since) => undoDone.mutateAsync(since)} />

        {details.nextItv && (
          <div className="key-dates key-dates--detail">
            <KeyDate label="Próxima ITV" date={details.nextItv} today={today} onClick={() => setSheet('itv')} />
          </div>
        )}

        <NextBlock next={data.next} vehicleId={id} today={today} />

        <InsuranceBlock
          terms={data.insurance}
          papers={data.insurancePapers}
          today={today}
          onEdit={(term) => {
            setTermId(term)
            setSheet('insurance-edit')
          }}
          onRenew={() => setSheet('renovar')}
        />

        {details.odometerKm != null && (
          <Card>
            <div className="odometer">
              {/* La cifra se toca para corregirla, como cualquier otro dato de la ficha. */}
              <button type="button" className="odometer__reading" onClick={() => setSheet(lastReading ? 'km-fix' : 'km')}>
                <span className="odometer__value tnum">{formatInt(details.odometerKm)} km</span>
                {details.odometerDate && (
                  <span className="odometer__date">
                    el {shortDate(details.odometerDate, today)} · {relativeDays(details.odometerDate, today)}
                  </span>
                )}
                <span className="sr-only">Corregir la última lectura</span>
              </button>
              <Button variant="tonal" onClick={() => setSheet('km')}>
                Nueva lectura
              </Button>
            </div>
            <OdometerTrend readings={data.readings} />
          </Card>
        )}

        <Plate
          label="Datos del vehículo"
          rows={[
            { key: 'brand', label: 'Marca', value: item.brand },
            { key: 'model', label: 'Modelo', value: [item.model, details.trim].filter(Boolean).join(' ') || null, code: true },
            { key: 'vin', label: 'Bastidor', value: details.vin, code: true },
            { key: 'year', label: 'Año', value: details.year ? String(details.year) : null, code: true },
            { key: 'reg', label: 'Matriculación', value: details.registrationDate ? formatDate(details.registrationDate) : null, code: true },
          ]}
          onEdit={() => setSheet('data')}
        />

        <HistoryBlock events={data.events} insured={insuranceCosts(data.insurance).length > 0} vehicleId={id} today={today} />

        <WarrantyCard item={item} today={today} onEdit={() => setSheet('warranty')} />

        {hasPurchase && (
          <Block title="Compra" onEdit={() => setSheet('purchase')}>
            <BlockRows
              rows={[
                ...(item.purchaseDate ? [{ label: 'Fecha', value: formatDate(item.purchaseDate), code: true }] : []),
                ...(item.purchasePriceCents != null ? [{ label: 'Precio', value: formatMoney(item.purchasePriceCents), code: true }] : []),
                ...(item.store ? [{ label: 'Vendedor', value: item.store }] : []),
              ]}
            />
          </Block>
        )}

        <PapersSection owner={owner} kinds={DEFAULT_KINDS} adding={sheet === 'papers'} onAddingChange={(o) => setSheet(o ? 'papers' : null)} />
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

        <section aria-labelledby="acc-title">
          <SectionHeader
            id="acc-title"
            action={
              <Button variant="text" icon="add" onClick={() => add({ kind: 'vehicle-accessory', preset: { parentId: id } })}>
                Añadir
              </Button>
            }
          >
            Accesorios y equipamiento
          </SectionHeader>
          {data.accessories.length === 0 ? (
            <p className="section-note">Casco, intercomunicador, portabicis… con su factura, garantía y número de serie.</p>
          ) : (
            <ListGroup label="Accesorios">
              {data.accessories.map((a) => (
                <ItemRow key={a.id} item={a} categories={data.categories} today={today} cover={data.accessoryCovers.get(a.id)} />
              ))}
            </ListGroup>
          )}
        </section>

        <AddDataButton onClick={() => setSheet('add')} />
      </Page>
      <Fab icon="edit_note" label="Apuntar" onClick={() => {
        setLinkedType(undefined)
        setSheet('apuntar')
      }} />

      <EventSheet
        open={sheet === 'apuntar' || sheet === 'km'}
        onClose={close}
        vehicle={data.vehicle}
        initialType={sheet === 'km' ? 'odometer' : linkedType}
        places={data.places}
        onSaved={onEventSaved}
      />
      <EventSheet
        open={sheet === 'km-fix'}
        onClose={close}
        vehicle={data.vehicle}
        event={lastReading}
        places={data.places}
        onSaved={() => snackbar('Apunte corregido')}
      />

      <AddDataSheet open={sheet === 'add'} onClose={close} options={missing} onPick={(k) => setSheet(k as SheetKey)} />

      <FieldSheet
        open={sheet === 'name'}
        onClose={close}
        title="Nombre"
        fields={[{ key: 'name', label: 'Nombre', supporting: 'Por ejemplo, «Coche» o «Moto de Marta»' }]}
        initial={{ name: item.name }}
        onSave={(v) => saveItem({ name: v.name })}
      />
      <FieldSheet
        open={sheet === 'plate'}
        onClose={close}
        title="Matrícula"
        fields={[{ key: 'plate', label: 'Matrícula', mono: true }]}
        initial={{ plate: details.plate ?? '' }}
        onSave={(v) => saveDetails({ plate: valueOrNull(v.plate) })}
        onRemove={details.plate ? () => saveDetails({ plate: null }) : undefined}
      />
      <FieldSheet
        open={sheet === 'data'}
        onClose={close}
        title="Datos del vehículo"
        fields={[
          { key: 'brand', label: 'Marca' },
          { key: 'model', label: 'Modelo' },
          { key: 'trim', label: 'Versión', supporting: 'Acabado o motor: 1.5 TSI, Sport…' },
          { key: 'vin', label: 'Número de bastidor', mono: true, supporting: 'En el permiso de circulación (casilla E)' },
          { key: 'year', label: 'Año', type: 'number' },
          { key: 'reg', label: 'Matriculación', type: 'date' },
        ]}
        initial={{
          brand: item.brand ?? '',
          model: item.model ?? '',
          trim: details.trim ?? '',
          vin: details.vin ?? '',
          year: details.year ? String(details.year) : '',
          reg: details.registrationDate ?? '',
        }}
        validate={(v): Record<string, string> => {
          const y = v.year.trim()
          return y && !/^\d{4}$/.test(y) ? { year: 'Escribe el año con cuatro cifras' } : {}
        }}
        onSave={(v) =>
          save.mutateAsync({
            item: { brand: valueOrNull(v.brand), model: valueOrNull(v.model) },
            details: { trim: valueOrNull(v.trim), vin: valueOrNull(v.vin), year: v.year.trim() ? Number(v.year) : null, registrationDate: valueOrNull(v.reg) },
          })
        }
      />
      <FieldSheet
        open={sheet === 'itv'}
        onClose={close}
        title="Próxima ITV"
        fields={[{ key: 'date', label: 'Fecha', type: 'date' }]}
        initial={{ date: details.nextItv ?? '' }}
        onSave={(v) => saveDetails({ nextItv: valueOrNull(v.date) })}
        onRemove={details.nextItv ? () => saveDetails({ nextItv: null }) : undefined}
      />
      <InsuranceSheet
        open={sheet === 'insurance' || sheet === 'renovar' || (sheet === 'insurance-edit' && !!insuranceTerm)}
        onClose={close}
        mode={insuranceMode}
        vehicle={data.vehicle}
        term={insuranceTerm}
        insurers={data.insurers}
        today={today}
        onDelete={onDeleteTerm}
      />
      <FieldSheet
        open={sheet === 'purchase'}
        onClose={close}
        title="Compra"
        fields={[
          { key: 'date', label: 'Fecha de compra', type: 'date' },
          { key: 'price', label: 'Precio', type: 'money' },
          { key: 'store', label: 'Vendedor' },
        ]}
        initial={{ date: item.purchaseDate ?? '', price: moneyInput(item.purchasePriceCents), store: item.store ?? '' }}
        onSave={(v) => saveItem({ purchaseDate: valueOrNull(v.date), purchasePriceCents: v.price.trim() ? parseMoney(v.price) : null, store: valueOrNull(v.store) })}
        onRemove={hasPurchase ? () => saveItem({ purchaseDate: null, purchasePriceCents: null, store: null }) : undefined}
      />
      <FieldSheet
        open={sheet === 'warranty'}
        onClose={close}
        title="Garantía"
        fields={[{ key: 'until', label: 'En garantía hasta', type: 'date', shortcuts: warrantyShortcuts(item.purchaseDate) }]}
        initial={{ until: item.warrantyUntil ?? '' }}
        onSave={(v) => saveItem({ warrantyUntil: valueOrNull(v.until) })}
        onRemove={item.warrantyUntil ? () => saveItem({ warrantyUntil: null }) : undefined}
      />
      <FieldSheet
        open={sheet === 'notes'}
        onClose={close}
        title="Notas"
        fields={[{ key: 'notes', label: 'Notas', type: 'textarea' }]}
        initial={{ notes: item.notes ?? '' }}
        onSave={(v) => saveItem({ notes: valueOrNull(v.notes) })}
        onRemove={item.notes ? () => saveItem({ notes: null }) : undefined}
      />
      <ChoiceSheet
        open={sheet === 'type'}
        onClose={close}
        title="Tipo"
        choices={VEHICLE_TYPES.map((t) => ({ value: t.value, label: t.label, icon: vehicleIcon({ vehicleType: t.value }) }))}
        current={details.vehicleType}
        onPick={(v) => (v ? saveDetails({ vehicleType: v as VehicleDetails['vehicleType'] }) : undefined)}
      />
      <EcoSheet open={sheet === 'eco'} onClose={close} current={details.ecoLabel ?? null} onPick={(v) => saveDetails({ ecoLabel: v })} />
      <PersonSheet open={sheet === 'person'} onClose={close} current={item.personId} onPick={(v) => saveItem({ personId: v })} />
      <ExtraSheet open={sheet === 'extra'} onClose={close} initial={item.extra} suggestions={data.labels} onSave={(extra) => saveItem({ extra })} />
      <WebLinkSheet owner={owner} open={sheet === 'link'} onClose={close} />

      <Dialog open={sheet === 'menu'} onClose={close} title={title} sheet>
        <ul className="sheet-list">
          <ListItem leading="sell" headline="Cambiar estado" supporting={`Ahora: ${statusLabel(item.status)}`} onClick={() => setSheet('status')} />
          <ListItem leading="delete" leadingTone="error" headline="Borrar" supporting="Si lo apuntaste por error" onClick={onDelete} />
        </ul>
      </Dialog>

      <Dialog open={sheet === 'status'} onClose={close} title="Estado" sheet>
        <ul className="sheet-list" role="radiogroup" aria-label="Estado">
          {ITEM_STATUSES.map((s) => (
            <ListItem
              key={s.value}
              headline={s.label}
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
