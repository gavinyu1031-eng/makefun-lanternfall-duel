// The card pool of Lanternfall Duel: four sigil families told apart by colour AND shape,
// six abilities that combine in more than one way, and a 24-card recipe both duelists draw from.

// Sigil shapes are drawn as inline SVG so they stay crisp and need no image files.
// Flame = teardrop, Wave = crescent, Leaf = diamond leaf, Star = five-point star.
export const SIGILS = {
  flame: {
    label: 'FLAME', colour: '#ffb35c',
    path: 'M12 1 C12 1 5 9 5 15 a7 7 0 0 0 14 0 C19 9 12 1 12 1 Z M12 22.5 a3.4 3.4 0 0 1 -3.4 -3.4 c0 -2.4 3.4 -5.6 3.4 -5.6 s3.4 3.2 3.4 5.6 A3.4 3.4 0 0 1 12 22.5 Z',
  },
  wave: {
    label: 'WAVE', colour: '#7cc7ff',
    path: 'M20.5 3.5 A10.5 10.5 0 1 0 20.5 20.5 A13 13 0 1 1 20.5 3.5 Z',
  },
  leaf: {
    label: 'LEAF', colour: '#9be15d',
    path: 'M12 1 L21 12 L12 23 L3 12 Z M12 5.5 L17.5 12 L12 18.5 L6.5 12 Z',
  },
  star: {
    label: 'STAR', colour: '#d3a6ff',
    path: 'M12 1.5 L14.9 8.6 L22.5 9.3 L16.7 14.3 L18.6 21.8 L12 17.6 L5.4 21.8 L7.3 14.3 L1.5 9.3 L9.1 8.6 Z',
  },
};

export function sigilSvg(sigil, fill) {
  const s = SIGILS[sigil];
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${s.path}" fill="${fill || s.colour}" fill-rule="evenodd"/></svg>`;
}

// Ability text is short enough to read on the card at thumbnail size.
export const ABILITIES = {
  spark: { icon: '✦', text: 'Spark: deal 1 to the foe' },
  guard: { icon: '🛡', text: 'Guard: foes must fight me first' },
  tide:  { icon: '≈', text: 'Tide: restore 2 lantern-life' },
  surge: { icon: '⇈', text: 'Surge: +2 ⚔ beside a same-sigil ally' },
  draw:  { icon: '🃏', text: 'Draw a card when played' },
  swift: { icon: '➤', text: 'Swift: may attack at once' },
};

// id, name, sigil, oil cost, attack, health, ability (or null for a plain bruiser).
export const CARD_POOL = [
  { id: 'ember-imp',      name: 'Ember Imp',      sigil: 'flame', cost: 1, atk: 2, hp: 1, ability: 'swift' },
  { id: 'wick-sprite',    name: 'Wick Sprite',    sigil: 'flame', cost: 1, atk: 1, hp: 2, ability: 'spark' },
  { id: 'cinder-fox',     name: 'Cinder Fox',     sigil: 'flame', cost: 2, atk: 3, hp: 2, ability: null },
  { id: 'lantern-warden', name: 'Lantern Warden', sigil: 'flame', cost: 3, atk: 2, hp: 5, ability: 'guard' },
  { id: 'pyre-dancer',    name: 'Pyre Dancer',    sigil: 'flame', cost: 4, atk: 4, hp: 3, ability: 'surge' },
  { id: 'tide-pup',       name: 'Tide Pup',       sigil: 'wave',  cost: 1, atk: 1, hp: 3, ability: 'tide' },
  { id: 'harbour-seal',   name: 'Harbour Seal',   sigil: 'wave',  cost: 2, atk: 2, hp: 4, ability: null },
  { id: 'mist-heron',     name: 'Mist Heron',     sigil: 'wave',  cost: 3, atk: 3, hp: 3, ability: 'draw' },
  { id: 'reef-golem',     name: 'Reef Golem',     sigil: 'wave',  cost: 5, atk: 4, hp: 7, ability: 'guard' },
  { id: 'kelp-scout',     name: 'Kelp Scout',     sigil: 'leaf',  cost: 1, atk: 2, hp: 2, ability: null },
  { id: 'dock-mouse',     name: 'Dock Mouse',     sigil: 'leaf',  cost: 2, atk: 2, hp: 2, ability: 'draw' },
  { id: 'mangrove-elder', name: 'Mangrove Elder', sigil: 'leaf',  cost: 4, atk: 3, hp: 6, ability: 'tide' },
  { id: 'briar-stag',     name: 'Briar Stag',     sigil: 'leaf',  cost: 4, atk: 5, hp: 4, ability: 'surge' },
  { id: 'star-moth',      name: 'Star Moth',      sigil: 'star',  cost: 2, atk: 2, hp: 3, ability: 'spark' },
  { id: 'comet-rider',    name: 'Comet Rider',    sigil: 'star',  cost: 3, atk: 4, hp: 2, ability: 'swift' },
  { id: 'aurora-whale',   name: 'Aurora Whale',   sigil: 'star',  cost: 5, atk: 6, hp: 6, ability: 'surge' },
];

const byId = new Map(CARD_POOL.map((c) => [c.id, c]));
export function cardDef(id) { return byId.get(id); }

// Both duelists draw the same 24-card harbour deck: cheap openers, a guard wall,
// surge finishers. Copies are listed once here so balance lives in one place.
export const DECK_RECIPE = [
  ['ember-imp', 2], ['wick-sprite', 2], ['cinder-fox', 2], ['lantern-warden', 1], ['pyre-dancer', 1],
  ['tide-pup', 2], ['harbour-seal', 2], ['mist-heron', 1], ['reef-golem', 1],
  ['kelp-scout', 2], ['dock-mouse', 2], ['mangrove-elder', 1], ['briar-stag', 1],
  ['star-moth', 2], ['comet-rider', 1], ['aurora-whale', 1],
];

// A tiny seeded RNG (mulberry32) so ?seed= deals the same duel every time —
// screenshots and playtests stay reproducible while real games feel shuffled.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffledDeck(rng) {
  const deck = [];
  for (const [id, copies] of DECK_RECIPE) for (let i = 0; i < copies; i++) deck.push(id);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
