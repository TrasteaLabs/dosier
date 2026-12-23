import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { SendItem } from '../send'
import { useServices } from '../services'
import { useBackHandler } from './back'
import { IconButton } from './components'
import { useLayer } from './layers'
import { useSnackbar } from './Snackbar'
import { useSend } from './useSend'
import { clampView, FIT, TAP_ZOOM, zoomAt, type View } from './zoom'
import './papers.css'

/**
 * Una foto a pantalla completa, para leer un papel sin salir de la app: se acerca con dos dedos o con dos toques
 * seguidos, y ya cerca se arrastra. Se cierra con su cruz, con «atrás» o con Esc.
 */
export function PhotoViewer({ photo, onClose }: { photo: SendItem | null; onClose: () => void }) {
  return photo ? createPortal(<Viewer photo={photo} onClose={onClose} />, document.body) : null
}

/** Dos toques son un doble toque si van seguidos y en el mismo sitio. */
const DOUBLE_MS = 300
const SLOP = 24

function Viewer({ photo, onClose }: { photo: SendItem; onClose: () => void }) {
  const { files } = useServices()
  const snackbar = useSnackbar()
  const send = useSend()
  const layer = useRef<HTMLDivElement>(null)
  const [url, setUrl] = useState<string>()
  useBackHandler(true, onClose)
  useLayer(true, [layer], onClose)

  useEffect(() => {
    let alive = true
    files
      .displayUrl(photo.storagePath, photo.mimeType)
      .then((u) => alive && setUrl(u))
      .catch(() => alive && snackbar('No se pudo abrir la foto'))
    return () => {
      alive = false
    }
  }, [files, photo.storagePath, photo.mimeType, snackbar])

  return (
    <div ref={layer} className="viewer" role="dialog" aria-modal="true" aria-label={photo.title}>
      <div className="viewer__bar">
        <IconButton icon="close" label="Cerrar" onClick={onClose} />
        <h2 className="viewer__title">{photo.title}</h2>
        <IconButton icon="share" label="Enviar" onClick={() => send([{ ...photo }])} />
        <IconButton
          icon="open_in_new"
          label="Abrir con otra app"
          onClick={() => files.open(photo.storagePath, photo.mimeType).catch(() => snackbar('No hay ninguna app para abrir este archivo'))}
        />
      </div>
      <Stage url={url} title={photo.title} />
    </div>
  )
}

function Stage({ url, title }: { url: string | undefined; title: string }) {
  const stage = useRef<HTMLDivElement>(null)
  const img = useRef<HTMLImageElement>(null)
  const view = useRef<View>(FIT)
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const tap = useRef({ at: 0, x: 0, y: 0, moved: false })

  function apply(next: View, smooth = false) {
    const el = stage.current
    const picture = img.current
    if (!el || !picture) return
    view.current = clampView(next, { width: picture.naturalWidth, height: picture.naturalHeight }, { width: el.clientWidth, height: el.clientHeight })
    el.toggleAttribute('data-smooth', smooth)
    const { scale, x, y } = view.current
    picture.style.transform = `translate(${x}px, ${y}px) scale(${scale})`
  }
  /** Un punto de la pantalla, contado desde el centro de la zona. */
  const at = (e: { clientX: number; clientY: number }) => {
    const r = stage.current!.getBoundingClientRect()
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }
  }

  // La rueda del ratón (y el panel táctil): no pasiva, para que no desplace nada más.
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      apply(zoomAt(view.current, at(e), view.current.scale * Math.exp(-e.deltaY / 300)))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const spread = ([a, b]: { x: number; y: number }[]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, size: Math.hypot(a.x - b.x, a.y - b.y) || 1 })

  function onMove(e: React.PointerEvent) {
    const was = fingers.current.get(e.pointerId)
    if (!was) return
    const now = at(e)
    const before = [...fingers.current.values()]
    fingers.current.set(e.pointerId, now)
    if (Math.hypot(now.x - tap.current.x, now.y - tap.current.y) > SLOP) tap.current.moved = true
    if (before.length === 1) {
      if (view.current.scale > 1) apply({ ...view.current, x: view.current.x + now.x - was.x, y: view.current.y + now.y - was.y })
      return
    }
    tap.current.moved = true
    const from = spread(before)
    const to = spread([...fingers.current.values()])
    const zoomed = zoomAt(view.current, from, (view.current.scale * to.size) / from.size)
    apply({ ...zoomed, x: zoomed.x + to.x - from.x, y: zoomed.y + to.y - from.y })
  }

  function onDown(e: React.PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = at(e)
    fingers.current.set(e.pointerId, p)
    if (fingers.current.size > 1) return void (tap.current.moved = true)
    const last = tap.current
    const double = e.timeStamp - last.at < DOUBLE_MS && !last.moved && Math.hypot(p.x - last.x, p.y - last.y) < SLOP
    tap.current = { at: double ? 0 : e.timeStamp, ...p, moved: false }
    if (double) apply(view.current.scale > 1 ? FIT : zoomAt(FIT, p, TAP_ZOOM), true)
  }
  const onUp = (e: React.PointerEvent) => void fingers.current.delete(e.pointerId)

  return (
    <div ref={stage} className="viewer__stage" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      {url && <img ref={img} src={url} alt={title} draggable={false} />}
    </div>
  )
}
