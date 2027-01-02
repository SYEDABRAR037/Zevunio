"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LoaderCircle, MapPin, RefreshCw, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

export type DirectoryOption = {
  id: string;
  name: string;
  city?: string | null;
  district?: string | null;
  state?: string | null;
  discipline?: string;
  duration_years?: number | null;
  is_general?: boolean;
  code?: string;
  education_level?: string;
  course_kind?: string;
  minimum_duration_years?: number | null;
  typical_duration_years?: number | null;
  maximum_duration_years?: number | null;
  requires_specialisation?: boolean;
  provenance_status?: string;
  source_location_label?: string | null;
};

type SearchPayload = {
  results?: DirectoryOption[];
  nextOffset?: number | null;
  error?: string;
};

type SearchableDirectoryComboboxProps = {
  id: string;
  label: string;
  endpoint: string;
  selected: DirectoryOption | null;
  disabled?: boolean;
  placeholder: string;
  minimumQueryLength?: number;
  onQueryChange?: (query: string) => void;
  onResultsCountChange?: (count: number) => void;
  onSelect: (option: DirectoryOption | null) => void;
  onInputRef?: (element: HTMLInputElement | null) => void;
  otherOptionLabel?: string;
  onOtherSelect?: (searchText: string) => void;
};

function locationLabel(option: DirectoryOption) {
  return [option.city, option.district && option.district !== option.city ? option.district : null, option.state]
    .filter(Boolean)
    .join(", ");
}

