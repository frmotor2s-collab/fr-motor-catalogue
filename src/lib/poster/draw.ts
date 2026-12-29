import { contentBox, detectBackground } from "@/lib/image-fit"
import { WHATSAPP_PATH } from "@/lib/whatsapp-glyph"

import type { PosterDocuments, PosterFact, PosterPlan } from "./content"

/** A5 (148 × 210 mm) at 300 dpi. */
export const POSTER_W = 1748
export const POSTER_H = 2480

// Website colours (globals.css): ink and brand red
const INK = "#0b0d10"
const RED = "#d32027"
const GOLD = "#d9a441"
const GREY = "#6b7280"

export type PosterData = {
  title: string
  brand: string
  /** Small labels above the photo (stock status, promotion). */
  tags: { text: string; tone: "green" | "amber" | "red" }[]
  heroAmount: string | null
  heroNote: string
  facts: PosterFact[]
  plans: PosterPlan[]
  sharedGifts: string[]
  sharedGiftsTitle: string
  documents: PosterDocuments[]
  phone: string
  businessName: string
  address: string
  /** Square QR matrix (true = dark), or null. */
  qr: boolean[][] | null
  issuedOn: string
}

export type PosterImages = { motors: HTMLImageElement[]; logo: HTMLImageElement | null }

type Ctx = CanvasRenderingContext2D
type TextOptions = { size: number; weight?: number; color?: string; align?: CanvasTextAlign; maxWidth?: number; clip?: boolean }

