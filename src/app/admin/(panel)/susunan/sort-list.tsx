"use client"

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { ArrowDown, ArrowUp, Bike, GripVertical, Loader2, RotateCcw } from "lucide-react"
import Image from "next/image"
import { useRef, useState, useTransition } from "react"

import { FormMessage } from "@/components/admin/form-status"
import { Button } from "@/components/admin/ui"
import { useUnsavedGuard } from "@/components/admin/use-unsaved-guard"
import type { ActionState } from "@/lib/action-state"

import { saveCatalogueOrder } from "./actions"

export type SortItem = { id: string; name: string; category: string; image: string | null }

function Row({ item, index, count, onMove, disabled }: {
  item: SortItem; index: number; count: number; onMove: (from: number, to: number) => void; disabled: boolean
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled })
  return (
    <li ref={setNodeRef} data-testid="sort-row" data-id={item.id}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-2 rounded-xl border bg-white p-2 sm:gap-3 ${isDragging ? "z-10 border-zinc-900 shadow-lg" : "border-zinc-200"}`}>
      <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners}
        aria-label={`Seret ${item.name}`} data-testid="drag-handle"
        className="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 active:cursor-grabbing">
        <GripVertical className="size-5" />
      </button>
      <span className="w-8 shrink-0 text-center text-lg font-black tabular-nums" data-testid="sort-position">{index + 1}</span>
      <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-zinc-100">
        {item.image ? <Image src={item.image} alt="" fill sizes="48px" className="object-contain" /> : <Bike className="size-5 text-zinc-400" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{item.name}</span>
        {item.category && <span className="block truncate text-xs text-zinc-500">{item.category}</span>}
      </span>
      <span className="flex shrink-0">
        <Button type="button" variant="ghost" size="sm" disabled={disabled || index === 0} onClick={() => onMove(index, index - 1)} aria-label={`Naikkan ${item.name}`}>
          <ArrowUp className="size-4" />
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={disabled || index === count - 1} onClick={() => onMove(index, index + 1)} aria-label={`Turunkan ${item.name}`}>
          <ArrowDown className="size-4" />
        </Button>
      </span>
    </li>
  )
}

/** Drag-and-drop (mouse, touch, keyboard) + up/down buttons. Saved with one button, atomically. */
export function SortList({ items: initial }: { items: SortItem[] }) {
  const [items, setItems] = useState(initial)
  const [saved, setSaved] = useState(initial.map((i) => i.id).join(","))
  const [status, setStatus] = useState<ActionState>({ ok: false, message: "" })
  const [pending, start] = useTransition()
  const busy = useRef(false)
  const dirty = items.map((i) => i.id).join(",") !== saved
  useUnsavedGuard(dirty)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return
    setItems((cur) => arrayMove(cur, from, to))
    setStatus({ ok: false, message: "" })
  }
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    move(items.findIndex((i) => i.id === active.id), items.findIndex((i) => i.id === over.id))
  }
  const save = () => {
    if (busy.current) return // no double submission
    busy.current = true
    const ids = items.map((i) => i.id)
    start(async () => {
      try {
        const r = await saveCatalogueOrder(ids)
        setStatus(r)
        if (r.ok) setSaved(ids.join(","))
      } catch {
        setStatus({ ok: false, message: "Sambungan bermasalah. Susunan belum disimpan; sila cuba lagi." })
      } finally {
        busy.current = false
      }
    })
  }

  return (
    <div className="space-y-4 pb-24">
      <FormMessage state={status} />
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <ol className="space-y-2" aria-label="Susunan katalog">
            {items.map((item, i) => <Row key={item.id} item={item} index={i} count={items.length} onMove={move} disabled={pending} />)}
          </ol>
        </SortableContext>
      </DndContext>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200 bg-white/95 px-4 py-3 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
          <p className={`text-sm font-medium ${dirty ? "text-amber-700" : "text-zinc-500"}`} role="status" data-testid="sort-dirty">
            {dirty ? "Susunan berubah — belum disimpan" : "Tiada perubahan"}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" disabled={!dirty || pending}
              onClick={() => { const byId = new Map(initial.map((i) => [i.id, i])); setItems(saved.split(",").map((id) => byId.get(id)!).filter(Boolean)) }}>
              <RotateCcw className="size-4" /> Batal
            </Button>
            <Button type="button" onClick={save} disabled={!dirty || pending}>
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {pending ? "Menyimpan…" : "Simpan Susunan"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
