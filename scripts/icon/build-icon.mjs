// Genera el icono de Dosier a partir de glyph.mjs: las capas vectoriales de Android (fondo, glifo y monocromo), los PNG
// de respaldo para Android 7 (sin icono adaptativo), el favicon monocromo y una hoja de prueba con las seis formas del
// sistema y los tamaños pequeños. Uso: node scripts/icon/build-icon.mjs [carpeta de la hoja de prueba]
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { CREAM, INK, PIECES, TILE } from './glyph.mjs'

const RES = 'android/app/src/main/res'
const hex = (n) => Math.round(n).toString(16).padStart(2, '0').toUpperCase()
const argb = (alpha, [r, g, b]) => `#${hex(alpha * 255)}${hex(r)}${hex(g)}${hex(b)}`
const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))

// El degradado a 165° (como en CSS) sobre el cuadrado de 108: de dónde a dónde va.
const rad = (165 * Math.PI) / 180
const dir = [Math.sin(rad), -Math.cos(rad)]
const half = (108 * (Math.abs(dir[0]) + Math.abs(dir[1]))) / 2
const start = [54 - dir[0] * half, 54 - dir[1] * half]
const end = [54 + dir[0] * half, 54 + dir[1] * half]
// Las dos luces de abajo (elipses) y su fuerza.
const glows = [
  { cy: 0.86 * 108, rx: 0.62 * 108, ry: 0.36 * 108, a: TILE.strength },
  { cy: 0.83 * 108, rx: 0.4 * 108, ry: 0.2 * 108, a: Math.min(1, TILE.strength * 1.8) },
]
const f = (n) => +n.toFixed(2)

/* ─────────── Android: capas vectoriales ─────────── */

const vectorHead = `<?xml version="1.0" encoding="utf-8"?>
<!-- Generado por scripts/icon/build-icon.mjs: no se edita a mano. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">`

const background = `${vectorHead}
    <path android:pathData="M0,0h108v108h-108z">
        <aapt:attr name="android:fillColor">
            <gradient android:type="linear" android:startX="${f(start[0])}" android:startY="${f(start[1])}" android:endX="${f(end[0])}" android:endY="${f(end[1])}">
                <item android:offset="0.18" android:color="${argb(1, rgbOf(TILE.from))}" />
                <item android:offset="0.82" android:color="${argb(1, rgbOf(TILE.to))}" />
            </gradient>
        </aapt:attr>
    </path>
${glows
  .map(
    (g) => `    <group android:pivotX="54" android:pivotY="${f(g.cy)}" android:scaleY="${f(g.ry / g.rx)}">
        <path android:pathData="M-60,${f(g.cy - 300)}h228v600h-228z">
            <aapt:attr name="android:fillColor">
                <gradient android:type="radial" android:centerX="54" android:centerY="${f(g.cy)}" android:gradientRadius="${f(g.rx)}">
                    <item android:offset="0" android:color="${argb(g.a, TILE.light)}" />
                    <item android:offset="1" android:color="${argb(0, TILE.light)}" />
                </gradient>
            </aapt:attr>
        </path>
    </group>`,
  )
  .join('\n')}
    <path android:pathData="M0,0h108v108h-108z">
        <aapt:attr name="android:fillColor">
            <gradient android:type="linear" android:startX="54" android:startY="0" android:endX="54" android:endY="108">
                <item android:offset="0.18" android:color="${argb(0.18, [255, 255, 255])}" />
                <item android:offset="0.44" android:color="${argb(0, [255, 255, 255])}" />
            </gradient>
        </aapt:attr>
    </path>
</vector>
`

const piecesXml = (fill) =>
  PIECES.map((d) => `    <path android:fillType="evenOdd" android:pathData="${d}"${fill}`).join('\n')

const foreground = `${vectorHead}
    <!-- Sombra mínima del glifo -->
    <group android:translateY="1.2">
${PIECES.map((d) => `        <path android:fillType="evenOdd" android:fillColor="#29000000" android:pathData="${d}" />`).join('\n')}
    </group>
${piecesXml(`>
        <aapt:attr name="android:fillColor">
            <gradient android:type="linear" android:startX="54" android:startY="29" android:endX="54" android:endY="78">
                <item android:offset="0" android:color="${argb(1, rgbOf(CREAM.top))}" />
                <item android:offset="1" android:color="${argb(1, rgbOf(CREAM.bottom))}" />
            </gradient>
        </aapt:attr>
    </path>`)}
</vector>
`

