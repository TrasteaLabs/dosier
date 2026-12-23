import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { useDbMutation } from '../../../core/services'
import { Button, Chip, EmptyState, ListGroup, ListItem, SectionHeader, SegmentedButton, SkeletonRows } from '../../../core/ui/components'
import { ChoiceSheet } from '../../../core/ui/editSheets'
import { TextArea } from '../../../core/ui/fields'
import { iconFor, roomIcon } from '../../../core/ui/icons'
import { useRecoverable } from '../../../core/ui/recover'
import { Sheet } from '../../../core/ui/Sheet'
import { useSnackbar } from '../../../core/ui/Snackbar'
import { Page, TopAppBar } from '../../../core/ui/TopAppBar'
import { FileTooBig, pickTextFile } from '../../../core/textFile'
import { canAdjustScale, flipPlan, placedOn, rotatePlan, roomsOf } from './geometry'
import { issuesOf, MAX_ISSUES } from './issues'
import { applyMatch, matchRooms, NEW_ROOM, ONLY_PLAN, type Choice } from './match'
import { countSources, FILE_LIMITS, readPlanFile, withoutMeasured, type FileRoom } from './planFile'
import { PlanStage } from './PlanStage'
import { importPlan, undoImport } from './repo'
import { ScaleSheet } from './ScaleSheet'
import { isPut, type Plan } from './types'
import { usePlan, type PlanData } from './usePlan'
import { namer, roomIconOf, roomLine } from './view'

const RECIPE = 'https://github.com/TrasteaLabs/dosier/blob/main/docs/plano/receta.md'

interface Loaded {
  plan: Plan
  rooms: FileRoom[]
  notes: string[]
}

/** «Traer un plano»: se elige o se pega, se mira cómo queda y solo entonces sustituye a lo que hay. */
export function ImportScreen() {
  const data = usePlan()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [reading, setReading] = useState(false)
  const [pasting, setPasting] = useState(false)

  function open(text: string) {
    const r = readPlanFile(text)
    setErrors(r.ok ? [] : r.errors)
    setLoaded(r.ok ? r : null)
    window.scrollTo(0, 0)
  }
  async function pick() {
    setReading(true)
    try {
      const text = await pickTextFile(FILE_LIMITS.bytes)
      if (text !== null) open(text)
    } catch (e) {
      setLoaded(null)
      setErrors([e instanceof FileTooBig ? 'El fichero pasa de 1 MB. Un plano ocupa mucho menos.' : 'No se ha podido leer el fichero.'])
    } finally {
      setReading(false)
    }
  }

  return (
    <>
      <TopAppBar title="Traer un plano" back />
      {!data ? (
        <Page>
          <SkeletonRows />
        </Page>
      ) : loaded ? (
        <Preview key={loaded.plan.floors[0].id} data={data} loaded={loaded} onOther={() => setLoaded(null)} />
      ) : (
        <Page>
          {errors.length ? (
            <>
              <EmptyState icon="error" title="Ese plano no se puede traer">
                Corrígelo donde lo hiciste y vuelve a traerlo. Tu plano no ha cambiado.
              </EmptyState>
              <SectionHeader>Qué le pasa</SectionHeader>
              <ListGroup label="Qué le pasa">
                {errors.map((e, i) => (
                  <ListItem key={i} headline={<span className="plan-problem">{e}</span>} />
                ))}
              </ListGroup>
            </>
          ) : (
            <EmptyState icon="file_open" title="Un plano hecho fuera">
              Trae el fichero de tu plano y míralo antes de guardarlo. Sustituye a las plantas que traiga.
            </EmptyState>
          )}
          <div className="plan-choose">
            <Button icon="file_open" disabled={reading} onClick={() => void pick()}>
              Elegir el fichero
            </Button>
            <Button variant="tonal" icon="content_paste" onClick={() => setPasting(true)}>
              Pegar el texto
            </Button>
          </div>
          <ListGroup>
            <ListItem leading="menu_book" headline="Cómo hacer el fichero" supporting="En tu ordenador, con tus medidas o con un plano que ya tengas" href={RECIPE} />
          </ListGroup>
        </Page>
      )}
      <PasteSheet open={pasting} onClose={() => setPasting(false)} onText={open} />
    </>
  )
}

