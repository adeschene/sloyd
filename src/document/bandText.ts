import type { BandType, Board, CornerRule, ProfileSide } from './types';
import { bandFaultText, bandFaults, bandsMeetAtCorner, coreSize, sameSide } from './banding';
import { cutSize } from './proud';
import type { BandFaultKind } from './banding';
import { edgeName } from './holeText';
import { formatLength, formatSize, type Units } from '../units/length';

const sideWords = (s: ProfileSide) => edgeName({ dim: s.across, side: s.from });
/** Sides as a list (fu 395(2)): `a`, `a and b`, `a, b and c`; all four as `all four sides`. */
const sideList = (sides: readonly ProfileSide[]) => {
  if (sides.length === 4) return 'all four sides';
  const w = sides.map(sideWords);
  return w.length <= 2 ? w.join(' and ') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`;
};
const CORNER_WORDS: Record<CornerRule, string> = { long: 'long edges run through', ends: 'ends run through', mitre: 'mitred corners' };

/**
 * THE band line (edge banding spec §4.1, Amended (planning) P5): one clause per band type (sides in canonical order),
 * faulted sides their own clause with its check; the corner words only where two ADJACENT unfaulted bands with thickness
 * meet and one is solid (the corner rule matters nowhere else); `finished` only when the core differs from the part.
 */
export function bandLine(board: Board, types: readonly BandType[], units: Units): string | null {
  if (board.bands.length === 0) return null;
  const faults = bandFaults(board, types);
  const faultOf = (s: ProfileSide) => faults.find((f) => sameSide(f.side, s));
  const groups = new Map<string, { type: string; fault: BandFaultKind | undefined; sides: ProfileSide[] }>();
  const nameOf = new Map(types.map((t) => [t.id, t.name]));
  for (const b of board.bands) {
    // A band naming no type contributes nothing (as `judge` skips it); the loader and store never leave one.
    if (!nameOf.has(b.type)) continue;
    const fault = faultOf(b.side)?.kind;
    const key = fault ? `${b.type}|${fault}` : b.type;
    const g = groups.get(key);
    if (g) g.sides.push(b.side);
    else groups.set(key, { type: b.type, fault, sides: [b.side] });
  }
  const clauses = [...groups.values()].map(({ type, fault, sides }) =>
    `${sideList(sides)} — ${nameOf.get(type)!}${fault ? ` — check: ${bandFaultText(fault)}` : ''}`);
  if (clauses.length === 0) return null;
  const meets = bandsMeetAtCorner(board, types);
  const core = coreSize(board, types);
  const finished = core.length !== board.length || core.width !== board.width ? `; finished ${formatSize([board.length, board.width], units)}` : '';
  return `Band: ${clauses.join('; ')}${meets ? `, ${CORNER_WORDS[board.cornerRule]}` : ''}${finished}`;
}

/** The part diagram's second band note (Q1): the diagram is drawn at the FINISHED size, so say what is cut. Null when the
 *  core is the finished size (tape, or every band faulted). The size printed is what is CUT (`cutSize`: the core plus any proud
 *  end, inv 72, so it agrees with the row); whether the note shows at all is still the band's question alone. */
export function coreNote(board: Board, types: readonly BandType[], units: Units, proud = 0): string | null {
  const core = coreSize(board, types);
  if (core.length === board.length && core.width === board.width) return null;
  const cut = cutSize(board, types, proud);
  return `Drawn at the finished size; cut ${formatLength(cut.length, units)} × ${formatLength(cut.width, units)} before banding.`;
}

/** fu 781 (a draft for the copy review): a band TYPE's thickness edit (Materials & prices) that would ADD a fault to a joint
 *  feature of `part`, a part using the type: the thicker strip reaches it. `noun` names the feature (`mortise 2`, `spline slot`,
 *  `biscuit slot`, `key kerf`), `kind` what to move (`mortise`, `slot`, `kerf`). */
export const edgingMeetsText = (part: string, noun: string, kind: string) =>
  `${part}: the thicker edging would run into its ${noun} — keep the edging thinner or move the ${kind} first.`;