const monochrome = `${vectorHead}
${piecesXml(` android:fillColor="#FF000000" />`)}
</vector>
`

// Icono de la barra de estado para los avisos (encargo 003): el mismo glifo, recortado a su caja para
// que se vea a 24 dp (en el icono adaptativo ocupa solo el centro del lienzo de 108).
const statusBar = `<?xml version="1.0" encoding="utf-8"?>
<!-- Generado por scripts/icon/build-icon.mjs: no se edita a mano. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="50"
    android:viewportHeight="50">
    <group android:translateX="-29" android:translateY="-29">
${PIECES.map((d) => `        <path android:fillType="evenOdd" android:pathData="${d}" android:fillColor="#FFFFFFFF" />`).join('\n')}
    </group>
</vector>
`

const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background"/>
    <foreground android:drawable="@drawable/ic_dosier_foreground"/>
    <monochrome android:drawable="@drawable/ic_dosier_monochrome"/>
</adaptive-icon>
`

writeFileSync(`${RES}/drawable/ic_launcher_background.xml`, background)
writeFileSync(`${RES}/drawable/ic_dosier_foreground.xml`, foreground)
writeFileSync(`${RES}/drawable/ic_dosier_monochrome.xml`, monochrome)
writeFileSync(`${RES}/drawable/ic_stat_dosier.xml`, statusBar)
writeFileSync(`${RES}/mipmap-anydpi-v26/ic_launcher.xml`, adaptive)
writeFileSync(`${RES}/mipmap-anydpi-v26/ic_launcher_round.xml`, adaptive)

/* ─────────── SVG: el icono entero, el glifo y el favicon ─────────── */

const defs = `<defs>
    <linearGradient id="bg" gradientUnits="userSpaceOnUse" x1="${f(start[0])}" y1="${f(start[1])}" x2="${f(end[0])}" y2="${f(end[1])}"><stop offset=".18" stop-color="${TILE.from}"/><stop offset=".82" stop-color="${TILE.to}"/></linearGradient>
${glows
  .map(
    (g, i) =>
      `    <radialGradient id="g${i}" gradientUnits="userSpaceOnUse" cx="54" cy="${f(g.cy)}" r="${f(g.rx)}" gradientTransform="translate(0 ${f(g.cy)}) scale(1 ${f(g.ry / g.rx)}) translate(0 ${f(-g.cy)})"><stop offset="0" stop-color="rgb(${TILE.light})" stop-opacity="${f(g.a)}"/><stop offset="1" stop-color="rgb(${TILE.light})" stop-opacity="0"/></radialGradient>`,
  )
  .join('\n')}
    <linearGradient id="veil" x1="0" y1="0" x2="0" y2="1"><stop offset=".18" stop-color="#fff" stop-opacity=".18"/><stop offset=".44" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <linearGradient id="cream" gradientUnits="userSpaceOnUse" x1="0" y1="29" x2="0" y2="78"><stop offset="0" stop-color="${CREAM.top}"/><stop offset="1" stop-color="${CREAM.bottom}"/></linearGradient>
  </defs>`
const tileSvg = `<rect width="108" height="108" fill="url(#bg)"/>${glows.map((_, i) => `<rect width="108" height="108" fill="url(#g${i})"/>`).join('')}<rect width="108" height="108" fill="url(#veil)"/>`
const glyphSvg = (fill, shadow = true) =>
  `${shadow ? `<g transform="translate(0 1.2)" fill="#000" fill-opacity=".16">${PIECES.map((d) => `<path fill-rule="evenodd" d="${d}"/>`).join('')}</g>` : ''}<g fill="${fill}">${PIECES.map((d) => `<path fill-rule="evenodd" d="${d}"/>`).join('')}</g>`

/** El icono entero en SVG, con la forma que se le dé (un trazado sobre 0..108). */
let clips = 0
const iconSvg = (clip) => {
  const id = `forma${++clips}`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108">${defs}<clipPath id="${id}"><path d="${clip}"/></clipPath><g clip-path="url(#${id})">${tileSvg}${glyphSvg('url(#cream)')}</g></svg>`
}

// Favicon: el monocromo, recortado a lo que ocupa el glifo, en tinta (claro) o casi blanco (oscuro).
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="29 29 50 50">
  <style>path{fill:${INK.light}}@media (prefers-color-scheme: dark){path{fill:${INK.dark}}}</style>
  ${PIECES.map((d) => `<path fill-rule="evenodd" d="${d}"/>`).join('\n  ')}
