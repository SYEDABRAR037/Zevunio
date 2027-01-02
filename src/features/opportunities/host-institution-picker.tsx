"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";

type Institution = { id: string; name: string; city: string | null; district: string | null; state: string | null };

export function HostInstitutionPicker({ onSelect, endpoint = "/api/opportunities/institutions", initialSelected = null }: { onSelect?: (institution: Institution | null) => void; endpoint?: string; initialSelected?: Institution | null }) {
  const [query, setQuery] = useState(initialSelected?.name ?? "");
  const [results, setResults] = useState<Institution[]>([]);
  const [selected, setSelected] = useState<Institution | null>(initialSelected);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    if (timer.current) clearTimeout(timer.current);
    if (query.trim().length < 2) {
      return;
    }
    timer.current = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`${endpoint}?q=${encodeURIComponent(query.trim())}`, { cache: "no-store", signal: controller.signal });
        const body = await response.json() as { results?: Institution[]; error?: string };
        if (!response.ok) throw new Error(body.error ?? "Search is unavailable.");
        setResults(body.results ?? []);
        setOpen(true);
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setError("Institution search failed. Check your connection and try again.");
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => { if (timer.current) clearTimeout(timer.current); controller.abort(); };
  }, [endpoint, query]);

  function choose(institution: Institution) {
    setSelected(institution);
    setQuery(institution.name);
    setOpen(false);
    setError("");
    onSelect?.(institution);
  }

  function clear() {
    setSelected(null);
    setQuery("");
    setOpen(false);
    onSelect?.(null);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); setActiveIndex((current) => Math.min(current + 1, results.length - 1)); }
    if (event.key === "ArrowUp") { event.preventDefault(); setActiveIndex((current) => Math.max(current - 1, 0)); }
    if (event.key === "Enter" && activeIndex >= 0 && results[activeIndex]) { event.preventDefault(); choose(results[activeIndex]); }
    if (event.key === "Escape") setOpen(false);
  }

  return <div className="relative">
    <label htmlFor="host-institution-search" className="block text-xs font-semibold text-slate-600">Link to a listed institution (optional)</label>
    <input id="host-institution-search" value={query} onChange={(event) => { setQuery(event.target.value); setSelected(null); onSelect?.(null); setActiveIndex(-1); if (event.target.value.trim().length < 2) { setResults([]); setLoading(false); setError(""); setOpen(false); } }} onKeyDown={onKeyDown} onFocus={() => results.length > 0 && setOpen(true)} autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls="host-institution-results" aria-activedescendant={activeIndex >= 0 ? `host-institution-${activeIndex}` : undefined}
      className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal text-brand-ink focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-pale" placeholder="Search the institution directory" />
    {selected && <input type="hidden" name="host_institution_id" value={selected.id} />}
    {loading && <p role="status" className="mt-1 text-xs text-slate-500">Searching institutions…</p>}
    {error && <p role="alert" className="mt-1 text-xs text-rose-700">{error} <button type="button" className="font-semibold underline" onClick={() => setQuery((value) => `${value} `)}>Retry</button></p>}
    {open && results.length > 0 && <ul id="host-institution-results" role="listbox" className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
      {results.map((institution, index) => <li key={institution.id} role="option" aria-selected={activeIndex === index} id={`host-institution-${index}`}>
        <button type="button" className={`w-full rounded-lg px-3 py-2 text-left ${activeIndex === index ? "bg-brand-pale" : "hover:bg-slate-50"}`} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(institution)}>
          <span className="block text-sm font-semibold text-brand-ink">{institution.name}</span><span className="block text-xs text-slate-500">{[institution.city, institution.district, institution.state].filter(Boolean).join(", ")}</span>
        </button>
      </li>)}
    </ul>}
    {open && !loading && !error && results.length === 0 && query.trim().length >= 2 && <p className="mt-1 text-xs text-slate-500">No directory result. You can still enter the host name above.</p>}
    {selected && <p className="mt-1 text-xs text-emerald-800" role="status">Directory match selected. This confirms a reference record only, not event endorsement.</p>}
    {(query || selected) && <button type="button" className="mt-1 text-xs font-semibold text-brand-primary-contrast underline" onClick={clear}>Clear institution selection</button>}
  </div>;
}
