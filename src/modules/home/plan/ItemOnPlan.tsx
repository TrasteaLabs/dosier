import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Icon } from '../../../core/ui/symbols/Icon'
import { useThingActions } from './thingActions'
import { ThingRoomSheet } from './thingSheets'
import { isPlaced } from './types'
import { usePlan, type PlanData } from './usePlan'

/** «En el plano», en la ficha de una cosa de casa: dónde está puesta o ponerla. Sin plano no sale. */
export function ItemOnPlan({ itemId }: { itemId: string }) {
  const data = usePlan()
  return data?.plan.shapes.some(isPlaced) ? <OnPlan data={data} itemId={itemId} /> : null
}

function OnPlan({ data, itemId }: { data: PlanData; itemId: string }) {
  const { plan, items, locations, nameOf } = data
  const navigate = useNavigate()
  const actions = useThingActions(data)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const item = items.find((i) => i.id === itemId)
  if (!item) return null

  const thing = plan.things.find((t) => t.itemId === itemId)
  const at = plan.shapes.find((s) => s.id === thing?.shapeId)
  if (at && isPlaced(at))
    return (
      <Link to={`/hogar/plano?cosa=${itemId}`} className="dwelling-link">
        <Icon name="square_foot" size="m" />
        <span className="dwelling-link__text">
          <strong>Ver en el plano</strong>
          <span>Está en {nameOf(at)}</span>
        </span>
        <Icon name="chevron_right" size="s" />
      </Link>
    )

  const room = locations.find((l) => l.id === item.locationId && l.kind !== 'whole_home')
  const own = room && plan.shapes.find((s) => s.locationId === room.id && isPlaced(s))
  async function put(shapeId: string) {
    if (busy) return
    setBusy(true)
    try {
      await actions.add(shapeId, { itemId })
      navigate(`/hogar/plano?cosa=${itemId}`)
    } catch {
      // El aviso ya lo da la escritura.
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button type="button" className="dwelling-link" disabled={busy} onClick={() => (own ? void put(own.id) : setAsking(true))}>
        <Icon name="location_on" size="m" />
        <span className="dwelling-link__text">
          <strong>Marcar dónde está</strong>
          <span>{own ? `En el plano de la casa, en ${nameOf(own)}` : 'En el plano de la casa'}</span>
        </span>
        <Icon name="chevron_right" size="s" />
      </button>
      <ThingRoomSheet open={asking} onClose={() => setAsking(false)} data={data} title="Dónde está" shapeId={null} onPick={(id) => void put(id)} />
    </>
  )
}
