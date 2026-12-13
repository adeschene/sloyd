import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store/store';
import type { SavedViewCamera } from '../document/types';
import { ViewsList } from './ViewsList';

/**
 * Saved views as a footer of the side panel (saved views spec §6), shaped like GuidesFooter: a count, closed by
 * default, opening ITSELF when the count goes up against the count at MOUNT (App keys it by project id).
 * Not inside EditLock: saving, updating, renaming and deleting a view are allowed while exploded.
 */
export function ViewsFooter({ getCamera, onGoTo, onSaveImages }: {
  getCamera: () => SavedViewCamera | null;
  onGoTo: (id: string) => void;
  /** Views out (fu 541, spec C2): one PNG per saved view; shown from two views (one is Go to + Save image). */
  onSaveImages: () => Promise<void>;
}) {
  const count = useStore((s) => s.doc.views.length);
  const saveView = useStore((s) => s.saveView);
  const updateView = useStore((s) => s.updateView);
  const [open, setOpen] = useState(false);
  // Disabled while saving, so a double click runs one batch (as Save image, standard-views spec §3.2).
  const [saving, setSaving] = useState(false);
  const [imagesError, setImagesError] = useState<string | null>(null);
  const saveImages = () => {
    setImagesError(null);
    setSaving(true);
    onSaveImages()
      .catch(() => setImagesError('Could not save the images.'))
      .finally(() => setSaving(false));
  };
  // The view Save view just made: its row mounts with its name field focused and selected (spec §6).
  const [focusId, setFocusId] = useState<string | null>(null);
  // Once per Save view: the row's mount effect (a child, so it runs first) takes focus, then the intent is spent.
  useEffect(() => { if (focusId) setFocusId(null); }, [focusId]);
  const last = useRef(count);
  useEffect(() => {
    if (count > last.current) setOpen(true);
    last.current = count;
  }, [count]);

  return (
    <section className={open ? 'panel panel-guides panel-views open' : 'panel panel-guides panel-views'}>
      <h2>
        <button className="guides-toggle views-toggle" aria-expanded={open} aria-controls="views-body"
          onClick={() => setOpen((o) => !o)}>
          {`Views · ${count}`}
          <span className="guides-caret views-caret" aria-hidden="true">{open ? '▾' : '▸'}</span>
        </button>
      </h2>
      {open && (
        <div id="views-body" className="guides-body views-body">
          <button className="guides-clear views-save" onClick={() => { const c = getCamera(); if (c) setFocusId(saveView(c)); }}>
            Save view
          </button>
          {count >= 2 && (
            <button className="guides-clear views-save-images" disabled={saving} onClick={saveImages}>Save images</button>
          )}
          {imagesError && <p className="field-error" role="status">{imagesError}</p>}
          <ViewsList focusId={focusId} onGoTo={onGoTo} onUpdate={(id) => { const c = getCamera(); if (c) updateView(id, c); }} />
        </div>
      )}
    </section>
  );
}
