import { useState } from 'react';
import type { SloydDocument } from '../document/document';

/**
 * A planner's refusal, shown only while the document it was said of is still the document (fu 802): its advice names another section
 * ("remove the keys, spline the miter, …"), and once that is done the sentence is no longer true. A refusal changes nothing, so the
 * document it was given with is the one on screen. An Undo back to that very document shows it again, truly.
 */
export function useRefusal(doc: SloydDocument): [string | null, (text: string | null) => void] {
  const [said, setSaid] = useState<{ text: string; doc: SloydDocument } | null>(null);
  return [said !== null && said.doc === doc ? said.text : null, (text) => setSaid(text === null ? null : { text, doc })];
}
