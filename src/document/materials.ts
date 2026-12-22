import {
  DEFAULT_MATERIAL, DENSITY_MAX, MATERIALS, isCustomMaterialId, isGlass, materialKind,
  type Board, type BandType, type CustomMaterial, type MaterialKind, type ProjectPrice, type SheetStock, type SloydDocument, type StoredBoard,
} from './types';

/** What pruning and upserting need. Structural, so this module builds before `SloydDocument` has `materials`. */
export type MaterialDoc = Pick<SloydDocument, 'boards' | 'definitions' | 'shapes'> & { bandTypes?: readonly BandType[] } & { materials: CustomMaterial[] } & { prices?: ProjectPrice[] };

/** Everything a page shows about one material (custom materials spec §3). */
export interface MaterialInfo {
  id: string;
  label: string;
  color: string;
  kind: MaterialKind;
  nominal: boolean;
  sheet?: SheetStock;
  /** lb/ft³; always present on a built-in, absent on a custom material whose density is not known (weight spec §3). */
  density?: number;
  builtIn: boolean;
}

/** Built-ins + one document's custom materials. Labels, colours and sheet sizes come only from here. */
export interface MaterialCatalog {
  get(id: string): MaterialInfo | undefined;
  /** Built-ins in MATERIALS order, then the document's, in stored order. */
  ids: readonly string[];
  /** The raw id for an unknown one (a code-built part), never `undefined` on a page. */
  label(id: string): string;
  /** Pine's colour for an unknown one, as BoardMesh always fell back. */
  color(id: string): string;
}

export const BUILT_IN_MATERIAL_IDS: ReadonlySet<string> = new Set(Object.keys(MATERIALS));

const KIND_LETTER: Record<MaterialKind, string> = { solid: 's', 'sheet-veneered': 'v', 'sheet-plain': 'p' };
const COLOR = /^#[0-9a-fA-F]{6}$/;
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** Trimmed and lower-cased: the one way two labels are compared (spec §4.1). */
export const labelKey = (label: string) => label.trim().toLowerCase();

/** A fresh custom id of this kind, not in `taken`. Random so two browsers cannot collide by accident (§2.2). */
export function mintMaterialId(kind: MaterialKind, taken: ReadonlySet<string> = new Set(), random: () => number = Math.random): string {
  for (;;) {
    const body = random().toString(36).slice(2, 12).replace(/[^a-z0-9]/g, '').padEnd(8, '0');
    const id = `m-${KIND_LETTER[kind]}-${body}`;
    if (!taken.has(id)) return id;
  }
}

/** One stored entry, or null to drop it (spec §2.3). Fields foreign to the kind are dropped, the entry kept. */
export function validateCustomMaterial(raw: unknown): CustomMaterial | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const m = raw as Record<string, unknown>;
  if (typeof m.id !== 'string' || !isCustomMaterialId(m.id)) return null;
  const kind = materialKind(m.id);
  if (m.kind !== kind) return null;
  const label = typeof m.label === 'string' ? m.label.trim() : '';
  if (!label) return null;
  if (typeof m.color !== 'string' || !COLOR.test(m.color)) return null;
  const out: CustomMaterial = { id: m.id, label, color: m.color.toLowerCase(), kind };
  // A malformed density drops the FIELD, never the material: a dropped material would turn its parts pine (weight spec §3.3).
  const density = positive(m.density) && m.density <= DENSITY_MAX ? m.density : undefined;
  if (kind === 'solid') {
    if (m.nominal === true) out.nominal = true;
    if (density !== undefined) out.density = density;
    return out;
  }
  const s = m.sheet;
  if (typeof s !== 'object' || s === null) return null;
  const { length, width } = s as Record<string, unknown>;
  if (!positive(length) || !positive(width)) return null;
  out.sheet = { length, width };
  if (density !== undefined) out.density = density;
  return out;
}

/** A list: malformed entries dropped, a duplicate id keeps the FIRST (invariant 33's scope: per list). */
export function validateCustomMaterials(raw: unknown): CustomMaterial[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CustomMaterial[] = [];
  for (const item of raw) {
    const m = validateCustomMaterial(item);
    if (!m || seen.has(m.id)) continue;
    seen.add(m.id);
    out.push(m);
  }
  return out;
}

