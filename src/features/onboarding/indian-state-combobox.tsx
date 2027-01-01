"use client";

import { useId, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Input } from "@/components/ui/input";

type StateOption = { name: string; region_kind: string };

export function IndianStateCombobox({
  options,
  value,
  onChange,
}: {
  options: StateOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  const listId = useId();
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const results = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("en-IN");
    return options.filter((option) => !normalized || option.name.toLocaleLowerCase("en-IN").includes(normalized));
  }, [options, query]);

  function choose(name: string) {
    setQuery(name);
    onChange(name);
    setOpen(false);
    setActiveIndex(-1);
  }

  return (
    <div className="relative">
      <div className="relative">
        <Input
          aria-activedescendant={open && activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined}
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded={open}
          autoComplete="off"
          id="custom_institution_state_search"
          onBlur={(event) => {
            if (!event.currentTarget.parentElement?.parentElement?.contains(event.relatedTarget as Node | null)) {
              window.setTimeout(() => setOpen(false), 100);
            }
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            onChange("");
            setOpen(true);
            setActiveIndex(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActiveIndex((index) => Math.min(results.length - 1, index + 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActiveIndex((index) => Math.max(-1, index - 1));
            } else if (event.key === "Enter" && open && activeIndex >= 0 && results[activeIndex]) {
              event.preventDefault();
              choose(results[activeIndex].name);
            } else if (event.key === "Escape") {
              setOpen(false);
              setActiveIndex(-1);
            }
          }}
          placeholder="Search states and union territories"
          role="combobox"
          value={query}
        />
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
      </div>
      {open && (
        <ul className="absolute z-40 mt-2 max-h-64 w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl" id={listId} role="listbox" aria-label="Indian states and union territories">
          {results.map((option, index) => (
            <li key={option.name}>
              <button
                aria-selected={index === activeIndex || option.name === value}
                className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-primary ${index === activeIndex ? "bg-brand-pale" : "hover:bg-slate-50"}`}
                id={`${listId}-option-${index}`}
                onClick={() => choose(option.name)}
                onMouseEnter={() => setActiveIndex(index)}
                role="option"
                type="button"
              >
                <span>{option.name}</span>
                <span className="text-xs text-slate-500">{option.region_kind === "state" ? "State" : "Union territory"}</span>
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="px-3 py-2 text-sm text-slate-600">No matching state or territory.</li>}
        </ul>
      )}
    </div>
  );
}
