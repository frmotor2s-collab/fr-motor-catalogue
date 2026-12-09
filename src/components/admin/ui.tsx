// Small, dependency-free UI primitives for the admin area.
import { cn } from "@/lib/utils"

export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm", className)} {...p} />
}

export function PageTitle({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-black text-zinc-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-zinc-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

const btn = {
  primary: "bg-zinc-900 text-white hover:bg-zinc-700",
  secondary: "border border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-50",
  danger: "bg-red-600 text-white hover:bg-red-700",
  ghost: "text-zinc-700 hover:bg-zinc-100",
}
export type ButtonVariant = keyof typeof btn

export function buttonClass(variant: ButtonVariant = "primary", size: "sm" | "md" = "md") {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
    size === "md" ? "min-h-11 px-4 text-sm" : "min-h-9 px-3 text-xs",
    btn[variant]
  )
}

export function Button({ variant = "primary", size = "md", className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: "sm" | "md" }) {
  return <button className={cn(buttonClass(variant, size), className)} {...p} />
}

export const inputClass =
  "min-h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-sm outline-none focus:border-zinc-900 aria-[invalid=true]:border-red-500"

export function Field({ label, name, error, hint, children, className }: {
  label: string; name: string; error?: string; hint?: string; children: React.ReactNode; className?: string
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={name} className="block text-sm font-semibold text-zinc-800">{label}</label>
      {children}
      {hint && !error && <p className="text-xs text-zinc-500">{hint}</p>}
      {error && <p className="text-xs font-medium text-red-600" id={`${name}-error`}>{error}</p>}
    </div>
  )
}

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string; error?: string; hint?: string; wrapperClassName?: string }
export function TextField({ label, name, error, hint, wrapperClassName, className, ...p }: InputProps) {
  return (
    <Field label={label} name={name} error={error} hint={hint} className={wrapperClassName}>
      <input id={name} name={name} aria-invalid={Boolean(error)} aria-describedby={error ? `${name}-error` : undefined}
        className={cn(inputClass, className)} {...p} />
    </Field>
  )
}

type AreaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; name: string; error?: string; hint?: string; wrapperClassName?: string }
export function TextAreaField({ label, name, error, hint, wrapperClassName, className, ...p }: AreaProps) {
  return (
    <Field label={label} name={name} error={error} hint={hint} className={wrapperClassName}>
      <textarea id={name} name={name} aria-invalid={Boolean(error)} rows={4}
        className={cn(inputClass, "py-2", className)} {...p} />
    </Field>
  )
}

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; name: string; error?: string; hint?: string; wrapperClassName?: string }
export function SelectField({ label, name, error, hint, wrapperClassName, className, children, ...p }: SelectProps) {
  return (
    <Field label={label} name={name} error={error} hint={hint} className={wrapperClassName}>
      <select id={name} name={name} aria-invalid={Boolean(error)} className={cn(inputClass, className)} {...p}>{children}</select>
    </Field>
  )
}

export function CheckboxField({ label, name, defaultChecked, hint }: { label: string; name: string; defaultChecked?: boolean; hint?: string }) {
  return (
    <label className="flex min-h-11 items-start gap-3 rounded-xl border border-zinc-200 px-3 py-2.5">
      <input type="checkbox" name={name} value="1" defaultChecked={defaultChecked} className="mt-0.5 size-5 accent-zinc-900" />
      <span>
        <span className="block text-sm font-semibold text-zinc-800">{label}</span>
        {hint && <span className="block text-xs text-zinc-500">{hint}</span>}
      </span>
    </label>
  )
}

export function Badge({ tone = "zinc", children }: { tone?: "zinc" | "green" | "red" | "amber" | "blue"; children: React.ReactNode }) {
  const tones = {
    zinc: "bg-zinc-100 text-zinc-700",
    green: "bg-green-100 text-green-800",
    red: "bg-red-100 text-red-800",
    amber: "bg-amber-100 text-amber-800",
    blue: "bg-blue-100 text-blue-800",
  }
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", tones[tone])}>{children}</span>
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-zinc-300 p-10 text-center">
      <p className="font-semibold text-zinc-800">{title}</p>
      {children && <div className="mt-2 text-sm text-zinc-500">{children}</div>}
    </div>
  )
}
