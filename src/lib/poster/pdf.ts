/** A5 portrait in PDF points (148 × 210 mm). */
export const A5_PT = { w: 419.53, h: 595.28 }

/** One-page A5 PDF holding a single full-page JPEG. No library needed. */
export function jpegToA5Pdf(jpeg: Uint8Array, width: number, height: number): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder()
  const parts: Uint8Array[] = []
  const offsets: number[] = []
  let size = 0
  const push = (p: Uint8Array | string) => {
    const bytes = typeof p === "string" ? enc.encode(p) : p
    parts.push(bytes)
    size += bytes.length
  }
  const obj = (n: number, body: string) => {
    offsets[n] = size
    push(`${n} 0 obj\n${body}\nendobj\n`)
  }

  push("%PDF-1.4\n")
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>")
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>")
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A5_PT.w} ${A5_PT.h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`)
  offsets[4] = size
  push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`)
  push(jpeg)
  push("\nendstream\nendobj\n")
  const draw = `q ${A5_PT.w} 0 0 ${A5_PT.h} 0 0 cm /Im0 Do Q`
  obj(5, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`)
  const xref = size
  push(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => `${String(offsets[n]).padStart(10, "0")} 00000 n \n`).join("")}`)
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)

  const out = new Uint8Array(size)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}
