import { useId } from 'react';
import { useStore } from '../store/store';
import type { LooseFields } from '../document/looseTenonPlan';
import {
  LOOSE_FIELD_MATERIAL, LOOSE_MATERIAL_SAME, LOOSE_FIELD_TENON, LOOSE_SHOP_MADE, LOOSE_GROUP_DF500, LOOSE_GROUP_DF700, dominoName,
  LOOSE_FIELD_ENDS, LOOSE_ENDS_SQUARE, LOOSE_ENDS_ROUND,
} from '../document/looseTenonText';
import { DOMINO_SIZES, dominoMachine } from '../document/dominos';
import type { DominoSize } from '../document/types';
import { catalogOf, woodIds } from '../document/materials';

/** The three loose-tenon picks a caller keeps (loose tenons spec §7.2; Dominos, fu 899; a picked material, fu 900; round ends, fu 898). */
export type LoosePicks = Pick<LooseFields, 'domino' | 'material' | 'ends'>;

/** Whether a caller's picked material has left the catalog (pruned with its last user, inv 49): the caller then resets it to null
 *  during its OWN render (SplineMiters' rule, fu 900). */
export const prunedPick = (material: string | null, doc: { materials: Parameters<typeof catalogOf>[0]['materials'] }) =>
  material !== null && !catalogOf(doc).ids.includes(material);

/**
 * The loose-tenon picks — Tenon (Shop-made or a Domino size), Tenon material and Mortise ends — shared by Loose tenon the joints and
 * the Apron section's Loose tenon joint (apron loose tenon spec §5.4), so the two never drift. Three `.field` cells for the caller's
 * grid. A picked material that has left the catalog (pruned with its last user, inv 49) shows as Same as the part; each CALLER resets
 * its own state in its own render (`prunedPick`), so no render submits the stale id. Under a Domino the ends show Round and are disabled (fu 898, C2); the shop-made choice
 * stays in `value.ends`.
 */
export function LooseTenonPicks({ value, onChange }: { value: LoosePicks; onChange: (next: LoosePicks) => void }) {
  const tenonId = useId();
  const materialId = useId();
  const endsId = useId();
  const catalog = catalogOf(useStore((s) => s.doc));
  // A pruned pick SHOWS as Same as the part; the caller resets its own state in its own render (final review I1: never a parent
  // update from this render).
  const material = value.material !== null && catalog.ids.includes(value.material) ? value.material : '';
  return (
    <>
      <div className="field">
        <label htmlFor={tenonId}>{LOOSE_FIELD_TENON}</label>
        <select id={tenonId} className="input" value={value.domino ?? ''}
          onChange={(e) => onChange({ ...value, domino: (e.target.value || null) as DominoSize | null })}>
          <option value="">{LOOSE_SHOP_MADE}</option>
          {([['DF 500', LOOSE_GROUP_DF500], ['DF 700', LOOSE_GROUP_DF700]] as const).map(([machine, label]) => (
            <optgroup key={machine} label={label}>
              {DOMINO_SIZES.filter((d) => dominoMachine(d) === machine).map((d) => <option key={d} value={d}>{dominoName(d)}</option>)}
            </optgroup>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={materialId}>{LOOSE_FIELD_MATERIAL}</label>
        <select id={materialId} className="input" value={material}
          onChange={(e) => onChange({ ...value, material: e.target.value || null })}>
          <option value="">{LOOSE_MATERIAL_SAME}</option>
          {woodIds(catalog).map((m) => <option key={m} value={m}>{catalog.label(m)}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor={endsId}>{LOOSE_FIELD_ENDS}</label>
        <select id={endsId} className="input" value={value.domino !== null ? 'round' : value.ends ?? 'square'} disabled={value.domino !== null}
          onChange={(e) => onChange({ ...value, ends: e.target.value === 'round' ? 'round' : null })}>
          <option value="square">{LOOSE_ENDS_SQUARE}</option>
          <option value="round">{LOOSE_ENDS_ROUND}</option>
        </select>
      </div>
    </>
  );
}
