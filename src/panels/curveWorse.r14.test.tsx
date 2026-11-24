import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cornerCurve, createBoard, createDocument, curveFaults } from '../document/document';
import type { Board, CurveCut } from '../document/document';
import { runsOffEdges } from '../document/curves';
import { profileFaults } from '../document/profiles';
import { refusalFor } from './curveRefusal';
import { useStore } from '../store/store';
import { Properties } from './Properties';
import * as F from '../document/sweepFixtures';

/**
 * Code review R14 (reader C), the user's ruling 2026-11-24 ("refuse worse"): a curve edit was refused only when it added a
 * fault KIND, and `curveFaults` names one runs-off (the first edge passed), so a curve a resize left running off one edge
 * could be grown onto a second with nothing said. Now an edit that runs off an edge the stored curve does not is refused,
 * naming that edge (`runsOffEdges`, every edge passed); one that stays on the same edges is allowed, as before. The decider's
 * own output is unchanged (one runs-off, the first edge).
 * Also (reader C, inv 53): + Add profile judged only the preset's own faults, so it could ADD a fault to a profile already on
 * the part (a stop following a bow fell back to straight). Every stored profile is judged before and after now.
 */
const corner = (radius: number) => cornerCurve({ through: 'thickness', uFrom: 'min', vFrom: 'min', radius });
const kept: CurveCut = { id: 'c1', ...corner(6) };
const b: Board = createBoard({ id: 't', length: 10, width: 5, thickness: 0.75, curves: [kept] });

describe('a curve edit that runs off a NEW edge is refused (R14, the user\'s ruling)', () => {
  it('the decider: one runs-off, the first edge, as before; every edge through runsOffEdges', () => {
    expect(curveFaults(b, corner(12))).toEqual([{ kind: 'runs-off', edge: { dim: 'length', side: 'max' } }]);
    expect(runsOffEdges(b, corner(12))).toEqual([{ dim: 'length', side: 'max' }, { dim: 'width', side: 'max' }]);
  });
  it('kept r = 6 runs off the width max side: 4, 7 and 9.9 are allowed (no new edge)', () => {
    for (const r of [4, 7, 9.9]) expect(refusalFor(b, kept, corner(r), 'Radius'), `r ${r}`).toBeNull();
  });
  it('12 also runs off the length max end: refused, naming it', () => {
    expect(refusalFor(b, kept, corner(12), 'Radius')).toBe("A radius can't run past the length max end — reduce it first.");
  });
  it('control: from a clean r = 2, 6 is refused as before', () => {
    const clean: CurveCut = { id: 'c1', ...corner(2) };
    expect(refusalFor({ ...b, curves: [clean] }, clean, corner(6), 'Radius')).toBe("A radius can't run past the width max side — reduce it first.");
  });
});

describe('+ Add profile never adds a fault to a stored profile (R14, inv 53)', () => {
  it('a bowed front with a stop that follows the bow: whatever Roundover is offered keeps the stop fault-free', async () => {
    const user = userEvent.setup();
    const top: Board = { ...F.bowFront, id: 'top', name: 'Top', profiles: [...F.bowFront.profiles, F.endToEnd('b1', { across: 'width', from: 'max' })] };
    useStore.getState().replaceDocument({ ...createDocument('T'), boards: [top] });
    useStore.getState().selectBoard('top');
    render(<Properties />);
    await user.click(screen.getByRole('button', { name: '+ Add profile' }));
    const item = screen.queryByRole('button', { name: /^Roundover/ });
    if (item) await user.click(item);
    const after = useStore.getState().doc.boards[0] as Board;
    for (const p of after.profiles.slice(0, 2)) expect(profileFaults(after, p), p.id).toEqual([]);
  });
});

import { addedToStored } from './Profiles';
import { stopped } from '../document/sweepFixtures';
describe('a profile edit that moves an overlap onto another profile is refused (R14, the user\'s ruling)', () => {
  const sd = { across: 'width', from: 'min' } as const;
  // P and Q overlap; R and S overlap. Moving Q's far stop onto R: by KIND nothing changes (every one already overlapped
  // something), so it passed; by WHICH profile, R gains an overlap with Q.
  const mk = (qhi: number) => createBoard({ length: 30, width: 5, thickness: 0.75,
    profiles: [stopped('P', sd, 3, 7), stopped('Q', sd, 5, qhi), stopped('R', sd, 20, 25), stopped('S', sd, 24, 28)] });
  it('Q to 22: R gains an overlap with Q, named', () => {
    const hit = addedToStored(mk(10), mk(22), 'Q');
    expect(hit?.q.id).toBe('R');
    expect(hit?.hit).toEqual({ kind: 'overlap', other: 'Q' });
  });
  it('control: Q to 12 (still clear of R) adds nothing', () => {
    expect(addedToStored(mk(10), mk(12), 'Q')).toBeNull();
  });
});
