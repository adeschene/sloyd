import { duplicateRefused, importRefused, switchRefused } from './saveText';

describe('saveText (fu 871 copy, items A–C)', () => {
  it('names the open project, and an emptied name as Untitled', () => {
    expect(switchRefused('Kitchen')).toBe("Couldn't switch — your latest changes to “Kitchen” aren't saved yet. Delete a project you don't need to make room, then try again.");
    expect(importRefused('  ')).toBe("Couldn't import — your latest changes to “Untitled” aren't saved yet. Delete a project you don't need to make room, then import again.");
    expect(duplicateRefused('')).toBe("Couldn't duplicate — your latest changes to “Untitled” aren't saved yet.");
  });
});
