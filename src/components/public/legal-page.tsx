export function LegalPage({ title, content, updatedAt }: { title: string; content: string; updatedAt: string }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
      <h1 className="text-3xl font-black text-ink">{title}</h1>
      {content ? (
        <div className="mt-6 leading-relaxed whitespace-pre-line text-zinc-700">{content}</div>
      ) : (
        <p className="mt-6 text-zinc-500">Kandungan halaman ini sedang dikemas kini.</p>
      )}
      <p className="mt-10 text-xs text-zinc-400">Dikemas kini: {new Date(updatedAt).toLocaleDateString("ms-MY")}</p>
    </div>
  )
}