</svg>
`
writeFileSync('public/icon.svg', favicon)

/* ─────────── Formas del sistema (sobre el cuadrado visible de 72, centrado en 108) ─────────── */

const c = (r) => `M${54 - r},54a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0z`
const square = 'M18,18h72v72h-72z'
const rounded = (r) => `M${18 + r},18h${72 - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${72 - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${-(72 - 2 * r)}a${r},${r} 0 0 1 ${-r},${-r}v${-(72 - 2 * r)}a${r},${r} 0 0 1 ${r},${-r}z`
const cookie = (lobes, depth) => {
  const pts = []
  for (let i = 0; i <= 360; i += 2) {
    const a = (i * Math.PI) / 180
    const r = 36 - depth + depth * Math.cos(lobes * a)
    pts.push(`${f(54 + r * Math.sin(a))},${f(54 - r * Math.cos(a))}`)
  }
  return `M${pts.join('L')}z`
}
const arch = 'M18,54a36,36 0 0 1 72,0v36h-72z'
export const SHAPES = {
  círculo: c(36),
  squircle: rounded(22),
  cuadrado: square,
  'galleta de 4': cookie(4, 3.5),
  'galleta de 7': cookie(7, 2.5),
  arco: arch,
}

/* ─────────── PNG: respaldo de Android 7 y hoja de prueba ─────────── */

const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
const tmp = mkdtempSync(join(tmpdir(), 'dosier-icono-'))
function shoot(html, w, h, out) {
  const page = join(tmp, 'p.html')
  writeFileSync(page, `<!doctype html><html><body style="margin:0;background:transparent">${html}</body></html>`)
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000', `--window-size=${w},${h}`, `--screenshot=${resolve(out)}`, pathToFileURL(page).href], { stdio: 'ignore' })
}
const svgAt = (svg, px) => svg.replace('<svg ', `<svg width="${px}" height="${px}" style="display:block" `)
// El visible (72) a escala de cada densidad: 48 dp de lanzador.
const crop72 = (svg) => svg.replace('viewBox="0 0 108 108"', 'viewBox="18 18 72 72"')
for (const [dir, px] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  shoot(svgAt(crop72(iconSvg(rounded(16))), px), px, px, `${RES}/mipmap-${dir}/ic_launcher.png`)
  shoot(svgAt(crop72(iconSvg(c(36))), px), px, px, `${RES}/mipmap-${dir}/ic_launcher_round.png`)
  const fg = Math.round((px * 108) / 72)
  shoot(svgAt(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108">${defs}${glyphSvg('url(#cream)')}</svg>`, fg), fg, fg, `${RES}/mipmap-${dir}/ic_launcher_foreground.png`)
}

const sheetDir = process.argv[2]
if (sheetDir) {
  mkdirSync(sheetDir, { recursive: true })
  const safe = `<circle cx="54" cy="54" r="33" fill="none" stroke="#f0f" stroke-width=".4" stroke-dasharray="1.5 1"/>`
  const cell = (label, inner) => `<figure style="margin:0;display:grid;justify-items:center;gap:6px;font:12px system-ui;color:#333">${inner}<figcaption>${label}</figcaption></figure>`
  const shapes = Object.entries(SHAPES)
    .map(([name, d]) => cell(name, svgAt(crop72(iconSvg(d)), 112)))
    .join('')
  const withSafe = cell('zona segura', svgAt(iconSvg(square).replace('</svg>', `${safe}</svg>`), 112))
  const mono = (bg, ink) => cell(bg === '#e3ebe4' ? 'temático claro' : 'temático oscuro', `<svg width="112" height="112" viewBox="18 18 72 72" style="display:block"><circle cx="54" cy="54" r="36" fill="${bg}"/><g fill="${ink}">${PIECES.map((d) => `<path fill-rule="evenodd" d="${d}"/>`).join('')}</g></svg>`)
  const small = [16, 24, 32, 48].map((px) => cell(`${px} px`, svgAt(crop72(iconSvg(rounded(16))), px))).join('')
  const fav = cell('favicon 16', `<img src="${pathToFileURL(resolve('public/icon.svg')).href}" width="16" height="16">`)
  shoot(
    `<div style="display:grid;grid-template-columns:repeat(6,auto);gap:18px;padding:18px;background:#f4f6f2;width:max-content">${shapes}${withSafe}${mono('#e3ebe4', '#2c463b')}${mono('#26302b', '#cfe3d4')}${small}${fav}</div>`,
    860,
    470,
    join(sheetDir, 'icono-prueba.png'),
  )
}
rmSync(tmp, { recursive: true, force: true })
console.log('Icono generado')