export function sameMaterial(a: CustomMaterial, b: CustomMaterial): boolean {
  return a.id === b.id && a.label === b.label && a.color === b.color && a.kind === b.kind &&
    (a.nominal === true) === (b.nominal === true) &&
    a.sheet?.length === b.sheet?.length && a.sheet?.width === b.sheet?.width && a.density === b.density;
}

const builtInInfo = (id: string): MaterialInfo => {
  const m = MATERIALS[id]!;
  return { id, label: m.label, color: m.color, kind: materialKind(id), nominal: m.nominal === true, ...(m.sheet ? { sheet: m.sheet } : {}), density: m.density, builtIn: true };
};
const customInfo = (m: CustomMaterial): MaterialInfo => ({
  id: m.id, label: m.label, color: m.color, kind: m.kind, nominal: m.nominal === true, builtIn: false,
  ...(m.sheet ? { sheet: { length: m.sheet.length, width: m.sheet.width, rotate: m.kind === 'sheet-plain' ? 'free' : 'grain' } } : {}),
  ...(m.density !== undefined ? { density: m.density } : {}),
});

function makeCatalog(customs: readonly CustomMaterial[]): MaterialCatalog {
  const map = new Map<string, MaterialInfo>([...BUILT_IN_MATERIAL_IDS].map((id) => [id, builtInInfo(id)]));
  for (const c of customs) if (!map.has(c.id)) map.set(c.id, customInfo(c));
  const ids = [...map.keys()];
  const fallback = map.get(DEFAULT_MATERIAL)!;
  return {
    get: (id) => map.get(id),
    ids,
    label: (id) => map.get(id)?.label ?? id,
    color: (id) => (map.get(id) ?? fallback).color,
  };
}

/** What a spline, key, loose tenon or wedge may be made of (glass spec G4). */
export const woodIds = (catalog: MaterialCatalog): string[] => catalog.ids.filter((id) => !isGlass(id));

const BUILT_IN = makeCatalog([]);
const memo = new WeakMap<readonly CustomMaterial[], MaterialCatalog>();

export const builtInCatalog = (): MaterialCatalog => BUILT_IN;

/** Built-ins + `doc.materials`, memoised on the array's identity (every render shares one per document state). */
export function catalogOf(doc: { materials: readonly CustomMaterial[] }): MaterialCatalog {
  let c = memo.get(doc.materials);
  if (!c) {
    c = makeCatalog(doc.materials);
    memo.set(doc.materials, c);
  }
  return c;
}

const plainMaterial = (b: StoredBoard): string | undefined => ('material' in b ? (b as Board).material : undefined);

