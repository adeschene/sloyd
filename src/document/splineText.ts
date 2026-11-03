import type { MiterSlotFault } from './miterSlots';

/**
 * The words for splined miters (splined miters spec §4, §7): THE one home (invariant 19) of the slot's fault copy and, later,
 * the planner's sentences. No length is printed here yet, so the module takes no `→ units` edge; a sentence that prints one
 * goes through `units/length.ts` with the document's units (inv 52). Copy draft, copy review owed.
 */

/** A slot fault an edit would ADD (`addedMiterSlotFaults`), as the refusal: `name` is the slotted part's display name. */
export function slotFaultSentence(name: string, f: MiterSlotFault): string {
  switch (f) {
    case 'size': return `${name}'s spline slot needs a length, a kerf and a depth more than zero.`;
    case 'no-miter': return `This would leave ${name}'s spline slot without its end miter — remove the slot first.`;
    case 'off-face': return `This would leave ${name}'s spline slot off its miter face — move or remove the slot first.`;
    case 'breaks-out': return `This would make ${name}'s spline slot break out of the part — move or remove the slot first.`;
    case 'meets': return `This would run into ${name}'s spline slot — keep it clear or remove the slot first.`;
  }
}
