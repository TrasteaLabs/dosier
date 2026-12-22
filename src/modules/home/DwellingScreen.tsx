import { useState } from 'react'
import { formatDate, relativeDays } from '../../core/format'
import { useDbMutation, useDbQuery } from '../../core/services'
import { PapersSection } from '../../core/ui/AttachmentsSection'
import { Button, Card, DataList, DataRow, IconButton, SectionHeader, Skeleton } from '../../core/ui/components'
import { Dialog } from '../../core/ui/Dialog'
import { TextArea, TextField } from '../../core/ui/fields'
import { Icon } from '../../core/ui/symbols/Icon'
import { useRecoverNotice } from '../../core/ui/recover'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { useToday } from '../../core/ui/today'
import { DWELLING_OWNER, getDwelling, saveDwelling, type Dwelling } from './dwelling'

export function DwellingScreen() {
  const today = useToday()
  const { data } = useDbQuery(['dwelling'], ({ db }) => getDwelling(db))
  const save = useDbMutation(({ db }, d: Dwelling) => saveDwelling(db, d))
  const notice = useRecoverNotice()
  const [editing, setEditing] = useState<Dwelling | null>(null)
  const [addingPaper, setAddingPaper] = useState(false)

  if (!data) return <Skeleton />

  return (
    <>
      <TopAppBar title={data.name} titleOnScroll back actions={<IconButton icon="edit" label="Editar" onClick={() => setEditing(data)} />} />
      <Page>
        <div className="item-hero">
          <span className="item-hero__icon" aria-hidden>
            <Icon name="home" size="xl" />
          </span>
          <div className="item-hero__text">
            <h1 className="item-hero__name">{data.name}</h1>
            <p className="data-line">
              Vivienda
              {data.purchaseDate && ` · comprada el ${formatDate(data.purchaseDate)}`}
            </p>
          </div>
        </div>

        <Card>
          <SectionHeader>Datos</SectionHeader>
          <DataList>
            <DataRow label="Comprada">
              {data.purchaseDate ? `${formatDate(data.purchaseDate)} (${relativeDays(data.purchaseDate, today)})` : 'Sin fecha'}
            </DataRow>
          </DataList>
          {data.notes && <p className="notes">{data.notes}</p>}
        </Card>

        <PapersSection owner={DWELLING_OWNER} adding={addingPaper} onAddingChange={setAddingPaper} />
        <div className="add-data">
          <Button variant="tonal" icon="add" onClick={() => setAddingPaper(true)}>
            Añadir papel
          </Button>
        </div>
        <p className="section-note">Escrituras, hipoteca, seguro de casa… o vincula un documento que ya tengas.</p>
      </Page>

      <Dialog
        open={!!editing}
        onClose={() => {
          const was = editing
          setEditing(null)
          if (was && (was.name !== data.name || was.notes !== data.notes || (was.purchaseDate ?? null) !== (data.purchaseDate ?? null))) notice(() => setEditing(was))
        }}
        title="Editar vivienda"
        actions={
          <>
            <Button variant="text" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button
              variant="text"
              onClick={async () => {
                if (editing) await save.mutateAsync(editing)
                setEditing(null)
              }}
            >
              Guardar
            </Button>
          </>
        }
      >
        {editing && (
          <div className="form">
            <TextField label="Nombre" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} autoCapitalize="sentences" />
            <TextField label="Fecha de compra" type="date" value={editing.purchaseDate ?? ''} onChange={(e) => setEditing({ ...editing, purchaseDate: e.target.value || null })} />
            <TextArea label="Notas" value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} autoCapitalize="sentences" />
          </div>
        )}
      </Dialog>
    </>
  )
}
