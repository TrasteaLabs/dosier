import { useState } from 'react'
import { formatDate, relativeDays } from '../../core/format'
import { useDbMutation, useDbQuery } from '../../core/services'
import { PapersSection } from '../../core/ui/AttachmentsSection'
import { Skeleton } from '../../core/ui/components'
import { FieldSheet, valueOrNull } from '../../core/ui/editSheets'
import { Icon } from '../../core/ui/symbols/Icon'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { useToday } from '../../core/ui/today'
import { AddDataButton, AddDataSheet, Block, Plate, type AddDataOption } from '../inventory/ui/blocks'
import { DWELLING_OWNER, getDwelling, saveDwelling, type Dwelling } from './dwelling'

type SheetKey = 'add' | 'name' | 'purchase' | 'notes' | 'papers'

/** «Mi casa»: la vivienda en sí, con las mismas piezas que las demás fichas. Cada dato se edita en su sitio. */
export function DwellingScreen() {
  const today = useToday()
  const { data } = useDbQuery(['dwelling'], ({ db }) => getDwelling(db))
  const patch = useDbMutation(async ({ db }, p: Partial<Dwelling>) => saveDwelling(db, { ...(await getDwelling(db)), ...p }))
  const [sheet, setSheet] = useState<SheetKey | null>(null)
  const close = () => setSheet(null)

  if (!data) return <Skeleton />

  const missing: AddDataOption[] = [
    { key: 'papers', label: 'Papel', supporting: 'Escrituras, hipoteca, seguro de casa… o vincular un documento', icon: 'attach_file' },
    ...(!data.purchaseDate ? [{ key: 'purchase', label: 'Compra', supporting: 'Cuándo la compraste', icon: 'event' as const }] : []),
    ...(!data.notes ? [{ key: 'notes', label: 'Notas', icon: 'notes' as const }] : []),
  ]

  return (
    <>
      <TopAppBar title={data.name} titleOnScroll back />
      <Page>
        <div className="item-hero">
          <span className="item-hero__icon" aria-hidden>
            <Icon name="home" size="xl" />
          </span>
          <button type="button" className="ficha-name" onClick={() => setSheet('name')}>
            <h1>{data.name}</h1>
            <span className="sr-only">Cambiar el nombre</span>
          </button>
        </div>

        <Plate
          label="Datos de la vivienda"
          rows={[
            { key: 'purchase', label: 'Comprada', value: data.purchaseDate ? `${formatDate(data.purchaseDate)} · ${relativeDays(data.purchaseDate, today)}` : null, code: true },
          ]}
          onEdit={() => setSheet('purchase')}
        />

        <PapersSection owner={DWELLING_OWNER} adding={sheet === 'papers'} onAddingChange={(o) => setSheet(o ? 'papers' : null)} />

        {data.notes && (
          <Block title="Notas" onEdit={() => setSheet('notes')}>
            <p className="notes">{data.notes}</p>
          </Block>
        )}

        <AddDataButton onClick={() => setSheet('add')} />
      </Page>

      <AddDataSheet open={sheet === 'add'} onClose={close} options={missing} onPick={(k) => setSheet(k as SheetKey)} />
      <FieldSheet
        open={sheet === 'name'}
        onClose={close}
        title="Nombre"
        fields={[{ key: 'name', label: 'Nombre', supporting: 'Por ejemplo, «Mi casa» o «El piso del centro»' }]}
        initial={{ name: data.name }}
        onSave={(v) => patch.mutateAsync({ name: v.name })}
      />
      <FieldSheet
        open={sheet === 'purchase'}
        onClose={close}
        title="Compra"
        fields={[{ key: 'date', label: 'Fecha de compra', type: 'date' }]}
        initial={{ date: data.purchaseDate ?? '' }}
        onSave={(v) => patch.mutateAsync({ purchaseDate: valueOrNull(v.date) })}
        onRemove={data.purchaseDate ? () => patch.mutateAsync({ purchaseDate: null }) : undefined}
      />
      <FieldSheet
        open={sheet === 'notes'}
        onClose={close}
        title="Notas"
        fields={[{ key: 'notes', label: 'Notas', type: 'textarea' }]}
        initial={{ notes: data.notes }}
        onSave={(v) => patch.mutateAsync({ notes: v.notes })}
        onRemove={data.notes ? () => patch.mutateAsync({ notes: '' }) : undefined}
      />
    </>
  )
}
