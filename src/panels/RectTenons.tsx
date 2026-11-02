import type { Board } from '../document/document';
import { useStore } from '../store/store';
import { rectTenonsOf } from '../document/rectTenons';
import { mortisesOf } from '../document/mortises';
import { rectTenonLine, mortiseLine } from '../document/rectTenonText';

/**
 * The Tenons and Mortises sections (apron tenons spec §5.4), after Round tenons: READ-ONLY lists of what the part stores, each
 * line `rectTenonText.ts`' bench line (the cut list's own string) with a Remove. A removal is one undo entry and never
 * refused (the store's `removeRectTenon` / `removeMortise`). A part with neither prints nothing.
 */
export function RectTenons({ board }: { board: Board }) {
  const units = useStore((s) => s.doc.units);
  const bandTypes = useStore((s) => s.doc.bandTypes);
  const removeRectTenon = useStore((s) => s.removeRectTenon);
  const removeMortise = useStore((s) => s.removeMortise);
  const tenons = rectTenonsOf(board);
  const mortises = mortisesOf(board);
  return (
    <>
      {tenons.length > 0 && (
        <>
          <h3>Tenons<span className="h3-count"> · {tenons.length}</span></h3>
          {tenons.map((t) => (
            <div key={t.id} className="cut" role="group" aria-label={`Tenon at the length ${t.end} end`}>
              <p className="field-note">{rectTenonLine(board, t, units)}</p>
              <div className="row"><button onClick={() => removeRectTenon(board.id, t.id)}>Remove</button></div>
            </div>
          ))}
        </>
      )}
      {mortises.length > 0 && (
        <>
          <h3>Mortises<span className="h3-count"> · {mortises.length}</span></h3>
          {mortises.map((m, i) => (
            <div key={m.id} className="cut" role="group" aria-label={`Mortise ${i + 1}`}>
              <p className="field-note">{mortiseLine(board, m, units, bandTypes)}</p>
              <div className="row"><button onClick={() => removeMortise(board.id, m.id)}>Remove</button></div>
            </div>
          ))}
        </>
      )}
    </>
  );
}
