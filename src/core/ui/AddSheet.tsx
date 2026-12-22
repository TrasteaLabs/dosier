import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Capacitor } from '@capacitor/core'
import { Haptics, NotificationType } from '@capacitor/haptics'
import { titleFromFileName } from '../attachments'
import type { AddKind, QuickFile } from '../modules/types'
import { quickSaveIsPending } from '../pending'
import { useDbMutation, useServices } from '../services'
import type { SharedPayload } from '../share'
import { titleFromUrl } from '../webLinks'
import { Button, SegmentedButton } from './components'
import { TextField } from './fields'
import { canScan, pickPapers, scannerNotReady, type HowToPick, type PickedFile } from './pickers'
import { useRecoverNotice } from './recover'
import { Sheet } from './Sheet'
import { useSnackbar } from './Snackbar'
import { Icon, type IconName } from './symbols/Icon'

/**
 * «Añadir», en un toque (decisión 0015): una sola hoja para todo. Primero qué es (Cosa de casa,
 * Vehículo o Documento, ya elegido según desde dónde se abre); después cómo (foto, galería,
 * archivo, escanear o el nombre). Con eso se guarda: no hay formulario. «Guardar» abre la
 * ficha; «Completar luego» la deja en «Por completar» y sigue donde estaba.
 */

export interface AddOptions {
  /** Qué es, si ya se sabe (id de un AddKind). Si no, el de la pantalla actual. */
  kind?: string
  /** Lo recibido desde «Compartir» de otra app. */
  shared?: SharedPayload
  /** Al guardar, sustituir la pantalla actual por la ficha (p. ej. desde «Compartir»). */
  replace?: boolean
  /** Datos ya sabidos por la pantalla (habitación, vehículo del accesorio…). Solo valen para ese `kind`. */
  preset?: Record<string, string>
  /** Se llama tras guardar, con la ruta de la ficha nueva. */
  onSaved?: (to: string) => void
  /** Lo recibido puede ser de algo que ya está: la hoja lo ofrece, y esto lleva a elegirlo. */
  onExisting?: () => void
}

type Open = (o?: AddOptions) => void
const AddContext = createContext<Open>(() => {})

/** `const add = useAdd(); add({ kind: 'document' })` */
export const useAdd = () => useContext(AddContext)

export function useAddKinds(): AddKind[] {
  const { modules } = useServices()
  return useMemo(() => modules.flatMap((m) => m.addKinds ?? []).sort((a, b) => a.order - b.order), [modules])
}

export function AddProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<AddOptions | null>(null)
  const open = useCallback<Open>((o = {}) => setOptions(o), [])
  return (
    <AddContext.Provider value={open}>
      {children}
      <AddSheet options={options} onClose={() => setOptions(null)} onReopen={setOptions} />
    </AddContext.Provider>
  )
}

const fromPicked = (p: PickedFile): QuickFile => ({ fileName: p.fileName, mimeType: p.mimeType, source: p.source, title: p.defaultTitle })

/** Vista previa de una imagen capturada (las de la cámara y las compartidas son rutas del móvil). */
function previewUrl(f: QuickFile): string | undefined {
  if (!f.mimeType.startsWith('image/')) return undefined
  if (f.source.kind === 'base64') return `data:${f.mimeType};base64,${f.source.data}`
  return Capacitor.isNativePlatform() ? Capacitor.convertFileSrc(f.source.path) : f.source.path
}

const HOW: { id: HowToPick; label: string; icon: IconName }[] = [
  { id: 'camera', label: 'Foto', icon: 'photo_camera' },
  { id: 'gallery', label: 'Galería', icon: 'image' },
  { id: 'file', label: 'Archivo', icon: 'description' },
  { id: 'scan', label: 'Escanear', icon: 'document_scanner' },
]

/** Lo que hay en la hoja, para volver a ponerlo si se cierra sin guardar. */
interface Draft {
  options: AddOptions
  kindId: string | null
  name: string
  captured: QuickFile[]
  url: string | null
  variant: string | null
  started: { files: QuickFile[]; name: string }
}

