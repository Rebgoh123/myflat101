/** Fingers tap, mice click. */
export const tap = (t: string) => matchMedia('(pointer:coarse)').matches ? t.replace(/Click/g, 'Tap').replace(/\bclick\b/g, 'tap') : t
/** Phones and tablets share little memory between everything that is open, so pictures of surfaces are kept to a size that still looks sharp there. */
export const PHONE = matchMedia('(pointer: coarse)').matches, SMALL = 1024
