import { useState } from 'react'
import { Button, Chip, IconButton, ListGroup, ListItem, SegmentedButton } from '../../core/ui/components'
import { TextField } from '../../core/ui/fields'
import { Dialog } from '../../core/ui/Dialog'
import { useSnackbar } from '../../core/ui/Snackbar'
import { Page, TopAppBar } from '../../core/ui/TopAppBar'
import { TAG_COLORS } from '../../core/colors'
import { useScene } from '../../core/ui/scene'
import { Icon } from '../../core/ui/symbols/Icon'
import { ICON_NAMES } from '../../core/ui/symbols/names'
import { DEMO_UPDATES, demoUpdateView } from '../../core/update/demoUpdate'
import { forceUpdateView } from '../../core/update/useUpdate'
import { Link } from 'react-router'
import './demo.css'

/**
 * Demo de diseño, solo en desarrollo (y en la APK de pruebas compilada con VITE_DEMO=1): pinta las piezas de Cristal
 * y los cinco estados de una lista (normal, esperando, vacío, error y extremo) con datos inventados, para comprobar
 * cada bloque del encargo 001 sin esperar a tener datos de verdad.
 */
type State = 'normal' | 'esperando' | 'vacío' | 'error' | 'extremo'
const STATES: State[] = ['normal', 'esperando', 'vacío', 'error', 'extremo']

const ROWS = [
  { icon: 'shield', title: 'Seguro del coche', meta: 'Seguro · Casa · carpeta Seguros', due: '14 mar' },
  { icon: 'receipt_long', title: 'Factura de la luz de octubre', meta: 'Factura · Casa · carpeta Suministros', due: '' },
  { icon: 'stethoscope', title: 'Informe de la revisión anual', meta: 'Informe médico · Persona A · carpeta Salud', due: '' },
] as const