/** Loads an image that may be read back from the canvas; null when it cannot be loaded. */
export function loadPosterImage(src: string | null): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null)
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/** Draws the whole poster. Layout units are pixels at 300 dpi. */
export function drawPoster(ctx: Ctx, data: PosterData, images: PosterImages, fontFamily: string) {
  const setFont = (o: TextOptions, size = o.size) => {
    ctx.font = `${o.weight ?? 500} ${size}px ${fontFamily}`
  }
  /** Draws one line, shrinking it to fit maxWidth (`clip`: shrink a little, then cut with "…"). Returns the width used. */
  const text = (value: string, x: number, y: number, o: TextOptions): number => {
    setFont(o)
    let size = o.size
    let width = ctx.measureText(value).width
    if (o.maxWidth && width > o.maxWidth) {
      size = Math.max(Math.floor((size * o.maxWidth) / width), o.clip ? Math.floor(size * 0.8) : 1)
      setFont(o, size)
      while (o.clip && value.length > 1 && ctx.measureText(value).width > o.maxWidth) value = `${value.slice(0, -2).trimEnd()}…`
      width = ctx.measureText(value).width
    }
    ctx.fillStyle = o.color ?? INK
    ctx.textAlign = o.align ?? "left"
    ctx.textBaseline = "alphabetic"
    ctx.fillText(value, x, y)
    return width
  }
  /** Wraps at spaces into at most three lines, centred vertically on `mid`. */
  const threeLines = (value: string, x: number, mid: number, lineHeight: number, o: TextOptions & { maxWidth: number }) => {
    setFont(o)
    const lines: string[] = []
    for (const word of value.split(" ")) {
      const last = lines.at(-1)
      if (last !== undefined && (lines.length === 3 || ctx.measureText(`${last} ${word}`).width <= o.maxWidth)) lines[lines.length - 1] = `${last} ${word}`
      else lines.push(word)
    }
    const top = mid - ((lines.length - 1) * lineHeight) / 2 + o.size * 0.35
    lines.forEach((l, i) => text(l, x, top + i * lineHeight, o))
  }
  const panel = (x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, stroke?: string, shadow = false) => {
    ctx.save()
    if (shadow) {
      ctx.shadowColor = "rgba(10, 24, 54, 0.22)"
      ctx.shadowBlur = 28
      ctx.shadowOffsetY = 8
    }
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    ctx.fillStyle = fill
    ctx.fill()
    ctx.restore()
    if (stroke) {
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, r)
      ctx.strokeStyle = stroke
      ctx.lineWidth = 4
      ctx.stroke()
    }
  }
  const line = (x1: number, y1: number, x2: number, y2: number, color: string, width = 3) => {
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }

  const M = 80 // side margin
  const W = POSTER_W - 2 * M
  const right = POSTER_W - M
  ctx.clearRect(0, 0, POSTER_W, POSTER_H)
  ctx.fillStyle = "#ffffff"
  ctx.fillRect(0, 0, POSTER_W, POSTER_H)
  drawStage(ctx)

  // Heading and shop logo
  const logoW = 340
  const kicker = text("KIRAAN LOAN MOTOSIKAL", M, 116, { size: 38, weight: 700 })
  ctx.fillStyle = RED
  ctx.fillRect(M, 138, 96, 8)
  text(data.brand, M + kicker + 24, 116, { size: 38, weight: 700, color: RED, maxWidth: 420, clip: true })
  text(data.title, M, 276, { size: 140, weight: 900, maxWidth: W - logoW - 50 })
  if (images.logo) {
    const s = Math.min(logoW / images.logo.naturalWidth, 180 / images.logo.naturalHeight)
    const w = images.logo.naturalWidth * s
    ctx.drawImage(images.logo, right - w, 72, w, images.logo.naturalHeight * s)
  } else {
    // Same two-colour wordmark as the website header
    const [first, ...rest] = data.businessName.split(" ")
    setFont({ size: 62, weight: 900 })
    const full = ctx.measureText(data.businessName).width
    const size = Math.floor(62 * Math.min(1, logoW / full))
    const w = text(rest.join(" "), right, 130, { size, weight: 900, color: RED, align: "right" })
    text(first, right - w - (rest.length ? size * 0.25 : 0), 130, { size, weight: 900, align: "right" })
  }

  // Stock / promotion labels
  let tagX = M
  for (const tag of data.tags) {
    const [fill, ink] = { green: ["#dcfce7", "#166534"], amber: ["#fef3c7", "#92400e"], red: [RED, "#ffffff"] }[tag.tone]
    setFont({ size: 32, weight: 700 })
    const w = Math.min(560, ctx.measureText(tag.text).width + 56)
    if (tagX + w > right) break
    panel(tagX, 322, w, 62, 31, fill)
    text(tag.text, tagX + 28, 364, { size: 32, weight: 700, color: ink, maxWidth: w - 56, clip: true })
    tagX += w + 18
  }

  if (images.motors.length <= 1) {
    if (images.motors[0]) drawMotor(ctx, images.motors[0], { x: 250, y: 330, w: POSTER_W - 500, h: 650 })
  } else {
    // Several colours in a row, all standing on the same line below the labels
    const gap = 26
    const count = images.motors.length
    const w = (W - gap * (count - 1)) / count
    const h = count === 2 ? 560 : 520
    images.motors.forEach((img, i) => drawMotor(ctx, img, { x: M + i * (w + gap), y: 966 - h, w, h }, true))
  }

  // Lowest instalment + prices
  let y = 1000
  const heroH = 284
  panel(M, y, W, heroH, 36, "#ffffff", undefined, true)
  const split = M + W / 2
  text("Bulanan serendah", M + 60, y + 62, { size: 38, weight: 700 })
  if (data.heroAmount) {
    const rm = text("RM", M + 60, y + 202, { size: 80, weight: 800, color: RED })
    const amount = text(data.heroAmount, M + 68 + rm, y + 202, { size: 172, weight: 900, color: RED, maxWidth: 440 })
    text("sebulan", M + 88 + rm + amount, y + 202, { size: 34, color: GREY })
  }
  text(data.heroNote, M + 60, y + 252, { size: 31, weight: 600, maxWidth: W / 2 - 100 })
  line(split, y + 36, split, y + heroH - 36, "#d1d5db")
  const factH = Math.min(62, (heroH - 28) / Math.max(1, data.facts.length))
  const factsY = y + (heroH - factH * data.facts.length) / 2
  data.facts.forEach((f, i) => {
    const mid = factsY + factH * i + factH / 2
    if (i > 0) line(split + 44, mid - factH / 2, right - 44, mid - factH / 2, "#e5e7eb", 2)
    text(f.label, split + 44, mid + 11, { size: 31, weight: 600, color: "#3f3f46", maxWidth: 330 })
    const w = text(f.value, right - 44, mid + 13, { size: 37, weight: 800, align: "right", maxWidth: 330, color: f.highlight ? RED : f.strike ? GREY : INK })
    if (f.strike) line(right - 48 - w, mid, right - 40, mid, GREY, 4)
  })

  // Loan documents, one column per type of job
  y += heroH + 22
  const docsH = 268
  panel(M, y, W, docsH, 28, "#f4f4f5", "#e4e4e7")
  text("DOKUMEN DIPERLUKAN", M + 32, y + 44, { size: 28, weight: 800, color: RED })
  // The self-employed column has the longest lines
  const widths = [0.31, 0.25, 0.44].map((f) => f * (W - 32))
  let docX = M + 32
  data.documents.forEach((d, i) => {
    const w = widths[i]
    if (i > 0) line(docX - 20, y + 66, docX - 20, y + docsH - 24, "#d4d4d8")
    text(d.title, docX, y + 94, { size: 36, weight: 800, maxWidth: w - 44 })
    d.items.forEach((item, k) => {
      const base = y + 136 + k * 38
      tick(ctx, docX, base - 20, 22)
      text(item, docX + 36, base, { size: 29, weight: 600, maxWidth: w - 76 })
    })
    if (d.note) text(d.note, docX + 36, y + 136 + d.items.length * 38 - 4, { size: 25, color: GREY, maxWidth: w - 76 })
    docX += w
  })

  // Footer (drawn upwards from the bottom so the plan cards get the rest)
  const footerH = 176
  const footerY = POSTER_H - 74 - footerH
  const qrSize = data.qr ? footerH : 0
  const barW = W - (qrSize ? qrSize + 22 : 0)
  const bar = ctx.createLinearGradient(M, 0, M + barW, 0)
  bar.addColorStop(0, INK)
  bar.addColorStop(1, "#2a3038")
  panel(M, footerY, barW, footerH, 28, bar)
  whatsappIcon(ctx, M + 34, footerY + 36, 104)
  text("WhatsApp kami sekarang", M + 172, footerY + 60, { size: 42, weight: 700, color: "#d4d4d8", maxWidth: barW - 210 })
  text(data.phone, M + 170, footerY + 146, { size: 100, weight: 900, color: "#ffffff", maxWidth: data.address ? 700 : barW - 210 })
  if (data.address) {
    line(M + 910, footerY + 40, M + 910, footerY + footerH - 40, "#52525b")
    threeLines(data.address, M + 944, footerY + footerH / 2, 40, { size: 30, weight: 600, color: "#ffffff", maxWidth: barW - 944 - 30 })
  }
  if (data.qr) {
    const qx = right - qrSize
    panel(qx, footerY, qrSize, qrSize, 16, "#ffffff", INK)
    const n = data.qr.length
    const unit = Math.floor((qrSize - 28) / n)
    const off = (qrSize - unit * n) / 2
    ctx.fillStyle = INK
    data.qr.forEach((row, ry) => row.forEach((dark, rx) => {
      if (dark) ctx.fillRect(Math.round(qx + off) + rx * unit, Math.round(footerY + off) + ry * unit, unit, unit)
    }))
  }
  text(`Anggaran sahaja, tertakluk kepada kelulusan dan terma penyedia pembiayaan. Harga pada ${data.issuedOn}.`, M, POSTER_H - 24, { size: 25, color: GREY, maxWidth: data.qr ? W - 210 : W })
  if (data.qr) text("Imbas: info motor", right, POSTER_H - 24, { size: 23, weight: 700, align: "right" })

  // Plan cards, side by side
  y += docsH + 46
  const bottom = footerY - 26
  const sharedH = data.sharedGifts.length > 0 ? 176 : 0
  const n = Math.max(1, data.plans.length)
  const gap = 24
  const cardW = (W - gap * (n - 1)) / n
  const cardH = bottom - y - (sharedH ? sharedH + 20 : 0)
  // Same gift area on every card, so the durations line up across the plans
  const giftCount = Math.max(0, ...data.plans.map((p) => p.gifts.length))
  const giftsH = giftCount > 0 ? 62 + giftCount * 42 + 14 : 0
  data.plans.forEach((plan, i) => {
    const x = M + i * (cardW + gap)
    const headH = 112
    panel(x, y, cardW, cardH, 28, "#ffffff", undefined, true)
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(x, y, cardW, cardH, 28)
    ctx.clip()
    const head = ctx.createLinearGradient(x, y, x + cardW, y + headH)
    head.addColorStop(0, plan.cheapest ? RED : INK)
    head.addColorStop(1, plan.cheapest ? "#a8161c" : "#2a3038")
    ctx.fillStyle = head
    ctx.fillRect(x, y, cardW, headH)
    ctx.restore()
    const tw = text(plan.title, x + 32, y + 73, { size: 54, weight: 900, color: "#ffffff", maxWidth: cardW * 0.52 })
    text(plan.subtitle, x + cardW - 28, y + 71, { size: 30, weight: 600, color: "#f4f4f5", align: "right", maxWidth: cardW - tw - 84 })

    const rowsH = cardH - headH - giftsH - 12
    const rowH = Math.min(150, rowsH / Math.max(1, plan.tenures.length))
    const startY = y + headH + 6 + (rowsH - rowH * plan.tenures.length) / 2
    plan.tenures.forEach((t, k) => {
      const mid = startY + rowH * k + rowH / 2
      if (k > 0) line(x + 28, mid - rowH / 2, x + cardW - 28, mid - rowH / 2, "#e5e7eb", 2)
      calendarIcon(ctx, x + 32, mid - 20, 40)
      text(t.label, x + 90, mid + 13, { size: 36, weight: 700, maxWidth: cardW * 0.32 })
      if (t.amount === null) return void text("—", x + cardW - 32, mid + 13, { size: 40, color: GREY, align: "right" })
      const per = text("/bln", x + cardW - 28, mid + 16, { size: 26, weight: 600, color: GREY, align: "right" })
      const aw2 = text(t.amount, x + cardW - 34 - per, mid + 18, { size: k === 0 ? 62 : 50, weight: 900, color: k === 0 ? RED : INK, align: "right", maxWidth: cardW * 0.36 })
      text("RM", x + cardW - 40 - per - aw2, mid + 18, { size: 28, weight: 800, color: k === 0 ? RED : INK, align: "right" })
    })
    if (plan.gifts.length > 0) {
      const gy = y + cardH - giftsH
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(x, y, cardW, cardH, 28)
      ctx.clip()
      ctx.fillStyle = "#fef2f2"
      ctx.fillRect(x, gy, cardW, giftsH)
      ctx.restore()
      text("HADIAH PERCUMA", x + 32, gy + 44, { size: 27, weight: 800, color: RED })
      plan.gifts.forEach((g, k) => {
        const base = gy + 86 + k * 42
        if (!g.startsWith("+ ")) tick(ctx, x + 32, base - 21, 24)
        text(g, x + 70, base, { size: 30, weight: 600, maxWidth: cardW - 96, clip: true })
      })
    }
    ctx.beginPath()
    ctx.roundRect(x, y, cardW, cardH, 28)
    ctx.strokeStyle = plan.cheapest ? RED : "#d4d4d8"
    ctx.lineWidth = plan.cheapest ? 6 : 3
    ctx.stroke()
    if (plan.cheapest) {
      const bw = 262
      const bx = x + (cardW - bw) / 2
      panel(bx, y - 26, bw, 50, 25, "#f6d98f", GOLD)
      star(ctx, bx + 36, y - 1, 16)
      text("Paling jimat", bx + 62, y + 10, { size: 31, weight: 800 })
    }
  })

  if (sharedH) {
    const gy = bottom - sharedH
    panel(M, gy, W, sharedH, 28, "#fef2f2", "#fecaca")
    text(data.sharedGiftsTitle.toUpperCase(), M + 36, gy + 50, { size: 30, weight: 800, color: RED })
    const cols = 3
    const colW = (W - 72) / cols
    data.sharedGifts.slice(0, cols * 2).forEach((g, k) => {
      const x = M + 36 + (k % cols) * colW
      const base = gy + 100 + Math.floor(k / cols) * 46
      if (!g.startsWith("+ ")) tick(ctx, x, base - 21, 24)
      text(g, x + 38, base, { size: 31, weight: 600, maxWidth: colW - 58, clip: true })
    })
  }
}

