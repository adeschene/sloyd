import { describe, expect, it } from 'vitest';
import { checkDesign, contactSolids, faceContacts, partMass } from './designCheck';
import type { DesignLimits } from './designCheck';
import { flatDocument } from './document';
import { designToDocument, parseDesign } from './generated';
import { SHAKER_TABLE_JSON } from './shakerTableFixture';
import type { FlatDocument } from './types';

const NO_LIMITS: DesignLimits = { width: null, depth: null, height: null, maxParts: 100 };

describe('a curve-free document (AI-curves spec §1 anti-goal: the checks change not at all)', () => {
  // Pinned on the code from before curves joined the checks (AI-curves plan Task 1, Step 0). The shaker table's legs are
  // tapered, so it runs the real-bodied paths (`realBodied`, `contactRegions`, `partMass` on bodies) as well as the box ones.
  const shaker = (): FlatDocument => flatDocument(designToDocument(parseDesign(SHAKER_TABLE_JSON)!, { centre: false }).doc);
  it('the shaker table checks byte for byte as before', () => {
    const doc = shaker();
    expect({
      violations: checkDesign(doc, NO_LIMITS),
      contacts: doc.boards.map((b) => contactSolids(b)),
      mass: doc.boards.map((b) => partMass(b)),
      faces: faceContacts(doc),
    }).toMatchSnapshot();
  });
});
