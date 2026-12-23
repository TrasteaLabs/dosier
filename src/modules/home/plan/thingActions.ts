import type { Db } from '../../../core/db/types'
import { displayName } from '../../../core/format'
import { useDbMutation } from '../../../core/services'
import { useConfirm } from '../../../core/ui/Dialog'
import { useSnackbar } from '../../../core/ui/Snackbar'
import { updateItem } from '../../inventory/repo'
import { roomKey, type Plan, type PlanThing } from './types'
import { addThing, changePlan, removeThing, restoreThings, sendThing, undoChange, type NewThing } from './repo'
import { placeThing, type Spot } from './thingGeometry'
import type { PlanData } from './usePlan'
import { elsewhere, type Elsewhere } from './whereabouts'

type Undo = (db: Db) => Promise<void>

/**
 * Lo que se le hace a un mueble o a una cosa del plano. Todo se dice y se puede deshacer. Si una cosa guardada acaba en
 * otra habitación que la de su ficha, se pregunta si cambia también: nunca cambia sola.
 */
export function useThingActions(data: PlanData) {
  const { plan, nameOf, looks, inUse } = data
  const snackbar = useSnackbar()
  const confirm = useConfirm()
  const write = useDbMutation(({ db }, fn: (p: Plan) => Plan) => changePlan(db, fn))
  const insert = useDbMutation(({ db }, p: { shapeId: string; input: NewThing }) => addThing(db, p.shapeId, p.input, inUse))
  const takeOut = useDbMutation(({ db }, id: string) => removeThing(db, id))
  const locate = useDbMutation(({ db }, p: { itemId: string; locationId: string }) => updateItem(db, p.itemId, { locationId: p.locationId }))
  const back = useDbMutation(({ db }, undo: Undo) => undo(db), 'No se pudo deshacer')

  const say = (text: string, undo: Undo) => snackbar(text, { label: 'Deshacer', onClick: () => back.mutate(undo) })

  /** Ya está en su sitio nuevo: queda preguntar por su ficha y decirlo. */
  async function settled(t: PlanThing, shapeId: string, done: string, undo: Undo) {
    const s = plan.shapes.find((x) => x.id === shapeId)
    const other = s && elsewhere(data, t.itemId, s)
    if (!other) return say(done, undo)
    const name = looks.nameOf(t)
    // El aviso de lo anterior se puede tocar con la pregunta abierta: fuera, que su «Deshacer» ya no es el de lo último.
    snackbar('')()
    const yes = await confirm({
      title: `¿«${name}» está ahora en ${other.to.name}?`,
      message: other.from ? `En su ficha pone ${other.from.name}.` : 'En su ficha no pone dónde está.',
      confirmLabel: 'Cambiar su ficha',
      cancelLabel: 'Solo en el plano',
    })
    if (!yes) return say(done, undo)
    // Si la ficha no se pudo cambiar, su aviso ya lo dice; en el plano sí ha quedado.
    await locate.mutateAsync({ itemId: other.item.id, locationId: other.to.id }).then(
      () =>
        say(`${name}, ahora en ${other.to.name}`, async (db) => {
          await undo(db)
          await updateItem(db, other.item.id, { locationId: other.item.locationId })
        }),
      () => {},
    )
  }

  const find = (id: string) => plan.things.find((t) => t.id === id)!
  const change = async (fn: (p: Plan) => Plan, done: string) => {
    const c = await write.mutateAsync(fn)
    say(done, (db) => undoChange(db, c))
  }

  return {
    change,
    /** Arrastrada o con las flechas. Dentro de la misma estancia no se pregunta nada. */
    async place(id: string, to: Spot) {
      const t = find(id)
      const c = await write.mutateAsync((p) => placeThing(p, id, to))
      const [from, now] = [t.shapeId, to.shapeId].map((s) => plan.shapes.find((x) => x.id === s))
      const undo: Undo = (db) => undoChange(db, c)
      const moved = !from || !now || roomKey(from) !== roomKey(now)
      // Sin esperar la respuesta: lo arrastrado ya está guardado.
      if (moved && now) void settled(t, to.shapeId, `${looks.nameOf(t)}, en ${nameOf(now)}`, undo)
      else say(`${looks.nameOf(t)}, en su sitio nuevo`, undo)
    },
    /** A otra estancia, a su sitio libre. */
    async send(id: string, shapeId: string) {
      const t = find(id)
      const c = await write.mutateAsync((p) => sendThing(p, id, shapeId, inUse))
      void settled(t, shapeId, `${looks.nameOf(t)}, en ${nameOf(plan.shapes.find((s) => s.id === shapeId)!)}`, (db) => undoChange(db, c))
    },
    /** Una nueva, o una cosa guardada. Devuelve cuál es en el plano. */
    async add(shapeId: string, input: NewThing): Promise<string> {
      const { thing, undo } = await insert.mutateAsync({ shapeId, input })
      void settled(thing, shapeId, `${looks.nameOf(thing)}, en el plano. Arrastra hasta su sitio`, undo)
      return thing.id
    },
    /** Su ficha pasa a decir lo que dice el plano. */
    async locate({ item, to }: Elsewhere) {
      await locate.mutateAsync({ itemId: item.id, locationId: to.id })
      say(`${displayName(item.name, item.createdAt)}, ahora en ${to.name}`, (db) => updateItem(db, item.id, { locationId: item.locationId }))
    },
    async remove(id: string) {
      const t = find(id)
      const ids = await takeOut.mutateAsync(id)
      say(`${looks.nameOf(t)}, fuera del plano${t.itemId ? '. Su ficha sigue igual' : ''}`, (db) => restoreThings(db, ids))
    },
  }
}