/** Every material id a stored part (root or definition), a shape, a miter slot, key kerf or mortise (part or Shape) or a solid band type names. */
export function materialUses(doc: Pick<SloydDocument, 'boards' | 'definitions' | 'shapes'> & { bandTypes?: readonly BandType[] }): Set<string> {
  const out = new Set<string>();
  for (const b of [...doc.boards, ...doc.definitions.flatMap((d) => d.boards)]) {
    const m = plainMaterial(b);
    if (m !== undefined) out.add(m);
    // A slot's spline `material` (through splines spec §3) is a use: a part's own, or a definition's.
    for (const sl of ('miterSlots' in b ? (b as Board).miterSlots ?? [] : [])) if (sl.material !== undefined) out.add(sl.material);
    // A key kerf's `material` (keyed miters spec §3) likewise.
    for (const k of ('miterKeys' in b ? (b as Board).miterKeys ?? [] : [])) if (k.material !== undefined) out.add(k.material);
    // A mortise's picked loose-tenon `material` (loose tenon material spec §3, fu 900) likewise.
    for (const m of ('mortises' in b ? (b as Board).mortises ?? [] : [])) if (m.material !== undefined) out.add(m.material);
    // A mortise's pegs' wood (peg wood spec P1, fu 1067) likewise.
    for (const m of ('mortises' in b ? (b as Board).mortises ?? [] : [])) if (m.pegMaterial !== undefined) out.add(m.pegMaterial);
    // A plugged row's picked plug wood (plug wood spec §1, fu 1084) likewise.
    for (const r of ('holes' in b ? (b as Board).holes ?? [] : [])) if (r.plugMaterial !== undefined) out.add(r.plugMaterial);
    // A socket row's picked peg wood (round pegs spec D2, fu 1108) likewise.
    for (const r of ('holes' in b ? (b as Board).holes ?? [] : [])) if (r.pegMaterial !== undefined) out.add(r.pegMaterial);
    // A rect tenon's picked wedge wood (fu 1053, schema 56 spec W4) likewise.
    for (const t of ('rectTenons' in b ? (b as Board).rectTenons ?? [] : [])) if (t.wedgeMaterial !== undefined) out.add(t.wedgeMaterial);
    // A round tenon's picked wedge wood (fu 1099 (b), wedged round tenons spec §3) likewise.
    for (const t of ('tenons' in b ? (b as Board).tenons ?? [] : [])) if (t.wedgeMaterial !== undefined) out.add(t.wedgeMaterial);
  }
  for (const s of doc.shapes) {
    out.add(s.material);
    for (const sl of s.miterSlots ?? []) if (sl.material !== undefined) out.add(sl.material);
    for (const k of s.miterKeys ?? []) if (k.material !== undefined) out.add(k.material);
    for (const m of s.mortises ?? []) if (m.material !== undefined) out.add(m.material);
    for (const m of s.mortises ?? []) if (m.pegMaterial !== undefined) out.add(m.pegMaterial);
    for (const t of s.rectTenons ?? []) if (t.wedgeMaterial !== undefined) out.add(t.wedgeMaterial);
    for (const t of s.tenons ?? []) if (t.wedgeMaterial !== undefined) out.add(t.wedgeMaterial);
    for (const r of s.holes ?? []) if (r.plugMaterial !== undefined) out.add(r.plugMaterial);
    for (const r of s.holes ?? []) if (r.pegMaterial !== undefined) out.add(r.pegMaterial);
  }
  for (const t of doc.bandTypes ?? []) if (t.kind === 'solid') out.add(t.material);
  return out;
}

/** Whether any part, shape or definition is glass (glass spec G6). */
export const hasGlass = (doc: Parameters<typeof materialUses>[0]): boolean => [...materialUses(doc)].some(isGlass);

/** Drop custom materials no part, shape or band type uses (spec §2.3). The SAME object when nothing goes (edit()'s no-op test). */
export function pruneMaterials<T extends MaterialDoc>(doc: T): T {
  const used = materialUses(doc);
  const kept = doc.materials.filter((m) => used.has(m.id));
  if (kept.length === doc.materials.length) return doc;
  // fu 265 (project prices spec D5): a custom material's project price goes with the material; a built-in's is kept.
  const gone = new Set(doc.materials.filter((m) => !used.has(m.id)).map((m) => m.id));
  const prices = doc.prices?.some((p) => gone.has(p.material)) ? { prices: doc.prices.filter((p) => !gone.has(p.material)) } : {};
  return { ...doc, materials: kept, ...prices };
}

/** Replace by id, append new; the SAME object when nothing changes. Unused entries are pruned by edit(). */
export function upsertMaterials<T extends MaterialDoc>(doc: T, ms: readonly CustomMaterial[]): T {
  let materials = doc.materials;
  for (const m of ms) {
    const i = materials.findIndex((x) => x.id === m.id);
    if (i >= 0 && sameMaterial(materials[i]!, m)) continue;
    materials = i >= 0 ? materials.map((x, j) => (j === i ? m : x)) : [...materials, m];
  }
  return materials === doc.materials ? doc : { ...doc, materials };
}

/** Library entries the picker may list (spec §4.1–4.2): not in the project, and named like no built-in and no
 *  project material — so one label never shows twice. */
export function pickerLibrary(project: readonly CustomMaterial[], library: readonly CustomMaterial[]): CustomMaterial[] {
  const ids = new Set(project.map((m) => m.id));
  const taken = new Set([...Object.values(MATERIALS).map((m) => labelKey(m.label)), ...project.map((m) => labelKey(m.label))]);
  return library.filter((m) => !ids.has(m.id) && !taken.has(labelKey(m.label)));
}
