import type { Attendance, Crew } from '@mera/supabase'

const CANVAS_W = 1080
const CANVAS_H = 1350
const MS_PER_PHOTO = 150 // 0.15s per photo (fast Reels pace)
const OVERLAY_SRC = '/shift-recap-4x5.png'

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function pickSupportedMime(): { mimeType: string; ext: 'mp4' | 'webm' } | null {
  if (typeof MediaRecorder === 'undefined') return null
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ]
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c
  }
  return { mimeType: '', ext: 'webm' }
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement) {
  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  if (!iw || !ih) return
  const scale = Math.max(CANVAS_W / iw, CANVAS_H / ih)
  const dw = iw * scale
  const dh = ih * scale
  const dx = (CANVAS_W - dw) / 2
  const dy = (CANVAS_H - dh) / 2
  ctx.drawImage(img, dx, dy, dw, dh)
}

export interface ShiftRecapVideoResult {
  photoCount: number
  ext?: 'mp4' | 'webm'
}

export async function downloadShiftRecapVideo(options: {
  crew: Crew
  crewAtt: Attendance[]
  fileSuffix: string
  onProgress?: (status: string) => void
}): Promise<ShiftRecapVideoResult> {
  const { crew, crewAtt, fileSuffix, onProgress } = options

  // 1. Collect all check-in & check-out photos chronologically
  const entries: Array<{ ts: number; url: string }> = []
  for (const a of crewAtt) {
    if (a.photo_in_url) {
      entries.push({ ts: new Date(a.clock_in).getTime(), url: a.photo_in_url })
    }
    if (a.photo_out_url) {
      const outTs = a.clock_out
        ? new Date(a.clock_out).getTime()
        : new Date(a.clock_in).getTime() + 1000
      entries.push({ ts: outTs, url: a.photo_out_url })
    }
  }
  entries.sort((a, b) => a.ts - b.ts)

  if (entries.length === 0) {
    return { photoCount: 0 }
  }

  const format = pickSupportedMime()
  if (!format) {
    throw new Error('Browser tidak mendukung perekaman video (MediaRecorder).')
  }

  // 2. Load 4:5 Shift Recap overlay + preload attendance photos in batches
  onProgress?.(`Memuat 0/${entries.length} foto…`)
  const overlayImg = await loadImage(OVERLAY_SRC)

  const loadedImages: HTMLImageElement[] = []
  const BATCH = 6
  for (let i = 0; i < entries.length; i += BATCH) {
    const slice = entries.slice(i, i + BATCH)
    const imgs = await Promise.all(slice.map((e) => loadImage(e.url)))
    for (const img of imgs) {
      if (img) loadedImages.push(img)
    }
    onProgress?.(`Memuat ${Math.min(i + BATCH, entries.length)}/${entries.length} foto…`)
  }

  if (loadedImages.length === 0) {
    return { photoCount: 0 }
  }

  // 3. Setup offscreen 1080x1350 canvas & MediaRecorder
  const canvas = document.createElement('canvas')
  canvas.width = CANVAS_W
  canvas.height = CANVAS_H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D tidak tersedia')

  const stream = canvas.captureStream(30)
  const recorderOptions: MediaRecorderOptions = { videoBitsPerSecond: 6_000_000 }
  if (format.mimeType) recorderOptions.mimeType = format.mimeType

  const recorder = new MediaRecorder(stream, recorderOptions)
  const chunks: BlobPart[] = []
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data)
  }

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: format.mimeType || 'video/webm' }))
    }
    recorder.onerror = () => reject(new Error('Gagal merekam video Shift Recap'))
  })

  // Draw first frame before starting recorder so frame 0 is never blank
  const renderFrame = (img: HTMLImageElement) => {
    ctx.fillStyle = '#111111'
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)
    drawCover(ctx, img)
    if (overlayImg) {
      ctx.drawImage(overlayImg, 0, 0, CANVAS_W, CANVAS_H)
    }
  }

  renderFrame(loadedImages[0])
  recorder.start()

  onProgress?.(`Merender video (${loadedImages.length} foto)…`)
  for (let i = 0; i < loadedImages.length; i++) {
    renderFrame(loadedImages[i])
    await new Promise((r) => window.setTimeout(r, MS_PER_PHOTO))
  }

  recorder.stop()
  stream.getTracks().forEach((t) => t.stop())

  const blob = await stopped
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `shift-recap-${crew.nama.replace(/\s+/g, '-').toLowerCase()}-${fileSuffix}.${format.ext}`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 5000)

  return { photoCount: loadedImages.length, ext: format.ext }
}