/** Bright showroom background behind the motorcycle. */
function drawStage(ctx: Ctx) {
  const bottom = 1200
  const horizon = 800
  const wall = ctx.createLinearGradient(0, 0, 0, horizon)
  wall.addColorStop(0, "#ffffff")
  wall.addColorStop(1, "#eceff5")
  ctx.fillStyle = wall
  ctx.fillRect(0, 0, POSTER_W, horizon)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 300, POSTER_W, horizon - 300)
  ctx.clip()
  // Light beams running to the centre on both sides
  for (const side of [-1, 1]) {
    const edge = side < 0 ? 0 : POSTER_W
    for (let i = 0; i < 7; i++) {
      const y0 = 330 + i * 86
      const inner = POSTER_W / 2 + side * 330
      const beam = ctx.createLinearGradient(edge, 0, inner, 0)
      beam.addColorStop(0, i % 2 ? "rgba(203, 190, 172, 0.55)" : "rgba(176, 186, 204, 0.5)")
      beam.addColorStop(1, "rgba(255, 255, 255, 0)")
      ctx.fillStyle = beam
      ctx.beginPath()
      ctx.moveTo(edge, y0)
      ctx.lineTo(edge, y0 + 34)
      ctx.lineTo(inner, 620 + i * 22 + 6)
      ctx.lineTo(inner, 620 + i * 22)
      ctx.fill()
    }
  }
  ctx.restore()
  const floor = ctx.createLinearGradient(0, horizon, 0, bottom)
  floor.addColorStop(0, "#d5dae4")
  floor.addColorStop(0.35, "#f1f3f7")
  floor.addColorStop(1, "#ffffff")
  ctx.fillStyle = floor
  ctx.fillRect(0, horizon, POSTER_W, bottom - horizon)
  const glow = ctx.createRadialGradient(POSTER_W / 2, 660, 80, POSTER_W / 2, 660, 740)
  glow.addColorStop(0, "rgba(255, 255, 255, 1)")
  glow.addColorStop(0.55, "rgba(255, 255, 255, 0.85)")
  glow.addColorStop(1, "rgba(255, 255, 255, 0)")
  ctx.fillStyle = glow
  ctx.fillRect(0, 250, POSTER_W, bottom - 250)
}

