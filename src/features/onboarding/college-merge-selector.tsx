"use client";

import { useState } from "react";
import { SearchableDirectoryCombobox, type DirectoryOption } from "@/features/onboarding/searchable-directory-combobox";

export function CollegeMergeSelector({ name }: { name: string }) {
  const [selected, setSelected] = useState<DirectoryOption | null>(null);
  return (
    <div className="grid gap-2">
      <label className="text-sm font-medium text-slate-700" htmlFor={`${name}-search`}>Merge with an existing directory record</label>
      <SearchableDirectoryCombobox
        endpoint="/api/onboarding/colleges"
        id={`${name}-search`}
        label="Search existing institutions to merge"
        onSelect={setSelected}
        placeholder="Search existing institutions"
        selected={selected}
      />
      <input name={name} type="hidden" value={selected?.id ?? ""} />
      <p className="text-xs leading-5 text-slate-500">Choose a record only when the request refers to the same institution.</p>
    </div>
  );
}
