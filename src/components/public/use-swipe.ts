"use client"

import { useEffect, useRef } from "react"

import { lockAxis, swipeDirection } from "@/lib/swipe"

export type SwipeHandlers = {
  /** Return false to ignore a gesture that starts on this target. */
  shouldStart?: (e: PointerEvent) => boolean
  /** Horizontal drag in progress (px from the start; negative = left). */
  onDrag?: (dx: number) => void
  /** Released: +1 next, -1 previous, 0 nothing (snap back). */
  onEnd?: (dir: -1 | 0 | 1) => void
  /** Also follow mouse drags (off by default: desktop keeps clicks and text selection). */
  mouse?: boolean
}

/**
 * Horizontal swipe on an element, with Pointer Events.
 *
 * The element must have `touch-action: pan-y pinch-zoom` (Tailwind
 * `touch-pan-y touch-pinch-zoom`): the browser keeps vertical scrolling and
 * zoom, and leaves horizontal moves to us. When the browser takes a gesture
 * over for scrolling it sends `pointercancel` and we stop. After a real swipe
 * the following click is swallowed, so a swipe never opens a link.
 */
export function useSwipe<T extends HTMLElement>(handlers: SwipeHandlers) {
  const ref = useRef<T>(null)
  const latest = useRef(handlers)
  useEffect(() => { latest.current = handlers })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let start: { x: number; y: number; t: number; id: number } | null = null
    let axis: "x" | "y" | null = null
    let swallowClick = false

    const reset = () => { start = null; axis = null }
    let swallowTimer: ReturnType<typeof setTimeout> | undefined
    const down = (e: PointerEvent) => {
      swallowClick = false // a new press is never the tail of the previous swipe
      const h = latest.current
      if (!e.isPrimary || (e.pointerType === "mouse" && (!h.mouse || e.button !== 0))) return
      if (h.shouldStart && !h.shouldStart(e)) return
      start = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId }
      axis = null
    }
    const move = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return
      const dx = e.clientX - start.x
      const dy = e.clientY - start.y
      if (axis === null) {
        axis = lockAxis(dx, dy)
        if (axis === "y") { reset(); return } // a scroll: leave it to the browser
        if (axis === "x") {
          try { el.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ }
        }
      }
      if (axis === "x") {
        if (e.pointerType === "mouse") e.preventDefault()
        latest.current.onDrag?.(dx)
      }
    }
    const up = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return
      if (axis === "x") {
        const dx = e.clientX - start.x
        // the browser may fire a click right after the swipe: ignore that one only
        swallowClick = Math.abs(dx) > 8
        clearTimeout(swallowTimer)
        swallowTimer = setTimeout(() => { swallowClick = false }, 350)
        latest.current.onEnd?.(swipeDirection(dx, e.clientY - start.y, e.timeStamp - start.t))
      }
      reset()
    }
    const cancel = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return
      if (axis === "x") latest.current.onEnd?.(0)
      reset()
    }
    const click = (e: MouseEvent) => {
      if (swallowClick) { e.preventDefault(); e.stopPropagation(); swallowClick = false }
    }
    const dragStart = (e: DragEvent) => e.preventDefault() // no ghost-image dragging of photos

    el.addEventListener("pointerdown", down)
    el.addEventListener("pointermove", move)
    el.addEventListener("pointerup", up)
    el.addEventListener("pointercancel", cancel)
    el.addEventListener("click", click, true)
    el.addEventListener("dragstart", dragStart)
    return () => {
      clearTimeout(swallowTimer)
      el.removeEventListener("pointerdown", down)
      el.removeEventListener("pointermove", move)
      el.removeEventListener("pointerup", up)
      el.removeEventListener("pointercancel", cancel)
      el.removeEventListener("click", click, true)
      el.removeEventListener("dragstart", dragStart)
    }
  }, [])

  return ref
}
