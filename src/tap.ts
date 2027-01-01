/** Fingers tap, mice click. */
export const tap = (t: string) => matchMedia('(pointer:coarse)').matches ? t.replace(/Click/g, 'Tap').replace(/\bclick\b/g, 'tap') : t
