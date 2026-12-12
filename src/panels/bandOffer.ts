import type { BandType, CustomMaterial } from '../document/types';
import { MATERIALS, isSheetGood } from '../document/types';
import { pickerLibrary } from '../document/materials';
import { keyOf } from './bandTypesDraft';

/** Fu 399: the library band types the Banding menus may offer, in library order, each with the library wood it would adopt
 *  (`[]` when its wood is built in or the project holds it). Never an id or name the project holds; a solid's wood must be a
 *  built-in solid, a project material, or one `pickerLibrary` would offer (`materialLibrary` null = unreadable: none). The
 *  store's `adoptedBand` re-judges the same rules before it writes. */
export function offerableBandTypes(
  project: { bandTypes: readonly BandType[]; materials: readonly CustomMaterial[] },
  bandLibrary: readonly BandType[],
  materialLibrary: readonly CustomMaterial[] | null,
): { type: BandType; materials: CustomMaterial[] }[] {
  const ids = new Set(project.bandTypes.map((t) => t.id));
  const names = new Set(project.bandTypes.map((t) => keyOf(t.name)));
  const offered = materialLibrary ? pickerLibrary(project.materials, materialLibrary) : [];
  const out: { type: BandType; materials: CustomMaterial[] }[] = [];
  for (const type of bandLibrary) {
    if (ids.has(type.id) || names.has(keyOf(type.name))) continue;
    if (type.kind === 'tape') { out.push({ type, materials: [] }); continue; }
    const m = type.material;
    if (Object.hasOwn(MATERIALS, m) && !isSheetGood(m)) { out.push({ type, materials: [] }); continue; }
    if (!m.startsWith('m-s-')) continue;
    if (project.materials.some((x) => x.id === m)) { out.push({ type, materials: [] }); continue; }
    const lib = offered.find((x) => x.id === m);
    if (lib) out.push({ type, materials: [lib] });
  }
  return out;
}