function AddSheet({ options, onClose, onReopen }: { options: AddOptions | null; onClose: () => void; onReopen: (o: AddOptions) => void }) {
  const kinds = useAddKinds()
  const location = useLocation()
  const navigate = useNavigate()
  const snackbar = useSnackbar()
  const open = options !== null

  const [kindId, setKindId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [captured, setCaptured] = useState<QuickFile[]>([])
  const [url, setUrl] = useState<string | null>(null)
  const [variant, setVariant] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  /** Preparando un archivo ya elegido (una foto HEIC se pasa a JPEG): hasta que llegue no se guarda sin él. */
  const [preparing, setPreparing] = useState(false)
  const notice = useRecoverNotice()
  const recovered = useRef<Draft | null>(null)
  const shown = useRef<AddOptions | null>(null)
  /** Lo que venía ya puesto al abrirla (lo compartido desde otra app sigue en su pantalla: cerrar no lo pierde). */
  const started = useRef<Draft['started']>({ files: [], name: '' })

  /** Si hay algo escrito o capturado, ofrece recuperarlo tal como está ahora. */
  const offer = (from: AddOptions) => {
    const added = (!!name.trim() && name !== started.current.name) || captured.some((c) => !started.current.files.includes(c))
    if (!added) return
    const draft: Draft = { options: { ...from }, kindId, name, captured, url, variant, started: started.current }
    notice(() => {
      recovered.current = draft
      onReopen(draft.options)
    })
  }

  // Al abrir: qué es (el pedido, o el de la pantalla) y lo compartido.
  useEffect(() => {
    const previous = shown.current
    shown.current = options
    if (!options) return
    // Se abre otra vez con la hoja ya abierta: lo que había no se pierde.
    if (previous) offer(previous)
    setPreparing(false)
    const draft = recovered.current
    recovered.current = null
    if (draft?.options === options) {
      setKindId(draft.kindId)
      setVariant(draft.variant)
      setCaptured(draft.captured)
      setUrl(draft.url)
      setName(draft.name)
      started.current = draft.started
      return
    }
    const offered = kinds.filter((k) => !k.onlyWhenAsked)
    const here = offered.find((k) => k.paths.some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`)))
    setKindId(options.kind ?? here?.id ?? offered[0]?.id ?? null)
    setVariant(null)
    const received = (options.shared?.files ?? []).map((f): QuickFile => ({ fileName: f.name, mimeType: f.mimeType, source: { kind: 'path', path: f.path } }))
    setCaptured(received)
    setUrl(options.shared?.url ?? null)
    // Lo compartido se propone con el nombre de su archivo: se ve y se puede cambiar.
    const suggested = received.length ? titleFromFileName(received[0].fileName) : ''
    setName(suggested)
    started.current = { files: received, name: suggested }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir
  }, [options])

  const kind = kinds.find((k) => k.id === kindId) ?? kinds[0]
  // Lo que solo se añade desde su pantalla (un accesorio) no se cambia por otra cosa.
  const tiles = kind?.onlyWhenAsked ? [kind] : kinds.filter((k) => !k.onlyWhenAsked)
  const variantValue = kind?.variant ? (variant ?? kind.variant.options[0].value) : null
  // Todo o nada: si falla un archivo, no queda la ficha a medias (y reintentar no la repite).
  const save = useDbMutation(({ db, files }, later: boolean) =>
    db.transaction((tx) =>
      kind.quickSave(
        { db: tx, files },
        {
          name,
          files: captured,
          url,
          pending: quickSaveIsPending(name, later),
          preset: { ...(kind.id === options?.kind ? options?.preset : undefined), ...(kind.variant && { [kind.variant.key]: variantValue! }) },
        },
      ),
    ),
    null,
  )
  const close = () => {
    // Guardando no se cierra: si falla, lo capturado sigue ahí. Y preparando una foto, tampoco: se quedaría fuera.
    if (busy || preparing) return
    if (options) offer(options)
    onClose()
  }
  const empty = !name.trim() && captured.length === 0 && !url
  const blocked = empty || busy || preparing

  async function capture(how: HowToPick) {
    try {
      const picked = await pickPapers(how, () => {
        setPreparing(true)
        snackbar('Preparando la foto…')
      })
      if (picked.length) setCaptured((c) => [...c, ...picked.map(fromPicked)])
    } catch (e) {
      snackbar(scannerNotReady(e) ?? 'No se pudo abrir el archivo')
    } finally {
      setPreparing(false)
    }
  }

  async function submit(later: boolean) {
    if (blocked || !kind) return
    setBusy(true)
    try {
      const to = await save.mutateAsync(later)
      if (Capacitor.isNativePlatform()) void Haptics.notification({ type: NotificationType.Success }).catch(() => {})
      const o = options
      onClose()
      if (later) {
        // Desde una pantalla de paso (lo recibido de otra app) no se queda en ella.
        if (o?.replace) navigate('/', { replace: true })
        snackbar('Guardado en «Por completar»', { label: 'Abrir', onClick: () => navigate(to) })
      } else navigate(to, { replace: o?.replace })
      o?.onSaved?.(to)
    } catch {
      snackbar('No se pudo guardar')
    } finally {
      setBusy(false)
    }
  }

  if (!kinds.length) return null
  return (
    <Sheet
      open={open}
      onClose={close}
      title="Añadir"
      footer={
        <div className="add-sheet__actions">
          <Button variant="outlined" onClick={() => submit(true)} disabled={blocked}>
            Completar luego
          </Button>
          <Button variant="filled" onClick={() => submit(false)} disabled={blocked}>
            Guardar
          </Button>
        </div>
      }
    >
      <div className="add-sheet">
        <div className="add-sheet__kinds" role="radiogroup" aria-label="Qué es">
          {tiles.map((k) => (
            <button
              key={k.id}
              type="button"
              role="radio"
              aria-checked={k.id === kind?.id}
              className={`add-kind${k.id === kind?.id ? ' add-kind--selected' : ''}`}
              onClick={() => setKindId(k.id)}
            >
              <Icon name={k.icon} size="l" filled={k.id === kind?.id} />
              <span>{k.label}</span>
            </button>
          ))}
        </div>

        {kind?.variant && <SegmentedButton label={kind.variant.label} options={kind.variant.options} value={variantValue!} onChange={setVariant} />}

        {(captured.length > 0 || url) && (
          <ul className="add-sheet__captured" aria-label="Lo que se va a guardar">
            {captured.map((f, i) => {
              const src = previewUrl(f)
              return (
                <li key={i} className="captured">
                  {src ? <img src={src} alt="" className="captured__thumb" /> : <Icon name="description" size="l" className="captured__icon" />}
                  <span className="captured__name">{f.fileName}</span>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Quitar ${f.fileName}`}
                    onClick={() => setCaptured((c) => c.filter((_, j) => j !== i))}
                  >
                    <Icon name="close" size="m" />
                  </button>
                </li>
              )
            })}
            {url && (
              <li className="captured">
                <Icon name="link" size="l" className="captured__icon" />
                <span className="captured__name">{titleFromUrl(url)}</span>
                <button type="button" className="icon-btn" aria-label="Quitar el enlace" onClick={() => setUrl(null)}>
                  <Icon name="close" size="m" />
                </button>
              </li>
            )}
          </ul>
        )}

        <div className="add-sheet__how">
          {HOW.filter((h) => h.id !== 'scan' || canScan()).map((h) => (
            <button key={h.id} type="button" className="add-how" onClick={() => capture(h.id)}>
              <Icon name={h.icon} size="l" />
              <span>{h.label}</span>
            </button>
          ))}
        </div>

        {options?.onExisting && (
          <Button
            variant="outlined"
            icon="attach_file"
            onClick={() => {
              if (busy || preparing) return
              close()
              options.onExisting?.()
            }}
          >
            Añadirlo a algo que ya tienes
          </Button>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            void submit(false)
          }}
        >
          <TextField
            label="Nombre"
            supporting="Opcional: con una foto basta. Lo demás, cuando quieras."
            value={name}
            onChange={(e) => setName(e.target.value)}
            enterKeyHint="done"
          />
        </form>
      </div>
    </Sheet>
  )
}
