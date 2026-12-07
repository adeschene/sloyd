import type { FlatDocument } from '../../document/document';
import { looseTenonJoints } from '../../document/looseTenons';
import { hasMortises } from '../../document/mortises';
import { featureAllowed } from './featureZones';
import type { RuledOut } from './featureZones';
import type { Site } from './sites';

/** `featureAllowed`'s result, and the sites already joined with a loose tenon (ids, in site order). */
interface NarrowedSites { sites: Site[]; ruledOut: RuledOut[]; loose: number[] }

/**
 * The sites joinery may still offer kinds at (fu 905 D4): THE narrowing, shared by `runJoinery` and the dialog's site step
 * (whose sites feed the estimate). `featureAllowed` first; then a site whose two parts already share a recognised loose pair
 * (`looseTenonJoints`, THE recogniser, inv 71; `a`/`b` flat indices, matched to `enter`/`receive` in either order) is fixed as
 * butt, its ruled-out entries removed (its own summary line replaces them) and its id reported in `loose`.
 *
 * Matching by the two parts is matching "across that contact": two axis-aligned part boxes touch on at most one plane, and the
 * recogniser requires the two mouths to coincide, so a pair between a site's two parts lies on that site's contact. A pair
 * the recogniser does not return (a FAULTED half, a seated cut tenon's mortise) fixes nothing: the site keeps whatever
 * `featureAllowed` decided, with today's ruled-out line.
 *
 * Fixing the kinds is a backstop: both halves of a pair are mortised, so `featureAllowed`'s pre-call (fu 905 D2) has already
 * narrowed every such site to butt; what this step adds is the ruled-out entries' removal and the `loose` report.
 *
 * With no mortise on any part the recogniser is not called and the result is `featureAllowed`'s, `loose: []` (byte for byte).
 */
export function narrowSites(flat: FlatDocument, found: readonly Site[]): NarrowedSites {
  const allowed = featureAllowed(flat, found);
  if (!flat.boards.some(hasMortises)) return { ...allowed, loose: [] };
  const pairs = new Set(looseTenonJoints(flat).map((j) => `${Math.min(j.a, j.b)}|${Math.max(j.a, j.b)}`));
  if (pairs.size === 0) return { ...allowed, loose: [] };
  const loose: number[] = [];
  const sites = allowed.sites.map((s) => {
    if (!pairs.has(`${Math.min(s.enter, s.receive)}|${Math.max(s.enter, s.receive)}`)) return s;
    loose.push(s.id);
    return s.allowed.length === 1 && s.allowed[0] === 'butt' ? s : { ...s, allowed: ['butt' as const] };
  });
  if (loose.length === 0) return { ...allowed, loose };
  const fixed = new Set(loose);
  return { sites, ruledOut: allowed.ruledOut.filter((r) => !fixed.has(r.site)), loose };
}
