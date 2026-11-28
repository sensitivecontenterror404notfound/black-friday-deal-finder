// Verdict labels for the deal finder: one small badge per deal, plus the
// one-line explanation shown on the deal detail page. The verdicts come
// from the checked data; this file only turns them into display text and
// CSS class names, it never re-grades a deal.

export const VERDICTS = ['NEW LOW', 'STRONG', 'ROUTINE'];

const LABELS = {
  'NEW LOW': 'NEW LOW',
  STRONG: 'STRONG',
  ROUTINE: 'ROUTINE',
};

const CLASSES = {
  'NEW LOW': 'badge-newlow',
  STRONG: 'badge-strong',
  ROUTINE: 'badge-routine',
};

const NOTES = {
  'NEW LOW':
    'Lowest price found for this product in our checks — below every earlier price we could verify.',
  STRONG:
    'A deep cut from the usual price: a large saving on a product that rarely drops this far.',
  ROUTINE:
    'A genuine discount, but a modest one — worth it if you already wanted the product.',
};

export function verdictLabel(verdict) {
  return LABELS[verdict] || 'ROUTINE';
}

export function verdictClass(verdict) {
  return CLASSES[verdict] || 'badge-routine';
}

export function verdictNote(verdict) {
  return NOTES[verdict] || NOTES.ROUTINE;
}

// Higher is better, for sorting and for the leaderboard tie-break.
export function verdictRank(verdict) {
  if (verdict === 'NEW LOW') return 3;
  if (verdict === 'STRONG') return 2;
  return 1;
}
