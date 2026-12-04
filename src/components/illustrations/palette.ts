/**
 * Illustration colours. Brand colours read the design tokens (globals.css), so
 * changing the palette there recolours every character too. The hex after the
 * comma is a fallback if the variable is missing.
 */
export const INK = 'var(--color-ink, #10251d)';
export const FOREST = 'var(--color-forest, #115740)';
export const FOREST_DARK = 'var(--color-forest-dark, #0c4231)';
export const MINT = 'var(--color-mint, #caede1)';
export const LIME = 'var(--color-lime, #d3fc9c)';
export const SAND = 'var(--color-sand, #e9eae5)';
export const MIST = 'var(--color-mist, #f2f2f2)';
export const WHITE = '#ffffff';
export const HAIR = '#1a120c';
export const BLUSH = '#c4574a';

/** Warm brown skin tones for our Bamenda cast. */
export const SKIN = {
  amber: '#7a4a2b',
  umber: '#5c3720',
  honey: '#9a6440',
  ebony: '#4e2e1b',
} as const;

/**
 * Line weights vary like a hand-drawn line: 4px silhouettes, 3.5px shapes,
 * 2.5px details (folds, faces). The wobble filter in CharacterFrame makes
 * them slightly irregular.
 */
export const OUTLINE = {
  stroke: INK,
  strokeWidth: 3.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

export const DETAIL = {
  stroke: INK,
  strokeWidth: 2.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  fill: 'none',
} as const;