export function DemoScreen() {
  const [state, setState] = useState<State>('normal')
  const [tint, setTint] = useState<string | null>(null)
  const [work, setWork] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [dialog, setDialog] = useState(false)
  const [seg, setSeg] = useState<'a' | 'b'>('a')
  const [text, setText] = useState('')
  const snack = useSnackbar()
  useScene({ tint, work })

  return (
    <>
    <TopAppBar title="Demo de Cristal" back large subtitle="Escena, materiales, letra, iconos y los cinco estados, con datos inventados." />
    <Page>
    <div className="demo">
      <section className="demo__section glass">
        <h2>Piezas</h2>
        <div className="demo__chips">
          <Button icon="add">Acción principal</Button>
          <Button variant="tonal">Tonal</Button>
          <Button variant="outlined">Con borde</Button>
          <Button variant="text">Texto</Button>
          <Button disabled>Desactivado</Button>
          <IconButton icon="more_horiz" label="Más opciones" />
        </div>
        <div className="chip-row">
          <Chip selected icon="folder">Todas</Chip>
          <Chip>Salud</Chip>
          <Chip>Seguros</Chip>
        </div>
        <SegmentedButton label="Vista" value={seg} onChange={setSeg} options={[{ value: 'a', label: 'Carpetas' }, { value: 'b', label: 'Personas' }]} />
        <TextField label="Título" value={text} onChange={(e) => setText(e.target.value)} placeholder="Seguro del coche" />
        <div className="demo__chips">
          <Button variant="tonal" onClick={() => setSheet(true)}>Abrir hoja</Button>
          <Button variant="tonal" onClick={() => setDialog(true)}>Abrir diálogo</Button>
          <Button variant="tonal" onClick={() => snack('Guárdalo en la carpeta Seguros', { label: 'Deshacer', onClick: () => {} })}>Aviso</Button>
        </div>
      </section>

      <ListGroup label="Lista">
        <ListItem leading="shield" leadingTone="primary" headline="Seguro del coche" supporting="Seguro · Casa · carpeta Seguros" trailing="14 mar" to="/demo" chevron />
        <ListItem leading="inbox" leadingTone="warning" headline="3 papeles sin archivar" supporting="En la bandeja de entrada" onClick={() => {}} />
      </ListGroup>

      <Dialog open={sheet} onClose={() => setSheet(false)} title="Nuevo documento" sheet>
        <div className="sheet-list">
          <ListItem leading="document_scanner" headline="Escanear" onClick={() => setSheet(false)} />
          <ListItem leading="photo_camera" headline="Hacer una foto" onClick={() => setSheet(false)} />
          <ListItem leading="photo_library" headline="Elegir de la galería" onClick={() => setSheet(false)} />
          <ListItem leading="attach_file" headline="Elegir un archivo" onClick={() => setSheet(false)} />
        </div>
      </Dialog>
      <Dialog
        open={dialog}
        onClose={() => setDialog(false)}
        title="Borrar «Seguro del coche»"
        actions={
          <>
            <Button variant="text" onClick={() => setDialog(false)}>Cancelar</Button>
            <Button className="btn--danger" onClick={() => setDialog(false)}>Borrar</Button>
          </>
        }
      >
        Se borran también sus 3 páginas. Puedes recuperarlo desde una copia.
      </Dialog>

      <section className="demo__section glass">
        <h2>Escena</h2>
        <div className="demo__chips">
          <button type="button" className="demo__chip" aria-pressed={!tint && !work} onClick={() => (setTint(null), setWork(false))}>
            De la app
          </button>
          <button type="button" className="demo__chip" aria-pressed={work} onClick={() => setWork((w) => !w)}>
            Trabajo
          </button>
          {TAG_COLORS.map((c) => (
            <button key={c} type="button" className="demo__chip" aria-pressed={tint === c} onClick={() => setTint(c)}>
              {c}
            </button>
          ))}
        </div>
      </section>

      <section className="demo__section glass">
        <h2>Letra</h2>
        <p className="demo__display">101</p>
        <p className="demo__headline">Título de pantalla</p>
        <p className="demo__title-l">Barra superior</p>
        <p className="demo__body">Cuerpo de texto, 16 px. La ITV del coche caduca el 14 mar.</p>
        <p className="demo__support">Apoyo de fila, línea de datos · 14 px</p>
        <p className="demo__foot">Pie y ayuda · 12 px</p>
      </section>

      <section className="demo__section glass">
        <h2>Iconos</h2>
        <div className="demo__icons">
          {ICON_NAMES.map((n) => (
            <Icon key={n} name={n} size="l" label={n} />
          ))}
        </div>
      </section>

      <section className="demo__section glass">
        <h2>Estados</h2>
        <div className="demo__chips" role="radiogroup" aria-label="Estado">
          {STATES.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={state === s} className="demo__chip" aria-pressed={state === s} onClick={() => setState(s)}>
              {s}
            </button>
          ))}
        </div>
        <DemoList state={state} />
      </section>

      <section className="demo__section glass">
        <h2>Actualizaciones</h2>
        <p className="demo__support">Pinta Ajustes › Actualizaciones en cada estado, con una versión de mentira.</p>
        <div className="demo__chips">
          {DEMO_UPDATES.map((s) => (
            <Link key={s} to="/ajustes/actualizaciones" className="chip" onClick={() => forceUpdateView(demoUpdateView(s))}>
              {s}
            </Link>
          ))}
          <Button variant="text" onClick={() => forceUpdateView(null)}>
            Volver al de verdad
          </Button>
        </div>
      </section>
    </div>
    </Page>
    </>
  )
}

function DemoList({ state }: { state: State }) {
  if (state === 'esperando')
    return (
      <div role="status" aria-busy="true" className="demo__rows">
        {[0, 1, 2].map((i) => (
          <span key={i} className="bone demo__bone" />
        ))}
        <span className="sr-only">Abriendo</span>
      </div>
    )
  if (state === 'vacío') return <p className="demo__body">Aún no has guardado ningún documento. Añade el primero con una foto o un archivo.</p>
  if (state === 'error') return <p className="demo__body">No he podido leer la base de datos. Cierra la app y vuelve a abrirla; tus datos no se han tocado.</p>
  const rows =
    state === 'extremo'
      ? Array.from({ length: 100 }, (_, i) => ({
          icon: 'description' as const,
          title: i === 0 ? 'Un documento con un título larguísimo que ocupa tres líneas en un móvil estrecho y no se corta nunca' : `Documento ${i + 1}`,
          meta: 'Otro · sin persona · sin carpeta',
          due: '',
        }))
      : ROWS
  return (
    <ul className="demo__rows">
      {rows.map((r, i) => (
        <li key={i} className="demo__row">
          <Icon name={r.icon} size="l" />
          <span>
            <strong>{r.title}</strong>
            <br />
            <small>{r.meta}</small>
          </span>
          {r.due && <span className="tnum">{r.due}</span>}
        </li>
      ))}
    </ul>
  )
}
