export function PortalPage({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <section>
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary-700">{eyebrow}</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-950">{title}</h1>
      <p className="mt-3 max-w-2xl leading-7 text-slate-600">{description}</p>
    </section>
  )
}
