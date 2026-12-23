import { useDbMutation } from '../../../core/services'
import { useSnackbar } from '../../../core/ui/Snackbar'
import { changePlan, undoChange, type PlanChange } from './repo'
import type { Plan } from './types'

/** Cambia el plano, lo dice y ofrece «Deshacer». Falla (y avisa) sin cerrar nada. */
export function usePlanChange() {
  const change = useDbMutation(({ db }, fn: (p: Plan) => Plan) => changePlan(db, fn))
  const undo = useDbMutation(({ db }, c: PlanChange) => undoChange(db, c), 'No se pudo deshacer')
  const snackbar = useSnackbar()
  return async (fn: (p: Plan) => Plan, done: string) => {
    const c = await change.mutateAsync(fn)
    snackbar(done, { label: 'Deshacer', onClick: () => undo.mutate(c) })
  }
}
