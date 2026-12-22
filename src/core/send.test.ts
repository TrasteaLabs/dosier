import { expect, it } from 'vitest'
import { memoryFileStore } from './files/memoryStore'
import { cleanFileName, pagesToSend, sendFiles, sendNames } from './send'

const pdf = (title: string) => ({ title, fileName: 'x.pdf', mimeType: 'application/pdf', storagePath: `attachments/${title}` })

it('el nombre se entiende y no lleva nada que rompa', () => {
  expect(cleanFileName('Seguro del hogar')).toBe('Seguro del hogar')
  expect(cleanFileName('Factura 3/2026: taller "El Rápido"')).toBe('Factura 3-2026- taller El Rápido')
  expect(cleanFileName('  ..¿Garantía?\n al 100% #1  ')).toBe('¿Garantía al 100 1')
  expect(cleanFileName('../../etc/passwd')).toBe('etc-passwd')
  expect(cleanFileName('a\u202egnp.exe')).toBe('a gnp.exe')
  expect(cleanFileName('???')).toBe('Papel')
  expect(cleanFileName('Ñ'.repeat(300))).toHaveLength(80)
})

it('lleva su extensión, una sola vez, y no se repite ninguno', () => {
  expect(sendNames([pdf('Factura'), pdf('factura'), pdf('Contrato.pdf'), { title: 'Foto', fileName: 'IMG.HEIC', mimeType: 'image/heic' }])).toEqual([
    'Factura.pdf',
    'factura 2.pdf',
    'Contrato.pdf',
    'Foto.heic',
  ])
  // El nombre de archivo sin extensión: la da su tipo.
  expect(sendNames([{ title: 'Foto', fileName: 'captura', mimeType: 'image/jpeg' }])).toEqual(['Foto.jpg'])
  // Un punto en el nombre no es una extensión.
  expect(sendNames([{ title: 'Contrato v1.2', fileName: 'Contrato v1.2', mimeType: 'application/pdf' }])).toEqual(['Contrato v1.2.pdf'])
})

it('las páginas de un documento se numeran si hay varias; sin nombre, cada una con el suyo', () => {
  expect(pagesToSend('Seguro', [pdf('a')]).map((p) => p.title)).toEqual(['Seguro'])
  expect(pagesToSend('Seguro', [pdf('a'), pdf('b')]).map((p) => p.title)).toEqual(['Seguro 1', 'Seguro 2'])
  expect(pagesToSend(' ', [pdf('a'), pdf('b')]).map((p) => p.title)).toEqual(['a', 'b'])
})

it('se manda cada archivo con su nombre', async () => {
  const files = memoryFileStore()
  await sendFiles(files, pagesToSend('Seguro del hogar', [pdf('a'), pdf('b')]))
  expect(files.sent).toEqual([
    [
      { path: 'attachments/a', name: 'Seguro del hogar 1.pdf', mimeType: 'application/pdf' },
      { path: 'attachments/b', name: 'Seguro del hogar 2.pdf', mimeType: 'application/pdf' },
    ],
  ])
})
