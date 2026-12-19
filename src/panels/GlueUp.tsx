import { useStore } from '../store/store';
import { cutSize } from '../document/proud';
import { GLUE_MAX_STRIPS, glueStrips, glueUpStrips } from '../document/glueStrips';
import { isSheetGood, type Board } from '../document/types';
import { formatSize } from '../units/length';
import { CountField } from './CountField';

const GLUE_STRIPS_REFUSAL = `Enter a whole number of strips from 2 to ${GLUE_MAX_STRIPS}`;

/**
 * The Glue-up section of ONE part (stored glue-up spec §6, fu 556): the woodworker's "glue this part from N strips". With none, one
 * button stores 2; with one, a `Strips` count (2..24, refused outside, inv 5) and `Remove glue-up`, which removes the KEY. Where a
 * stored glue-up cannot apply (end grain, a sheet good) it says why and offers only the removal; with none there, no section. Every
 * edit is one `updateBoard` (one undo step, linked parts together, inv 46). Shown only for a single part: a multi-selection never
 * meets `CountField`'s "mixed". The caller puts it inside its `EditLock` (inv 47).
 */
export function GlueUp({ board }: { board: Board }) {
  const updateBoard = useStore((s) => s.updateBoard);
  const units = useStore((s) => s.doc.units);
  const allow = useStore((s) => s.doc.stock);
  const bandTypes = useStore((s) => s.doc.bandTypes);
  const proud = useStore((s) => s.doc.stock.proud);
  const why = board.grain === 'thickness' ? 'End grain is not glued up from strips: this setting is ignored.'
    : isSheetGood(board.material) ? 'A sheet good is not glued up from strips: this setting is ignored.' : null;
  if (why !== null && board.glueUp === undefined) return null;
  const remove = <button onClick={() => updateBoard(board.id, { glueUp: undefined })}>Remove glue-up</button>;
  const n = glueUpStrips(board);
  // The strip size from the ONE geometry, on the CUT-sized part (the core, inv 54, plus any proud end, inv 72), as the cut list and
  // Buying size them.
  const strip = n === null ? null : glueStrips({ ...board, ...cutSize(board, bandTypes, proud) }, n, allow)[0]!;
  return (
    <>
      <h3>Glue-up</h3>
      {why !== null ? (
        <>
          <p className="field-note">{why}</p>
          <div className="row">{remove}</div>
        </>
      ) : board.glueUp === undefined ? (
        <div className="row"><button onClick={() => updateBoard(board.id, { glueUp: { strips: 2 } })}>Glue up from strips</button></div>
      ) : (
        <>
          <CountField label="Strips" value={board.glueUp.strips} invalid={GLUE_STRIPS_REFUSAL} min={0} max={Infinity}
            onCommit={(v) => {
              // Every out-of-range count refused here, with ONE sentence (fu 1074): CountField's own bounds are opened (0, ∞)
              // so 0 and past 500 reach this check instead of its `Must be at least 1` / `Must be at most 500`.
              if (v < 2 || v > GLUE_MAX_STRIPS) return GLUE_STRIPS_REFUSAL;
              updateBoard(board.id, { glueUp: { strips: v } });
            }} />
          {strip !== null && <p className="field-note">{n} strips, each {formatSize([strip.thickness, strip.width, strip.length], units)}</p>}
          <div className="row">{remove}</div>
        </>
      )}
    </>
  );
}
