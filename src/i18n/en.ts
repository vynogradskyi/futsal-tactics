/** English message catalogue (ICU MessageFormat). Every UI string lives here (STORY-085). */
export const en = {
  'app.title': 'Futsal Tactics Board',
  'board.label': 'Futsal court, {view, select, full {full court} other {half court}}',
  'board.hint': 'Drag a piece to move it.',
  'piece.player': 'Side {side} player {number}',
  'piece.goalkeeper': 'Side {side} goalkeeper {number}',
  'piece.ball': 'Ball',
  'piece.hint': 'Drag to move',
  'view.full': 'Full',
  'view.half': 'Half',
  'view.label': 'Court view',
  'settings.title': 'Settings',
  'settings.open': 'Open settings',
  'settings.close': 'Close settings',
  'settings.theme.title': 'Board theme',
  'settings.theme.note': 'Only changes how you see the board.',
  'theme.wood': 'Wood',
  'theme.white': 'White',
  'theme.blue': 'Blue',
  'theme.selected': '{theme} board selected',
  'diag.copy': 'Copy diagnostics',
} as const;

export type MessageKey = keyof typeof en;
