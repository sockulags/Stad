export type Guest = { id: string; name: string; x: number; z: number; yaw: number; walk: boolean }
export type Note = { id: string; name: string; text: string }
export type Packet = { map: string; person: Guest; say?: Note; exit?: boolean }
export function guest(p: Guest): boolean {
  return (
    !!p &&
    typeof p.id === 'string' &&
    /^[a-f0-9]{24}$/.test(p.id) &&
    typeof p.name === 'string' &&
    p.name.length > 0 &&
    p.name.length <= 24 &&
    [p.x, p.z, p.yaw].every((v) => Number.isFinite(v) && Math.abs(v) < 10000) &&
    typeof p.walk === 'boolean'
  )
}
