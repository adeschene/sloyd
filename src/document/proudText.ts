import { formatLength, type Units } from '../units/length';
import type { ProudEnd } from './proud';

/**
 * The cut list's proud line (proud ends spec §4.3; copy review owed): what to cut long, what stands proud, and where the part's
 * other marks are measured from (the finished end, never the cut one: every station on the sheet is the model's). `ends` is
 * `proudEnds`' answer, never empty. The part diagrams and the dovetail benches stay the finished joint (the model's drawing; a bench's baseline is a mark from the
 * finished end, and deepening it would re-slope every tail), so the line says so: the depth to cut is in the joint lines.
 */
export function proudLine(ends: readonly ProudEnd[], proud: number, units: Units): string {
  const P = formatLength(proud, units);
  const dims = [...new Set(ends.map((e) => e.dim))];
  const where = dims.map((dim) => {
    const at = ends.filter((e) => e.dim === dim).map((e) => e.end);
    return at.length === 2 ? `the ${dim} min and max ends` : `the ${dim} ${at[0]} end`;
  }).join(' and ');
  const kinds = [...new Set(ends.map((e) => e.what))];
  const what = kinds.length === 1 ? kinds[0]! : `${kinds.slice(0, -1).join(', ')} and ${kinds.at(-1)!}`;
  const one = ends.length === 1;
  // `over` per end (copy: "1/16\" over at each of …"), never "long": a width end makes the part wider, and the amount is per end.
  return `Proud ${P}: cut this part ${P} over at ${ends.length > 1 ? 'each of ' : ''}${where}, so its ${what} stand proud; sand or plane flush after glue-up. `
    + `Every other mark on it is from the finished ${one ? 'end' : 'ends'}, ${P} in from the cut ${one ? 'end' : 'ends'}; its drawings show the finished joint.`;
}
