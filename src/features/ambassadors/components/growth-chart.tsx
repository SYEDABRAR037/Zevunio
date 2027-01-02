export type GrowthChartRow = { label: string; value: number };

export function GrowthChart({ title, description, rows }: { title: string; description: string; rows: GrowthChartRow[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return <figure className="rounded-2xl border border-slate-200 bg-white p-5">
    <figcaption>
      <h2 className="font-semibold text-brand-ink">{title}</h2>
      <p className="mt-1 text-sm text-slate-600">{description}</p>
    </figcaption>
    {rows.length === 0 ? <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No campaign activity to chart for this period.</p> : <div className="mt-4 space-y-3" aria-hidden="true">
      {rows.map((row) => <div key={row.label}>
        <div className="mb-1 flex justify-between gap-3 text-xs"><span className="truncate font-medium text-slate-700">{row.label}</span><span className="tabular-nums text-slate-500">{row.value.toLocaleString("en-IN")}</span></div>
        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-primary" style={{ width: `${Math.max(0, (row.value / max) * 100)}%` }}/></div>
      </div>)}
    </div>}
    {rows.length > 0 && <table className="sr-only"><caption>{title}. {description}</caption><thead><tr><th scope="col">Campaign</th><th scope="col">Visits</th></tr></thead><tbody>{rows.map((row) => <tr key={row.label}><th scope="row">{row.label}</th><td>{row.value}</td></tr>)}</tbody></table>}
  </figure>;
}
