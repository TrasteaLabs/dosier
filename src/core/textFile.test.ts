import { beforeEach, expect, it, vi } from 'vitest'

const pickFiles = vi.hoisted(() => vi.fn())
vi.mock('@capawesome/capacitor-file-picker', () => ({ FilePicker: { pickFiles } }))
import { decodeText, FileTooBig, pickTextFile } from './textFile'

const file = (text: string, size = text.length) => ({ files: [{ name: 'a.json', size, blob: new Blob([text]) }] })
beforeEach(() => void pickFiles.mockReset())

it('lee el texto elegido, y nada si se cancela', async () => {
  pickFiles.mockResolvedValueOnce(file('{"a":"ñ"}')).mockRejectedValueOnce(new Error('pickFiles canceled.'))
  expect(await pickTextFile(100)).toBe('{"a":"ñ"}')
  expect(await pickTextFile(100)).toBeNull()
})

it('uno demasiado grande no se lee, lo diga antes o después', async () => {
  pickFiles.mockResolvedValueOnce(file('x', 101)).mockResolvedValueOnce(file('x'.repeat(101), 0))
  await expect(pickTextFile(100)).rejects.toBeInstanceOf(FileTooBig)
  await expect(pickTextFile(100)).rejects.toBeInstanceOf(FileTooBig)
})

it('entiende lo que guarda PowerShell', () => {
  const utf16 = new Uint8Array([0xff, 0xfe, ...[...'{ñ}'].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])])
  expect(decodeText(utf16)).toBe('{ñ}')
  expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x7b]))).toBe('{')
})
