import { useEffect } from 'react';
import { create } from 'zustand';
import { SMALL_BISCUIT_SIZES } from '../document/biscuitModel';
import { BISCUIT_AUTO_SMALL, BISCUIT_SIZE_LABEL } from '../document/biscuitText';
import type { BiscuitSize } from '../document/types';
import { storage } from '../storage';

/** The face-frame sizes this shop can cut (fu 860). The shop's, not the project's: kept by the browser, never in the document or undo. One
 *  state for both biscuit sections, which can show together. */
export const useSmallBiscuits = create<{ small: readonly BiscuitSize[] }>(() => ({ small: [] }));

/** Beside Size on Auto: a tick for each size that needs a cutter of its own. A tick that cannot be stored still holds for the visit. */
export function SmallBiscuits({ onChange }: { onChange: () => void }) {
  const small = useSmallBiscuits((s) => s.small);
  useEffect(() => {
    let live = true;
    const before = useSmallBiscuits.getState().small;
    void storage.getSmallBiscuits().then((read) => {
      // A tick made while it was read stands; an empty read never clears one that could not be stored.
      if (live && read.length > 0 && useSmallBiscuits.getState().small === before) useSmallBiscuits.setState({ small: read });
    });
    return () => { live = false; };
  }, []);
  const tick = (z: BiscuitSize, on: boolean) => {
    const next = SMALL_BISCUIT_SIZES.filter((q) => (q === z ? on : small.includes(q)));
    useSmallBiscuits.setState({ small: next });
    void storage.setSmallBiscuits(next);
    onChange();
  };
  return (
    <div className="row small-biscuits" role="group" aria-label={BISCUIT_AUTO_SMALL}>
      <span>{BISCUIT_AUTO_SMALL}</span>
      {SMALL_BISCUIT_SIZES.map((z) => (
        <label key={z}><input type="checkbox" checked={small.includes(z)} onChange={(e) => tick(z, e.target.checked)} /> {BISCUIT_SIZE_LABEL[z]}</label>
      ))}
    </div>
  );
}
