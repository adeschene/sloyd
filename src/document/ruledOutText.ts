/**
 * The summary line for a site whose joint kinds a feature ruled out (joinery-holes spec §3.5). The document layer:
 * plain names in, a sentence out. It produces no length, so it imports nothing from `units`. `kinds` are `JointKind`
 * strings; this module owns their words.
 */
import type { ProfileKind } from './types';

/** The feature that rules a kind out, as the line names it (joinery features P8): `<kind> profile` for an edge profile,
 *  `edge band` for a band (chunk 3), `mortises` for a mortise a pocket or a trim meets (apron tenons spec §6), `spline slots`, `biscuit slots` (a miter's or a
 *  face's) and `key kerfs` for the slots and kerfs a pocket or a trim meets (fu 970 D3). A part joinery
 *  leaves ALONE is not a feature in the way: its line is `RuledOutLine`'s `leftAlone` form (copy review fu 972). */
export type FeatureWord = 'holes' | 'mortises' | 'spline slots' | 'biscuit slots' | 'key kerfs' | 'round tenons' | 'curve' | 'edge band' | 'roundover profile' | 'cove profile' | 'Roman ogee profile' | 'bead profile' | 'thumbnail profile' | 'chamfer profile';
/** An edge profile's word (`profileWord`'s values). */
export type ProfileWord = Extract<FeatureWord, `${string} profile`>;
const PROFILE_WORDS: Record<ProfileKind, ProfileWord> = {
  roundover: 'roundover profile', cove: 'cove profile', ogee: 'Roman ogee profile', bead: 'bead profile', thumbnail: 'thumbnail profile', chamfer: 'chamfer profile',
};
export function profileWord(kind: ProfileKind): ProfileWord { return PROFILE_WORDS[kind]; }

interface LineHead {
  enter: string;
  receive: string;
  kinds: readonly string[];
  /** True when the site is left butt: `kinds` is then ignored. */
  butt: boolean;
}
/** A feature of `part` in the way, or (fu 905 D2's pre-call; copy review fu 972) the ENTERING part left alone, `leftAlone`
 *  its left-alone sentence (`recipes.ts` `leftAloneReason`, `<part> has <what>, so joinery leaves its size and place alone`). */
export type RuledOutLine = LineHead & ({ part: string; feature: FeatureWord } | { leftAlone: string });

const WORDS: Record<string, string> = { 'mortise-tenon': 'mortise and tenon', 'stopped-dado': 'stopped dado' };
const word = (k: string) => WORDS[k] ?? k;

/** `a`, `a and b`, `a, b and c`. */
function joined(words: string[]): string {
  return words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** The plural feature words (`are`); every other takes `is` (P8). */
const PLURAL: ReadonlySet<FeatureWord> = new Set<FeatureWord>(['holes', 'mortises', 'spline slots', 'biscuit slots', 'key kerfs', 'round tenons']);

/** The verb agrees with the feature word: `are` after a `PLURAL` word, `is` otherwise (P8). A left-alone line names
 *  the part's own sentence in the feature's place (the pre-call rules out every kind, so it is always the butt form today). */
export function ruledOutLine(l: RuledOutLine): string {
  const head = `${l.enter} → ${l.receive}: `;
  if ('leftAlone' in l) return l.butt ? `${head}left as a butt — ${l.leftAlone}.` : `${head}${joined(l.kinds.map(word))} ruled out — ${l.leftAlone}.`;
  const verb = PLURAL.has(l.feature) ? 'are' : 'is';
  return l.butt
    ? `${head}left as a butt — ${l.part}'s ${l.feature} ${verb} in the way of every joint.`
    : `${head}${joined(l.kinds.map(word))} ruled out — ${l.part}'s ${l.feature} ${verb} in the way.`;
}

/** The summary line for a site already joined with a loose tenon (fu 905 D4; copy review fu 972): fixed as butt, never
 *  sent, and named here in place of its ruled-out line. */
export function alreadyLooseLine(enter: string, receive: string): string {
  return `${enter} → ${receive}: left as it is — already loose-tenoned.`;
}

/** The summary line for a site already joined with face biscuits (fu 970 D4): fixed as butt, never sent, and named here in
 *  place of its ruled-out line. Worded as round 1's settled line (fu 972), not the spec's draft. */
export function alreadyBiscuitedLine(enter: string, receive: string): string {
  return `${enter} → ${receive}: left as it is — already biscuited.`;
}
