import { createHash } from 'node:crypto'
import { analyze } from '../src/analyze.ts'
import { supported, excluded, type Building } from '../src/model.ts'

export const digest = (data: string | Buffer) =>
  createHash('sha256').update(data).digest('hex').slice(0, 16)
export const accept = (path: string) => supported.test(path) && !excluded.test(path)
export const maxBytes = 512 * 1024
export const limit = 800
export function describe(path: string, buffer: Buffer, paths: Set<string>): Building {
  return { ...analyze(path, buffer.toString('utf8'), paths), digest: digest(buffer) }
}
