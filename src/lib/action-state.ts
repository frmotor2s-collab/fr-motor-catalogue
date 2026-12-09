export type ActionState = {
  ok: boolean
  message: string
  fieldErrors?: Record<string, string>
  /** Optional id of something created (e.g. new motorcycle). */
  id?: string
}

export const initialActionState: ActionState = { ok: false, message: "" }

/** Friendly message for common Postgres/PostgREST errors (never leaks internals). */
export function dbErrorMessage(error: { code?: string; message?: string } | null | undefined): string {
  if (!error) return "Ralat tidak diketahui."
  switch (error.code) {
    case "23505":
      return "Rekod pendua: slug atau jenama + model ini sudah wujud."
    case "23514":
      return error.message?.includes("Deposit") ? error.message : "Nilai tidak memenuhi syarat yang ditetapkan."
    case "42501":
      return "Anda tidak mempunyai kebenaran untuk tindakan ini."
    case "23503":
      return "Rekod berkaitan tidak dijumpai atau masih digunakan."
    case "P0001":
      return error.message ?? "Tindakan ditolak."
    default:
      return "Gagal menyimpan. Sila cuba lagi."
  }
}