export function SearchableDirectoryCombobox({
  id,
  label,
  endpoint,
  selected,
  disabled = false,
  placeholder,
  minimumQueryLength = 2,
  onQueryChange,
  onResultsCountChange,
  onSelect,
  onInputRef,
  otherOptionLabel,
  onOtherSelect,
}: SearchableDirectoryComboboxProps) {
  const listId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const blurTimerRef = useRef<number | null>(null);
  const [inputValue, setInputValue] = useState(selected?.name ?? "");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DirectoryOption[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (query.length < minimumQueryLength) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const separator = endpoint.includes("?") ? "&" : "?";
        const response = await fetch(`${endpoint}${separator}q=${encodeURIComponent(query)}`, {
          credentials: "same-origin",
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        const payload = await response.json() as SearchPayload;
        if (!response.ok) throw new Error(payload.error ?? "Search is temporarily unavailable.");
        setResults(payload.results ?? []);
        onResultsCountChange?.(payload.results?.length ?? 0);
        setNextOffset(payload.nextOffset ?? null);
        setOpen(true);
        setActiveIndex(-1);
      } catch (cause) {
        if (controller.signal.aborted) return;
        setResults([]);
        setNextOffset(null);
        setError(cause instanceof Error ? cause.message : "Search is temporarily unavailable.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [endpoint, minimumQueryLength, onResultsCountChange, query, retry]);

  function select(option: DirectoryOption) {
    setInputValue(option.name);
    setQuery("");
    setResults([]);
    setNextOffset(null);
    setError("");
    setLoading(false);
    onQueryChange?.("");
    onSelect(option);
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.min(results.length + (otherOptionLabel ? 0 : -1), index + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(0, index - 1));
    } else if (event.key === "Enter" && open && activeIndex >= 0) {
      if (results[activeIndex]) {
        event.preventDefault();
        select(results[activeIndex]);
      } else if (otherOptionLabel && activeIndex === results.length) {
        event.preventDefault();
        onOtherSelect?.(query.trim() || inputValue.trim());
        setOpen(false);
      }
    } else if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  async function loadMore() {
    if (nextOffset === null || loading) return;
    setLoading(true);
    setError("");
    try {
      const separator = endpoint.includes("?") ? "&" : "?";
      const response = await fetch(`${endpoint}${separator}q=${encodeURIComponent(query)}&offset=${nextOffset}`, {
        credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" },
      });
      const payload = await response.json() as SearchPayload;
      if (!response.ok) throw new Error(payload.error ?? "Couldn’t load more results.");
      setResults((current) => [...current, ...(payload.results ?? [])]);
      setNextOffset(payload.nextOffset ?? null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn’t load more results.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!wrapperRef.current?.contains(event.relatedTarget as Node | null)) {
          if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
          blurTimerRef.current = window.setTimeout(() => setOpen(false), 120);
        }
      }}
      ref={wrapperRef}
    >
      <div className="relative">
        {loading
          ? <LoaderCircle aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-brand-primary-contrast" />
          : <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />}
        <Input
          ref={(element) => {
            inputRef.current = element;
            onInputRef?.(element);
          }}
          aria-activedescendant={open && activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined}
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded={open}
          aria-label={label}
          autoComplete="off"
          className="pl-10 pr-4"
          disabled={disabled}
          id={id}
          onChange={(event) => {
            const next = event.target.value;
            setInputValue(next);
            setQuery(next.trim());
            setResults([]);
            setNextOffset(null);
            onResultsCountChange?.(-1);
            setError("");
            setLoading(false);
            onQueryChange?.(next);
            onSelect(null);
            setOpen(true);
          }}
          onFocus={() => {
            if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
            if (query.length >= minimumQueryLength) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          role="combobox"
          value={inputValue}
        />
        <span className="sr-only" aria-live="polite">{loading ? "Searching" : `${results.length} results`}</span>
      </div>

      {open && (query.length >= minimumQueryLength || otherOptionLabel) && (
        <div className={`mt-2 max-h-80 w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl ${results.length === 0 ? "relative" : "absolute z-30"}`} id={listId} role="listbox" aria-label="Directory search results">
          {error ? (
            <div className="p-3 text-sm text-rose-800" role="alert">
              <p>{error}</p>
              <button className="mt-2 inline-flex min-h-9 items-center gap-1.5 font-semibold text-brand-primary-contrast" onClick={() => setRetry((value) => value + 1)} type="button"><RefreshCw aria-hidden="true" className="size-3.5" />Try again</button>
            </div>
          ) : loading && results.length === 0 ? (
            <p className="p-3 text-sm text-slate-500">Searching the directory…</p>
          ) : results.length === 0 ? (
            <p className="p-3 text-sm text-slate-600">{query.length >= minimumQueryLength ? "No matching results. Check the spelling or try a city, district, or state." : "Type to search the directory."}</p>
          ) : (
            <>
              {results.map((option, index) => (
                <button
                  aria-selected={index === activeIndex}
                  className={`flex min-h-14 w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-primary ${index === activeIndex ? "bg-brand-pale" : "hover:bg-slate-50"}`}
                  id={`${listId}-option-${index}`}
                  key={option.id}
                  onClick={() => select(option)}
                  onMouseEnter={() => setActiveIndex(index)}
                  role="option"
                  type="button"
                >
                  <MapPin aria-hidden="true" className="mt-1 size-4 shrink-0 text-brand-primary-contrast" />
                  <span className="min-w-0">
                    <span className="block font-medium text-brand-ink">{option.name}</span>
                    <span className="mt-0.5 block text-xs leading-5 text-slate-500">
                      {option.provenance_status === "supplementary_unverified"
                        ? `Supplementary reference · ${locationLabel(option) || option.source_location_label || "location not listed"}`
                        : option.is_general ? "General academic directory" : option.discipline ? `${option.discipline[0]?.toUpperCase()}${option.discipline.slice(1)} course` : locationLabel(option)}
                      {option.typical_duration_years ? ` · Typical duration ${option.typical_duration_years} years` : option.duration_years ? ` · Typical duration ${option.duration_years} years` : ""}
                    </span>
                  </span>
                </button>
              ))}
              {nextOffset !== null && <button className="min-h-11 w-full rounded-xl px-3 text-sm font-semibold text-brand-primary-contrast hover:bg-brand-pale" onClick={loadMore} type="button">Load more institutions</button>}
            </>
          )}
          {otherOptionLabel && (
            <button
              aria-selected={activeIndex === results.length}
              className={`flex min-h-12 w-full items-center rounded-xl px-3 text-left text-sm font-semibold text-brand-primary-contrast focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-primary ${activeIndex === results.length ? "bg-brand-pale" : "hover:bg-brand-pale"}`}
              id={`${listId}-option-${results.length}`}
              onClick={() => { onOtherSelect?.(query.trim() || inputValue.trim()); setOpen(false); }}
              onMouseEnter={() => setActiveIndex(results.length)}
              role="option"
              type="button"
            >
              {otherOptionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
