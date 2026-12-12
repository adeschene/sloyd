/**
 * fu 1042: the names a browser library will hold after this Save, as far as the Materials dialog's LIBRARY rows say. For each
 * stored entry: a library row for it that is deleted removes it; a live library row gives its DRAFT name; otherwise the stored
 * name stands. A project row's own pending write of its entry is not folded in (that write is itself conditional on a clash);
 * each plan's final duplicate check stays the safety net.
 *
 * ONE view for the three libraries (materials, hardware, bands): the row notes, the plans and the rebase helpers all judge a
 * library clash through `libraryClash`, so a rename or delete made in this dialog clears the clash at once, and a retry after a
 * failed write judges as the first Save did. Each library keeps its own name key.
 */
export interface LibraryRowLike { id: string; source: string; deleted: boolean }

export function plannedLibraryNames<E extends { id: string }, R extends LibraryRowLike>(
  library: readonly E[], rows: readonly R[], entryName: (e: E) => string, draftName: (r: R) => string,
): { id: string; name: string }[] {
  const out: { id: string; name: string }[] = [];
  for (const e of library) {
    const r = rows.find((x) => x.source === 'library' && x.id === e.id);
    if (r?.deleted) continue;
    out.push({ id: e.id, name: r ? draftName(r) : entryName(e) });
  }
  return out;
}

/** Whether an entry OTHER than `id` will hold the name whose key is `key` (`key` '' never clashes). */
export function libraryClash(planned: readonly { id: string; name: string }[], id: string, key: string, keyOf: (name: string) => string): boolean {
  return key !== '' && planned.some((e) => e.id !== id && keyOf(e.name) === key);
}
