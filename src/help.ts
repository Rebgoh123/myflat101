// Small things used in many places.
export const nap = (ms = 0) => new Promise<void>(ok => setTimeout(ok, ms))
/** Saves something as a file. Text is taken as the address of something already made. */
export function saveFile(name: string, data: string | Blob) { const a = document.createElement('a'), made = typeof data !== 'string'; a.href = made ? URL.createObjectURL(data) : data; a.download = name; a.click(); if (made) setTimeout(() => URL.revokeObjectURL(a.href), 60000) }
/** Text from outside: one line, no hidden signs, at most `n` letters. */
export const tidy = (v: unknown, n: number) => typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, n) : ''
