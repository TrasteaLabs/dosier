import { useEffect, useMemo, useState } from 'react'
import { Button, Chip, SegmentedButton } from '../../../core/ui/components'
import { TextField } from '../../../core/ui/fields'
import { useRecoverable } from '../../../core/ui/recover'
import { Sheet } from '../../../core/ui/Sheet'
import { horizontal, placedOn, placeShape, roomsOf, usualWall, type Align } from './geometry'
import { issuesOf } from './issues'
import { usePlanChange } from './planChange'
import { PlanStage } from './PlanStage'
import { SIDES, type Side } from './types'
import { centimeters, parseCentimeters } from './units'
import type { PlanData } from './usePlan'
import { SIDE_NAME } from './view'
import { neighborsAt, wallsOf } from './walls'

interface Draft {
  neighborId: string | null
  side: Side | null
  align: Align
  turned: boolean
  more: boolean
  wall: string
  shift: string
}
const BLANK: Draft = { neighborId: null, side: null, align: 'start', turned: false, more: false, wall: '', shift: '' }

/** «Colocar»: a qué estancia va pegada, por qué lado y a qué altura. Sin teclado, y viendo cómo queda antes de guardar. */
export function PlaceSheet(props: { open: boolean; onClose: () => void; data: PlanData; shapeId: string | null }) {
  const { view, close, finish } = useRecoverable(props)
  const { open, data, shapeId } = view
  const { plan, nameOf } = data
  const [draft, setDraft] = useState<Draft>(BLANK)
  const [busy, setBusy] = useState(false)
  const change = usePlanChange()
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }))

  useEffect(() => {
    if (props.open) setDraft(BLANK)
  }, [props.open, props.shapeId])

  const shape = plan.shapes.find((s) => s.id === shapeId)
  // Lo que ya está puesto, sin ella: al recolocar no estorba.
  const others = useMemo(() => (shape ? { ...plan, shapes: plan.shapes.filter((s) => s.id !== shape.id) } : plan), [plan, shape])
  const placed = shape ? placedOn(others.shapes, shape.floorId) : []
  const neighbor = placed.find((s) => s.id === draft.neighborId)
  const walls = useMemo(() => (shape ? wallsOf(placedOn(others.shapes, shape.floorId)) : []), [others, shape])
  if (!shape) return null

  const name = nameOf(shape)
  const wall = neighbor ? usualWall(neighbor, shape) : 0
  const wallMm = draft.wall.trim() ? parseCentimeters(draft.wall) : wall
  const shiftMm = draft.shift.trim() ? parseCentimeters(draft.shift) : 0
  const bad = { wall: wallMm === null || wallMm < 0 || wallMm > 2000, shift: shiftMm === null || Math.abs(shiftMm) > 100_000 }
  const placement =
    neighbor && draft.side && !bad.wall && !bad.shift
      ? { neighborId: neighbor.id, side: draft.side, align: draft.align, turned: draft.turned, wall: wallMm!, shift: shiftMm! }
      : null
  const preview = placement ? placeShape(plan, shape.id, placement) : others
  const clash = placement ? issuesOf(preview, nameOf).filter((i) => i.key.startsWith('overlap:') && i.key.includes(shape.id)) : []
  const rooms = roomsOf(placed, shape.floorId)
  const flat = draft.side ? horizontal(draft.side) : true

  async function save() {
    if (!placement || !shape) return
    setBusy(true)
    try {
      await change((p) => placeShape(p, shape.id, placement), `${name}, en su sitio`)
      finish()
    } catch {
      // El aviso ya lo da la escritura.
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={() => !busy && close(!!draft.side, () => setDraft(draft))}
      title={`Colocar ${name}`}
      footer={
        <div className="add-sheet__actions">
          <Button disabled={!placement || busy} onClick={() => void save()}>
            Guardar
          </Button>
        </div>
      }
    >
      <div className="form">
        <p className="section-note" aria-live="polite">
          {!neighbor ? '¿Junto a cuál va? Tócala en el dibujo o en la lista.' : !draft.side ? `¿Por qué lado de ${nameOf(neighbor)}?` : (clash[0]?.text ?? 'Así queda.')}
        </p>
        <PlanStage
          plan={preview}
          floorId={shape.floorId}
          nameOf={nameOf}
          label={placement ? `${name}, ${SIDE_NAME[placement.side].toLowerCase()} de ${nameOf(neighbor!)}` : 'Lo que ya está colocado'}
          picked={placement ? shape.id : draft.neighborId}
          small
          onPick={(id) => id !== shape.id && set({ neighborId: id, side: null, wall: '' })}
        />
        <div className="chip-row" role="group" aria-label="Junto a">
          {rooms.map(({ key, shapes }) =>
            shapes.map((s, i) => (
              <Chip key={`${key}:${s.id}`} selected={s.id === draft.neighborId} onClick={() => set({ neighborId: s.id, side: null, wall: '' })}>
                {shapes.length > 1 ? `${nameOf(s)}, tramo ${i + 1}` : nameOf(s)}
              </Chip>
            )),
          )}
        </div>
        {neighbor && (
          <div className="plan-sides" role="group" aria-label={`Lado de ${nameOf(neighbor)}`}>
            {SIDES.map((side) => {
              const next = neighborsAt(walls, neighbor.id, side).map((id) => nameOf(plan.shapes.find((s) => s.id === id)!))
              return (
                <button
                  key={side}
                  type="button"
                  className={`plan-side plan-side--${side}${draft.side === side ? ' plan-side--picked' : ''}`}
                  aria-pressed={draft.side === side}
                  onClick={() => set({ side })}
                >
                  <strong>{SIDE_NAME[side]}</strong>
                  <span>{next.length ? next[0] + (next.length > 1 ? ` y ${next.length - 1} más` : '') : 'Libre'}</span>
                </button>
              )
            })}
            <span className="plan-sides__center" aria-hidden>
              {nameOf(neighbor)}
            </span>
          </div>
        )}
        {neighbor && draft.side && (
          <>
            <SegmentedButton<Align>
              label="A qué altura de esa pared"
              value={draft.align}
              onChange={(align) => set({ align })}
              options={[
                { value: 'start', label: flat ? 'Izquierda' : 'Arriba' },
                { value: 'center', label: 'Centro' },
                { value: 'end', label: flat ? 'Derecha' : 'Abajo' },
              ]}
            />
            <div className="plan-actions">
              <Button variant="tonal" icon="rotate_90_degrees_cw" aria-pressed={draft.turned} onClick={() => set({ turned: !draft.turned })}>
                {draft.turned ? 'Dejarla como estaba' : 'Girarla'}
              </Button>
              {!draft.more && (
                <Button variant="text" onClick={() => set({ more: true })}>
                  Más
                </Button>
              )}
            </div>
            {draft.more && (
              <div className="plan-pair">
                <TextField
                  label="Grueso del muro"
                  suffix="cm"
                  inputMode="decimal"
                  value={draft.wall}
                  placeholder={centimeters(wall)}
                  error={bad.wall ? 'Entre 0 y 200' : undefined}
                  onChange={(e) => set({ wall: e.target.value })}
                />
                <TextField
                  label={flat ? 'Hacia la derecha' : 'Hacia abajo'}
                  suffix="cm"
                  value={draft.shift}
                  placeholder="0"
                  supporting={`Con un menos delante, hacia ${flat ? 'la izquierda' : 'arriba'}.`}
                  error={bad.shift ? 'Escribe centímetros' : undefined}
                  onChange={(e) => set({ shift: e.target.value })}
                />
              </div>
            )}
          </>
        )}
      </div>
    </Sheet>
  )
}