function PasteSheet(props: { open: boolean; onClose: () => void; onText: (text: string) => void }) {
  const { view, close, finish } = useRecoverable(props)
  const [text, setText] = useState('')
  return (
    <Sheet
      open={view.open}
      onClose={() => {
        close(!!text.trim(), () => setText(text))
        setText('')
      }}
      title="Pegar el texto"
      footer={
        <div className="add-sheet__actions">
          <Button
            disabled={!text.trim()}
            onClick={() => {
              view.onText(text)
              setText('')
              finish()
            }}
          >
            Ver cómo queda
          </Button>
        </div>
      }
    >
      <div className="form">
        <TextArea label="El plano" value={text} rows={8} spellCheck={false} supporting="Pégalo entero, desde la primera llave hasta la última." onChange={(e) => setText(e.target.value)} />
      </div>
    </Sheet>
  )
}

/** Cómo queda antes de aceptarlo: el dibujo, de dónde salen las medidas, los avisos y qué habitación es cada estancia. */
function Preview({ data, loaded, onOther }: { data: PlanData; loaded: Loaded; onOther: () => void }) {
  const { locations, looks } = data
  const navigate = useNavigate()
  const snackbar = useSnackbar()
  const [plan, setPlan] = useState(loaded.plan)
  /** ¿Las tomó con el metro quien lo trae? null, sin contestar. */
  const [mine, setMine] = useState<boolean | null>(null)
  const [level, setLevel] = useState(plan.floors[0].level)
  const [choices, setChoices] = useState(() => matchRooms(loaded.rooms, locations))
  const [asking, setAsking] = useState<string | null>(null)
  const [scaling, setScaling] = useState(false)
  const [scaled, setScaled] = useState(false)
  const [missing, setMissing] = useState(false)

  const save = useDbMutation(({ db }, p: { plan: Plan; rooms: Map<string, { name: string; icon: string }> }) => importPlan(db, p.plan, p.rooms), 'No se pudo traer el plano. El tuyo sigue igual')
  const undo = useDbMutation(({ db }, rooms: string[]) => undoImport(db, rooms), 'No se pudo deshacer')

  // Con la escala ajustada ya hay una pared medida de verdad, y lo demás ya bajó antes de ajustarla.
  const trusted = mine === false && !scaled ? withoutMeasured(plan) : plan
  const { plan: matched, newRooms } = applyMatch(trusted, loaded.rooms, choices)
  const nameOf = useMemo(() => namer(locations), [locations])
  const count = countSources(trusted)
  const hadMeasured = !scaled && (countSources(loaded.plan).measured > 0 || loaded.plan.things.some((t) => t.sizeSource === 'measured'))
  const issues = issuesOf(matched, nameOf, looks.nameOf)
  const floor = plan.floors.find((f) => f.level === level)!
  const replaced = data.plan.floors.filter((f) => plan.floors.some((x) => x.level === f.level))
  const leaving = new Set(data.plan.shapes.filter((s) => replaced.some((f) => f.id === s.floorId)).map((s) => s.id))
  const hadThings = data.plan.things.some((t) => t.shapeId && leaving.has(t.shapeId))
  const drawn = matched.things.filter(isPut).length
  const pending = loaded.rooms.filter((r) => choices.get(r.groupId) === null)
  const loose = loaded.rooms.filter((r) => r.kind === 'room' && choices.get(r.groupId) === ONLY_PLAN)
  const asked = loaded.rooms.find((r) => r.groupId === asking)
  const choose = (groupId: string, c: Choice) => setChoices((m) => new Map(m).set(groupId, c))
  /** Las que ya lleva otra estancia de la misma planta no se ofrecen. */
  const freeFor = (r: FileRoom) => {
    const taken = new Set(loaded.rooms.filter((x) => x !== r && x.floorId === r.floorId).map((x) => choices.get(x.groupId)))
    return locations.filter((l) => l.kind !== 'whole_home' && !taken.has(l.id))
  }
  const says = (r: FileRoom) => {
    const c = choices.get(r.groupId)
    if (c === null) return 'Hay más de una que se llama así. ¿Cuál es?'
    if (c === ONLY_PLAN) return 'Solo en el plano'
    if (c === NEW_ROOM) return 'Habitación nueva'
    return `Tu habitación ${locations.find((l) => l.id === c)?.name}`
  }

  async function bring() {
    if ((hadMeasured && mine === null) || pending.length) {
      setMissing(true)
      if (pending.length && !(hadMeasured && mine === null)) setAsking(pending[0].groupId)
      else document.getElementById('plan-mine')?.scrollIntoView({ block: 'center' })
      return
    }
    const rooms = new Map(loaded.rooms.filter((r) => newRooms.includes(r.groupId)).map((r) => [r.groupId, { name: r.name, icon: roomIcon(r.name) }]))
    const created = await save.mutateAsync({ plan: matched, rooms })
    navigate('/hogar/plano', { replace: true })
    snackbar('Plano traído', { label: 'Deshacer', onClick: () => undo.mutate(created) })
  }

  return (
    <Page>
      <div className="chip-row" role="group" aria-label="Plantas del fichero">
        {plan.floors.map((f) => (
          <Chip key={f.id} selected={f.level === level} onClick={() => setLevel(f.level)}>
            {f.name}
          </Chip>
        ))}
      </div>
      <PlanStage plan={matched} floorId={floor.id} nameOf={nameOf} label={`Cómo queda ${floor.name}`} looks={looks} zoomable />
      {!placedOn(matched.shapes, floor.id).length && <p className="section-note">Aquí no viene nada colocado: lo juntas tú después.</p>}
      <div className="plan-actions">
        <Button variant="tonal" icon="flip" onClick={() => setPlan(flipPlan)}>
          Voltear
        </Button>
        <Button variant="tonal" icon="rotate_90_degrees_cw" onClick={() => setPlan(rotatePlan)}>
          Girar
        </Button>
        {/* Antes, que diga si lo del metro es suyo: después de ajustar ya no se pregunta. */}
        {canAdjustScale(trusted) && !(hadMeasured && mine === null) && (
          <Button variant="tonal" icon="straighten" onClick={() => setScaling(true)}>
            Ajustar la escala
          </Button>
        )}
      </div>
      <p className="section-note plan-note">Compáralo con tu casa. Si está como en un espejo, voltéalo.</p>

      <SectionHeader id="plan-mine">Las medidas</SectionHeader>
      <ListGroup label="Las medidas">
        <ListItem headline="Con metro" trailing={count.measured} />
        <ListItem headline="A ojo o de un plano" trailing={count.estimated} />
        <ListItem headline="De costumbre, sin mirar" trailing={count.assumed} />
        {drawn > 0 && <ListItem headline="Muebles y cosas" supporting="Aparte de esas medidas" trailing={drawn} />}
      </ListGroup>
      {hadMeasured && (
        <div className="form plan-note">
          <p className="section-note">Algunas vienen como tomadas con metro. ¿Las tomaste tú?</p>
          <SegmentedButton<'si' | 'no' | ''>
            label="¿Las tomaste tú con el metro?"
            value={mine === null ? '' : mine ? 'si' : 'no'}
            onChange={(v) => setMine(v === 'si')}
            options={[
              { value: 'si', label: 'Sí, con el metro' },
              { value: 'no', label: 'No' },
            ]}
          />
          {missing && mine === null && (
            <p className="plan-error" role="alert">
              Dilo antes de traerlo. Con un «No» quedan por comprobar.
            </p>
          )}
        </div>
      )}

      {(issues.length > 0 || loaded.notes.length > 0) && (
        <>
          <SectionHeader>Avisos</SectionHeader>
          <ListGroup label="Avisos">
            {issues.slice(0, MAX_ISSUES).map((i) => (
              <ListItem key={i.key} leading="warning" leadingTone="warning" headline={i.text} supporting={plan.floors.length > 1 ? plan.floors.find((f) => f.id === i.floorId)!.name : undefined} />
            ))}
            {issues.length > MAX_ISSUES && <ListItem headline="Y más" supporting="Saldrán al arreglar estos" />}
            {loaded.notes.map((n, i) => (
              <ListItem key={i} leading="info" leadingTone="neutral" headline={<span className="plan-problem">{n}</span>} />
            ))}
          </ListGroup>
        </>
      )}

      <SectionHeader>Qué habitación es cada una</SectionHeader>
      {loose.length > 1 && (
        <div className="plan-actions">
          <Button variant="tonal" icon="add" onClick={() => setChoices((m) => new Map([...m, ...loose.map((r) => [r.groupId, NEW_ROOM] as const)]))}>
            Añadir las {loose.length} a tus habitaciones
          </Button>
        </div>
      )}
      <ListGroup label="Qué habitación es cada una">
        {plan.floors.flatMap((f) =>
          roomsOf(matched.shapes, f.id).map(({ key, shapes }) => {
            const r = loaded.rooms.find((x) => x.groupId === shapes[0].groupId)!
            const doubt = choices.get(r.groupId) === null
            return (
              <ListItem
                key={key}
                leading={roomIconOf(shapes[0], locations)}
                leadingTone={doubt ? 'warning' : 'secondary'}
                headline={plan.floors.length > 1 ? `${r.name}, ${f.name.toLowerCase()}` : r.name}
                supporting={
                  <>
                    {says(r)}
                    <br />
                    {roomLine(shapes)}
                  </>
                }
                onClick={r.kind === 'stairs' ? undefined : () => setAsking(r.groupId)}
              />
            )
          }),
        )}
      </ListGroup>

      <p className="section-note plan-note">
        {replaced.length
          ? `Sustituye a ${replaced.map((f) => f.name.toLowerCase()).join(' y ')}. Lo que hay ahora se puede recuperar desde las opciones del plano, hasta que traigas otro.`
          : 'No sustituye a nada de lo que ya tienes.'}
        {hadThings && ' Los muebles que hayas puesto ahí se quedan con el de ahora. Tus cosas guardadas que no vengan en el fichero pasan a su habitación o a «Por colocar».'}
      </p>
      <div className="plan-choose">
        <Button disabled={save.isPending} onClick={() => void bring().catch(() => {})}>
          Traer el plano
        </Button>
        <Button variant="text" onClick={onOther}>
          Elegir otro
        </Button>
      </div>

      <ChoiceSheet
        open={!!asked}
        onClose={() => setAsking(null)}
        title={asked ? `¿Cuál es ${asked.name}?` : ''}
        choices={[
          ...(asked ? freeFor(asked).map((l) => ({ value: l.id, label: l.name, icon: iconFor(l.icon) })) : []),
          { value: NEW_ROOM, label: 'Habitación nueva', supporting: 'Se añade a las tuyas', icon: 'add' as const },
          { value: ONLY_PLAN, label: 'Solo en el plano', icon: 'square_foot' as const },
        ]}
        current={asked ? (choices.get(asked.groupId) ?? null) : null}
        onPick={(v) => void (asked && v && choose(asked.groupId, v))}
      />
      <ScaleSheet open={scaling} onClose={() => setScaling(false)} plan={matched} nameOf={nameOf} onApply={(fn) => {
          setPlan(fn(trusted))
          setScaled(true)
        }} />
    </Page>
  )
}
