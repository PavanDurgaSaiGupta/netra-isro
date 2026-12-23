function tleChecksum(line: string): number {
  let sum = 0
  for (const ch of line.slice(0, 68)) {
    if (ch === '-') sum++
    else if (ch >= '0' && ch <= '9') sum += ch.charCodeAt(0) - 48
  }
  return sum % 10
}

export function validTLE(tle1: string, tle2: string, noradId?: number, strict = false): boolean {
  if (typeof tle1 !== 'string' || typeof tle2 !== 'string') return false
  if (
    tle1.length !== 69 ||
    tle2.length !== 69 ||
    !tle1.startsWith('1 ') ||
    !tle2.startsWith('2 ') ||
    tle1.slice(2, 7).trim() !== tle2.slice(2, 7).trim() ||
    (noradId !== undefined && Number(tle1.slice(2, 7)) !== noradId)
  )
    return false
  return !strict || (Number(tle1.slice(68)) === tleChecksum(tle1) && Number(tle2.slice(68)) === tleChecksum(tle2))
}
