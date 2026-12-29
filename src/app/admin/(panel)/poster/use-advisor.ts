"use client"

import { useCallback, useMemo, useSyncExternalStore } from "react"

export type Advisor = { name: string; role: string; trust: string; phone: string; photo: string | null }

const EVENT = "poster-advisor"
/** Used when the browser refuses to store (private mode, storage full). */
const memory = new Map<string, string>()

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  window.addEventListener("storage", onChange)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener("storage", onChange)
  }
}

function read(key: string): string | null {
  const kept = memory.get(key)
  if (kept !== undefined) return kept
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Sales advisor details, remembered in this browser only. `saved` is false when that is not possible. */
export function useAdvisor(key: string, defaults: Advisor): [Advisor, (a: Advisor) => void, boolean] {
  const raw = useSyncExternalStore(subscribe, () => read(key), () => null)
  const saved = useSyncExternalStore(subscribe, () => !memory.has(key), () => true)
  const { name, role, trust, phone, photo } = defaults
  const advisor = useMemo((): Advisor => {
    const base = { name, role, trust, phone, photo }
    if (!raw) return base
    try {
      const v = JSON.parse(raw) as Record<string, unknown>
      const str = (k: "name" | "role" | "trust" | "phone") => (typeof v[k] === "string" ? v[k] : base[k])
      return { name: str("name"), role: str("role"), trust: str("trust"), phone: str("phone"), photo: typeof v.photo === "string" ? v.photo : null }
    } catch {
      return base
    }
  }, [raw, name, role, trust, phone, photo])

  const save = useCallback((next: Advisor) => {
    const text = JSON.stringify(next)
    try {
      localStorage.setItem(key, text)
      memory.delete(key)
    } catch {
      memory.set(key, text)
    }
    window.dispatchEvent(new Event(EVENT))
  }, [key])
  return [advisor, save, saved]
}
