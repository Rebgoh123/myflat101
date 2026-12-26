import { drawStone, SH, SW } from './stone'

onmessage = ({ data: { n, id, rgb } }: MessageEvent<{ n: number; id: string; rgb: number[] }>) => { try { const c = new OffscreenCanvas(SW, SH), q = new OffscreenCanvas(SW, SH); drawStone(id, rgb, c.getContext('2d')!, q.getContext('2d')!); const a = c.transferToImageBitmap(), b = q.transferToImageBitmap(); postMessage({ n, a, b }, { transfer: [a, b] }) } catch { postMessage({ n }) } }
