"use client";

import Image from "next/image";
import { ArrowLeft, ArrowRight, Loader2, Star, Trash2, Upload } from "lucide-react";
import { useRef, useState, useTransition } from "react";

import { FormMessage } from "@/components/admin/form-status";
import { Badge, Button, inputClass } from "@/components/admin/ui";
import { prepareAndUpload } from "@/components/admin/image-upload";
import type { ActionState } from "@/lib/action-state";

import {
  deleteImage,
  moveImage,
  registerImage,
  setPrimaryImage,
  updateImageAlt,
} from "./image-actions";

export type AdminImage = { id: string; url: string; alt: string; isPrimary: boolean };

export function ImageManager({
  motorcycleId,
  name,
  images,
}: {
  motorcycleId: string;
  name: string;
  images: AdminImage[];
}) {
  const [status, setStatus] = useState<ActionState>({ ok: false, message: "" });
  const [uploading, setUploading] = useState(false);
  const [autoFit, setAutoFit] = useState(true);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    const errors: string[] = [];
    let done = 0;
    let fitted = 0;
    for (const file of Array.from(files).slice(0, 10)) {
      const up = await prepareAndUpload(file, `motorcycles/${motorcycleId}`, { autoFit });
      if ("error" in up) {
        errors.push(up.error);
        continue;
      }
      const res = await registerImage({
        motorcycleId,
        path: up.path,
        width: up.width,
        height: up.height,
        alt: name,
      });
      if (res.ok) {
        done++;
        if (up.fitted) fitted++;
      } else errors.push(`${file.name}: ${res.message}`);
    }
    const fitNote = autoFit
      ? ` ${fitted} dilaraskan automatik (auto-fit 4:3)${fitted < done ? "; yang lain berlatar gambar sebenar, jadi tidak diubah" : ""}.`
      : "";
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    setStatus(
      errors.length
        ? { ok: false, message: `${done} berjaya.${fitNote} ${errors.join(" ")}` }
        : { ok: true, message: `${done} gambar dimuat naik.${fitNote}` },
    );
  }

  const run = (fn: () => Promise<ActionState>) =>
    start(async () => {
      const r = await fn();
      if (r.message) setStatus(r);
    });

  return (
    <div className="space-y-4">
      <FormMessage state={status} />
      <p className="text-xs text-zinc-500">
        Muat naik gambar yang anda miliki atau mendapat kebenaran untuk digunakan. JPG, PNG, WebP
        atau AVIF; gambar besar dikecilkan secara automatik.
      </p>
      <label className="flex min-h-11 items-start gap-3 rounded-xl border border-zinc-200 px-3 py-2.5">
        <input
          type="checkbox"
          checked={autoFit}
          onChange={(e) => setAutoFit(e.target.checked)}
          className="mt-0.5 size-5 accent-zinc-900"
          data-testid="auto-fit"
        />
        <span>
          <span className="block text-sm font-semibold text-zinc-800">
            Auto-fit gambar (disyorkan)
          </span>
          <span className="block text-xs text-zinc-500">
            Untuk gambar berlatar kosong (putih/kelabu/telus): ruang kosong dibuang dan motor
            diletak di tengah bingkai 4:3 supaya nampak besar dan seragam. Motor tidak dipotong.
            Gambar berlatar pemandangan tidak diubah.
          </span>
        </span>
      </label>
      <label
        className={`flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-300 p-4 text-sm text-zinc-600 hover:border-zinc-500 ${uploading ? "pointer-events-none opacity-60" : ""}`}
      >
        {uploading ? <Loader2 className="size-6 animate-spin" /> : <Upload className="size-6" />}
        {uploading ? "Memuat naik…" : "Klik untuk pilih gambar (boleh pilih beberapa)"}
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          multiple
          className="sr-only"
          onChange={(e) => void onFiles(e.target.files)}
          data-testid="image-input"
        />
      </label>

      {images.length === 0 ? (
        <p className="text-sm text-zinc-500">
          Belum ada gambar. Laman awam memaparkan ruang kosong neutral sehingga gambar dimuat naik.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((img, i) => (
            <li key={img.id} className="rounded-xl border border-zinc-200 p-3">
              <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-zinc-100 bg-white">
                <Image src={img.url} alt={img.alt} fill sizes="300px" className="object-contain" />
                {img.isPrimary && (
                  <span className="absolute top-2 left-2">
                    <Badge tone="blue">Gambar utama</Badge>
                  </span>
                )}
              </div>
              {/* Like every image action, the alt text is saved immediately (on leaving the field). */}
              <input
                name="alt"
                defaultValue={img.alt}
                maxLength={200}
                aria-label="Teks alternatif"
                placeholder="Teks alternatif (disimpan automatik)"
                className={`${inputClass} mt-2 min-h-9 text-xs`}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
                onBlur={(e) => {
                  const v = e.currentTarget.value;
                  if (v !== img.alt) run(() => updateImageAlt(img.id, motorcycleId, v));
                }}
              />
              <div className="mt-2 flex flex-wrap gap-1">
                {!img.isPrimary && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={pending}
                    onClick={() => run(() => setPrimaryImage(img.id, motorcycleId))}
                  >
                    <Star className="size-3.5" /> Jadikan utama
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={pending || i === 0}
                  onClick={() => run(() => moveImage(img.id, motorcycleId, -1))}
                  aria-label="Ke kiri"
                >
                  <ArrowLeft className="size-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={pending || i === images.length - 1}
                  onClick={() => run(() => moveImage(img.id, motorcycleId, 1))}
                  aria-label="Ke kanan"
                >
                  <ArrowRight className="size-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  className="text-red-600"
                  onClick={() => {
                    if (confirm("Padam gambar ini? Fail akan dibuang daripada storan."))
                      run(() => deleteImage(img.id, motorcycleId));
                  }}
                >
                  <Trash2 className="size-3.5" /> Padam
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