/**
 * Photos on a plain light background are trimmed and blended into the
 * showroom; any other photo is shown whole in a rounded frame.
 */
function drawMotor(ctx: Ctx, img: HTMLImageElement, area: { x: number; y: number; w: number; h: number }, standOnFloor = false) {
  const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.round(img.naturalWidth * scale)
  const h = Math.round(img.naturalHeight * scale)
  const work = document.createElement("canvas")
  work.width = w
  work.height = h
  const wctx = work.getContext("2d", { willReadFrequently: true })!
  wctx.drawImage(img, 0, 0, w, h)
  const pixels = wctx.getImageData(0, 0, w, h)
  const bg = detectBackground(pixels.data, w, h)
  const transparent = bg !== null && bg[3] < 16
  const light = bg !== null && !transparent && Math.min(bg[0], bg[1], bg[2]) >= 225
  const box = bg && (light || transparent) ? contentBox(pixels.data, w, h, bg) : null

  const fit = (sw: number, sh: number) => {
    const s = Math.min(area.w / sw, area.h / sh)
    return { w: sw * s, h: sh * s, x: area.x + (area.w - sw * s) / 2, y: area.y + (area.h - sh * s) * (standOnFloor ? 1 : 0.5) }
  }
  if (!box) {
    const d = fit(w, h)
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(d.x, d.y, d.w, d.h, 32)
    ctx.clip()
    ctx.drawImage(work, d.x, d.y, d.w, d.h)
    ctx.restore()
    return
  }
  if (light) {
    // Lift the background to pure white so that "multiply" makes it disappear
    const p = pixels.data
    for (let i = 0; i < p.length; i += 4) {
      for (let c = 0; c < 3; c++) p[i + c] = Math.min(255, (p[i + c] * 255) / (bg![c] - 3))
    }
    if (box) fadeFloorShadow(p, w, box)
    wctx.putImageData(pixels, 0, 0)
  }
  const d = fit(box.w, box.h)
  // Soft shadow so the wheels stand on the floor
  ctx.save()
  ctx.translate(d.x + d.w / 2, d.y + d.h - 14)
  ctx.scale(1, 0.09)
  const shade = ctx.createRadialGradient(0, 0, 20, 0, 0, d.w / 2)
  shade.addColorStop(0, "rgba(15, 23, 42, 0.3)")
  shade.addColorStop(1, "rgba(15, 23, 42, 0)")
  ctx.fillStyle = shade
  ctx.beginPath()
  ctx.arc(0, 0, d.w / 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  ctx.save()
  if (light) ctx.globalCompositeOperation = "multiply"
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(work, box.x, box.y, box.w, box.h, d.x, d.y, d.w, d.h)
  ctx.restore()
}

/**
 * Catalogue photos often have a soft floor shadow that was cut off by the
 * trim. Fade the light grey pixels near the lower edges so no straight line
 * shows; dark pixels (tyres) are left alone.
 */
function fadeFloorShadow(p: Uint8ClampedArray, w: number, box: { x: number; y: number; w: number; h: number }) {
  const reach = box.w * 0.14
  const drop = box.h * 0.05
  for (let y = box.y + Math.floor(box.h * 0.65); y < box.y + box.h; y++) {
    for (let x = box.x; x < box.x + box.w; x++) {
      const near = Math.min((x - box.x) / reach, (box.x + box.w - 1 - x) / reach, (box.y + box.h - 1 - y) / drop, 1)
      if (near >= 1) continue
      const i = (y * w + x) * 4
      const min = Math.min(p[i], p[i + 1], p[i + 2])
      const max = Math.max(p[i], p[i + 1], p[i + 2])
      if (max - min > 20) continue
      // 0 for dark pixels, 1 for light ones, gradual in between
      const light = Math.min(1, Math.max(0, (min - 110) / 70))
      const k = (1 - near) * light
      for (let c = 0; c < 3; c++) p[i + c] += (255 - p[i + c]) * k
    }
  }
}

function tick(ctx: Ctx, x: number, y: number, s: number) {
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(x, y + s * 0.55)
  ctx.lineTo(x + s * 0.38, y + s * 0.9)
  ctx.lineTo(x + s, y + s * 0.12)
  ctx.strokeStyle = RED
  ctx.lineWidth = 6
  ctx.lineCap = "round"
  ctx.lineJoin = "round"
  ctx.stroke()
  ctx.restore()
}

function calendarIcon(ctx: Ctx, x: number, y: number, s: number) {
  ctx.save()
  ctx.strokeStyle = INK
  ctx.fillStyle = INK
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.roundRect(x, y + 4, s, s - 4, 7)
  ctx.stroke()
  ctx.fillRect(x, y + 10, s, 7)
  ctx.fillRect(x + s * 0.22, y - 3, 5, 12)
  ctx.fillRect(x + s * 0.66, y - 3, 5, 12)
  ctx.restore()
}

function star(ctx: Ctx, cx: number, cy: number, r: number) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const d = i % 2 ? r * 0.42 : r
    ctx.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d)
  }
  ctx.closePath()
  ctx.fillStyle = "#e8940c"
  ctx.fill()
}

function whatsappIcon(ctx: Ctx, x: number, y: number, s: number) {
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, s, s, s * 0.24)
  ctx.fillStyle = "#25d366"
  ctx.fill()
  ctx.translate(x + s * 0.17, y + s * 0.17)
  ctx.scale((s * 0.66) / 24, (s * 0.66) / 24)
  ctx.fillStyle = "#ffffff"
  ctx.fill(new Path2D(WHATSAPP_PATH))
  ctx.restore()
}
