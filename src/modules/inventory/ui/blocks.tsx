import { useEffect, useState, type ReactNode } from 'react'
import { useDbMutation, useDbQuery } from '../../../core/services'
import { createPerson, listPeople, type Person } from '../../../core/people'
import { Button, IconButton, ListItem, SectionHeader } from '../../../core/ui/components'
import { ChoiceSheet, copyText, useLongPress } from '../../../core/ui/editSheets'
import { TextField } from '../../../core/ui/fields'
import { useRecoverable } from '../../../core/ui/recover'
import { Sheet } from '../../../core/ui/Sheet'
import { useSnackbar } from '../../../core/ui/Snackbar'
import type { IconName } from '../../../core/ui/symbols/Icon'
import type { ExtraField } from '../repo'

/**
 * Piezas de la ficha de una cosa o un vehículo (encargo 002): la placa de datos, los bloques
 * que solo existen si tienen algo y la hoja «Añadir dato» con los que faltan. Cada bloque se
 * edita en su sitio, en una hoja pequeña.
 */

export interface PlateRow {
  key: string
  label: string
  value: string | null | undefined
  /** Cifras y letras de un código (modelo, número de serie, matrícula): monoespaciadas y tabulares. */
  code?: boolean
}

function EditableValue({ row, onEdit }: { row: Omit<PlateRow, 'key'>; onEdit: () => void }) {
  const snackbar = useSnackbar()
  const press = useLongPress(async () => {
    snackbar((await copyText(row.value!)) ? `${row.label}: copiado` : 'No se pudo copiar')
  })
  const { wasLong, ...handlers } = press
  return (
    <button
      type="button"
      className={`data-plate__value${row.code ? ' data-plate__value--code' : ''}`}
      aria-label={`${row.label}: ${row.value}. Toca para cambiarlo; mantén pulsado para copiarlo.`}
      {...handlers}
      onClick={() => {
        if (!wasLong()) onEdit()
      }}
    >
      {row.value}
    </button>
  )
}

/**
 * La placa de datos, como la placa de características de un aparato: etiquetas pequeñas y
 * valores alineados, en cifras tabulares. Mantener pulsado un dato lo copia.
 */
