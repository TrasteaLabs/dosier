import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { parseMoney } from '../format'
import { Button, Chip, ListItem } from './components'
import { TextArea, TextField } from './fields'
import { useRecoverable } from './recover'
import { normalizeText } from '../util'
import { Sheet } from './Sheet'
import { Icon, type IconName } from './symbols/Icon'

/**
 * Hojas pequeñas para editar un bloque de una ficha en su sitio (encargo 002: el formulario
 * largo desaparece). Cada bloque abre la suya con solo sus campos.
 */

export type FieldSpec =
  | { key: string; label: string; type?: 'text'; suggestions?: string[]; supporting?: string; mono?: boolean }
  | { key: string; label: string; type: 'date'; supporting?: string; shortcuts?: { label: string; value: string }[] }
  | { key: string; label: string; type: 'money'; supporting?: string }
  | { key: string; label: string; type: 'number'; suffix?: string; supporting?: string }
  | { key: string; label: string; type: 'textarea'; supporting?: string }

export type FieldValues = Record<string, string>

/** Hoja con unos campos y «Guardar». Los valores van y vienen como texto; `money` se comprueba. */
export function FieldSheet(props: {
  open: boolean
  onClose: () => void
  title: string
  fields: FieldSpec[]
  initial: FieldValues
  onSave: (values: FieldValues) => Promise<void>
  /** Quitar el bloque entero (vacía sus campos). */
  onRemove?: () => Promise<void>
  removeLabel?: string
  footerNote?: ReactNode
  /** Comprobaciones propias: campo → error. */
  validate?: (values: FieldValues) => Record<string, string>
}) {
  const { view, close, finish } = useRecoverable(props)
  const { open, title, fields, initial, onSave, onRemove, removeLabel = 'Quitar', footerNote, validate } = view
  const [values, setValues] = useState<FieldValues>(initial)
  const dirty = fields.some((f) => (values[f.key] ?? '') !== (initial[f.key] ?? ''))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const first = useRef<HTMLFormElement>(null)
  const initialKey = JSON.stringify(initial)

  useEffect(() => {
    if (!props.open) return
    setValues(JSON.parse(initialKey))
    setErrors({})
  }, [props.open, initialKey])

  async function save() {
    const next: Record<string, string> = {}
    for (const f of fields) {
      const v = values[f.key]?.trim() ?? ''
      if (f.type === 'money' && v && parseMoney(v) === null) next[f.key] = 'Escribe un importe, por ejemplo 549,90'
      if (f.type === 'number' && v && !/^\d+$/.test(v.replace(/\./g, ''))) next[f.key] = 'Escribe solo cifras'
    }
    Object.assign(next, validate?.(values) ?? {})
    setErrors(next)
    if (Object.keys(next).length) return
    setBusy(true)
    try {
      await onSave(values)
      finish()
    } catch {
      // El aviso lo da la propia escritura (useDbMutation); la hoja sigue abierta con lo escrito.
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={() => !busy && close(dirty, () => setValues(values))}
      title={title}
      footer={
        <div className="add-sheet__actions">
          {onRemove && (
            <Button
              variant="text"
              className="btn--text-danger edit-sheet__remove"
              onClick={async () => {
                await onRemove()
                finish()
              }}
            >
              {removeLabel}
            </Button>
          )}
          <Button variant="filled" onClick={save} disabled={busy}>
            Guardar
          </Button>
        </div>
      }
    >
      <form
        ref={first}
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        {fields.map((f) => {
          const common = {
            label: f.label,
            value: values[f.key] ?? '',
            error: errors[f.key],
            supporting: f.supporting,
          }
          const set = (v: string) => setValues((s) => ({ ...s, [f.key]: v }))
          if (f.type === 'textarea') return <TextArea key={f.key} {...common} onChange={(e) => set(e.target.value)} />
          if (f.type === 'date')
            return (
              <Fragment key={f.key}>
                <TextField {...common} type="date" onChange={(e) => set(e.target.value)} />
                {!!f.shortcuts?.length && (
                  <div className="chip-row" role="group" aria-label={`Atajos de «${f.label}»`}>
                    {f.shortcuts.map((s) => (
                      <Chip key={s.label} selected={values[f.key] === s.value} onClick={() => set(s.value)}>
                        {s.label}
                      </Chip>
                    ))}
                  </div>
                )}
              </Fragment>
            )
          if (f.type === 'money')
            return <TextField key={f.key} {...common} inputMode="decimal" suffix="€" onChange={(e) => set(e.target.value)} />
          if (f.type === 'number')
            return <TextField key={f.key} {...common} inputMode="numeric" suffix={f.suffix} onChange={(e) => set(e.target.value)} />
          return (
            <TextField
              key={f.key}
              {...common}
              suggestions={f.suggestions}
              className={f.mono ? 'mono' : undefined}
              onChange={(e) => set(e.target.value)}
            />
          )
        })}
        {/* Enter en el último campo guarda. */}
        <button type="submit" hidden />
        {footerNote}
      </form>
    </Sheet>
  )
}

export interface Choice {
  value: string
  label: string
  supporting?: string
  icon?: IconName
  leading?: ReactNode
}

/** Hoja para elegir una opción (habitación, categoría, persona): al tocarla se guarda. */
export function ChoiceSheet({
  open,
  onClose,
  title,
  choices,
  current,
  onPick,
  noneLabel,
  create,
  footer,
}: {
  open: boolean
  onClose: () => void
  title: string
  choices: Choice[]
  current: string | null
  onPick: (value: string | null) => Promise<void> | void
  /** Si se puede dejar sin nada: el texto de esa opción. */
  noneLabel?: string
  /** Lo que falta en la lista se crea aquí mismo y queda elegido. */
  create?: { label: string; field: string; onCreate: (name: string) => Promise<string> }
  footer?: ReactNode
}) {
  /** El nombre de lo nuevo, mientras se escribe; null con la lista a la vista. */
  const [naming, setNaming] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const name = naming?.trim() ?? ''

  function close() {
    if (busy) return
    setNaming(null)
    onClose()
  }

  async function pick(value: string | null) {
    setNaming(null)
    onClose()
    if (value !== current) await onPick(value)
  }

  async function add() {
    if (!name || !create || busy) return
    // Si ya hay una con ese nombre, es esa: no se hacen dos.
    const same = choices.find((c) => normalizeText(c.label) === normalizeText(name))
    if (same) return void pick(same.value)
    setBusy(true)
    try {
      const id = await create.onCreate(name)
      await pick(id)
    } catch {
      // El aviso ya lo da quien guarda; lo escrito sigue aquí.
    } finally {
      setBusy(false)
    }
  }

  if (create && naming !== null) {
    return (
      <Sheet
        open={open}
        onClose={close}
        title={create.label}
        footer={
          <div className="sheet-actions">
            <Button variant="text" onClick={() => setNaming(null)}>
              Volver a la lista
            </Button>
            <Button variant="filled" disabled={!name} onClick={() => void add()}>
              Crear
            </Button>
          </div>
        }
      >
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            void add()
          }}
        >
          <TextField autoFocus label={create.field} value={naming} onChange={(e) => setNaming(e.target.value)} />
        </form>
      </Sheet>
    )
  }

  return (
    <Sheet open={open} onClose={close} title={title}>
      <ul className="sheet-list">
        {choices.map((c) => (
          <ListItem
            key={c.value}
            leading={c.leading ?? c.icon}
            headline={c.label}
            supporting={c.supporting}
            trailing={c.value === current ? <Icon name="check" size="l" label="Elegida" /> : undefined}
            onClick={() => pick(c.value)}
          />
        ))}
        {noneLabel && (
          <ListItem
            leading="block"
            leadingTone="neutral"
            headline={noneLabel}
            trailing={current === null ? <Icon name="check" size="l" label="Elegida" /> : undefined}
            onClick={() => pick(null)}
          />
        )}
        {create && <ListItem leading="add" leadingTone="primary" headline={create.label} onClick={() => setNaming('')} />}
      </ul>
      {footer}
    </Sheet>
  )
}

/** Texto limpio de un campo, o null si está vacío. */
export const valueOrNull = (v: string | undefined) => (v?.trim() ? v.trim() : null)

/** Mantener pulsado (medio segundo) hace otra cosa que tocar: en la placa, copiar el dato. */
export function useLongPress(onLong: () => void, ms = 500) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const fired = useRef(false)
  const start = () => {
    fired.current = false
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      fired.current = true
      onLong()
    }, ms)
  }
  const cancel = () => clearTimeout(timer.current)
  return {
    onPointerDown: start,
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    /** true si el toque que acaba de terminar fue largo (para no abrir además la hoja). */
    wasLong: () => fired.current,
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