export function Plate({ rows, onEdit, label = 'Placa de datos' }: { rows: PlateRow[]; onEdit: (key: string) => void; label?: string }) {
  const shown = rows.filter((r) => r.value)
  if (!shown.length) return null
  return (
    <section className="data-plate" aria-label={label}>
      <dl className="data-plate__rows">
        {shown.map((r) => (
          <div key={r.key} className="data-plate__row">
            <dt className="data-plate__label">{r.label}</dt>
            <dd>
              <EditableValue row={r} onEdit={() => onEdit(r.key)} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Un bloque de la ficha con su título y «Cambiar». */
export function Block({ title, onEdit, children, editLabel }: { title: string; onEdit?: () => void; children: ReactNode; editLabel?: string }) {
  return (
    <section className="block" aria-label={title}>
      <SectionHeader action={onEdit ? <IconButton icon="edit" label={editLabel ?? `Cambiar ${title.toLowerCase()}`} onClick={onEdit} /> : undefined}>
        {title}
      </SectionHeader>
      {children}
    </section>
  )
}

/**
 * Filas «etiqueta: valor» de un bloque (compra, datos propios). Con `onEdit`, cada valor funciona como los de la placa:
 * se toca para cambiarlo y se mantiene pulsado para copiarlo.
 */
export function BlockRows({ rows, onEdit }: { rows: { label: string; value: string; code?: boolean }[]; onEdit?: () => void }) {
  return (
    <dl className={onEdit ? 'block-rows block-rows--editable' : 'block-rows'}>
      {rows.map((r, i) => (
        <div key={i} className="block-rows__row">
          <dt>{r.label}</dt>
          <dd className={r.code ? 'tnum' : undefined}>{onEdit && r.value ? <EditableValue row={r} onEdit={onEdit} /> : r.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export interface AddDataOption {
  key: string
  label: string
  supporting?: string
  icon: IconName
}

/** «Añadir dato»: la hoja con los bloques que aún no tiene la ficha. */
export function AddDataSheet({ open, onClose, options, onPick }: { open: boolean; onClose: () => void; options: AddDataOption[]; onPick: (key: string) => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Añadir dato">
      <ul className="sheet-list">
        {options.map((o) => (
          <ListItem
            key={o.key}
            leading={o.icon}
            leadingTone="primary"
            headline={o.label}
            supporting={o.supporting}
            onClick={() => {
              onClose()
              onPick(o.key)
            }}
          />
        ))}
      </ul>
    </Sheet>
  )
}

/** Botón que abre «Añadir dato». */
export function AddDataButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="add-data">
      <Button variant="tonal" icon="add" onClick={onClick}>
        Añadir dato
      </Button>
    </div>
  )
}

/** Datos propios: pares «etiqueta: valor» que pone el usuario (capacidad, color, talla…). */
export function ExtraSheet(props: {
  open: boolean
  onClose: () => void
  initial: ExtraField[]
  suggestions: string[]
  note?: string
  onSave: (extra: ExtraField[]) => Promise<void>
}) {
  const { view, close, finish } = useRecoverable(props)
  const { open, initial, suggestions, onSave, note = 'Lo que quieras apuntar: capacidad, color, potencia, talla…' } = view
  const [rows, setRows] = useState<ExtraField[]>(initial)
  const [checked, setChecked] = useState(false)
  const initialKey = JSON.stringify(initial)
  useEffect(() => {
    if (!props.open) return
    const start = JSON.parse(initialKey) as ExtraField[]
    setRows(start.length ? start : [{ label: '', value: '' }])
    setChecked(false)
  }, [props.open, initialKey])
  const dirty = JSON.stringify(rows.filter((r) => r.label.trim() || r.value.trim())) !== initialKey
  const set = (i: number, patch: Partial<ExtraField>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  // Un valor sin nombre no se puede guardar: se señala y la hoja no se cierra.
  const nameless = (r: ExtraField) => !r.label.trim() && !!r.value.trim()

  async function save() {
    setChecked(true)
    if (rows.some(nameless)) return
    try {
      await onSave(rows)
      finish()
    } catch {
      // El aviso lo da la propia escritura (useDbMutation); la hoja sigue abierta con lo escrito.
    }
  }
  return (
    <Sheet
      open={open}
      onClose={() => close(dirty, () => setRows(rows))}
      title="Datos propios"
      footer={
        <div className="add-sheet__actions">
          <Button variant="text" icon="add" onClick={() => setRows((r) => [...r, { label: '', value: '' }])} className="edit-sheet__remove">
            Otro dato
          </Button>
          <Button variant="filled" onClick={save}>
            Guardar
          </Button>
        </div>
      }
    >
      <div className="form">
        <p className="section-note">{note}</p>
        {rows.map((r, i) => (
          <div key={i} className="extra-row">
            <TextField label="Dato" value={r.label} suggestions={suggestions} error={checked && nameless(r) ? 'Ponle un nombre' : undefined} onChange={(e) => set(i, { label: e.target.value })} />
            <TextField label="Valor" value={r.value} onChange={(e) => set(i, { value: e.target.value })} />
            <IconButton icon="delete" label={`Quitar ${r.label || 'este dato'}`} onClick={() => setRows((x) => x.filter((_, j) => j !== i))} />
          </div>
        ))}
      </div>
    </Sheet>
  )
}

export function usePeople() {
  return useDbQuery(['people'], ({ db }) => listPeople(db))
}

export const PersonDot = ({ person }: { person: Pick<Person, 'name' | 'color'> }) => (
  <span className={`person-avatar person-avatar--small tag-color--${person.color}`} aria-hidden>
    {person.name.charAt(0).toUpperCase()}
  </span>
)

/** «De quién es»: elegir una persona (o nadie en concreto). */
export function PersonSheet({ open, onClose, current, onPick }: { open: boolean; onClose: () => void; current: string | null; onPick: (id: string | null) => Promise<void> }) {
  const { data: people = [] } = usePeople()
  const create = useDbMutation(({ db }, name: string) => createPerson(db, name))
  return (
    <ChoiceSheet
      open={open}
      onClose={onClose}
      title="De quién es"
      choices={people.map((p) => ({ value: p.id, label: p.name, leading: <PersonDot person={p} /> }))}
      current={current}
      onPick={onPick}
      noneLabel="De nadie en concreto"
      create={{ label: 'Nueva persona', field: 'Nombre', onCreate: create.mutateAsync }}
    />
  )
}
