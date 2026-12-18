// Pure duel rules for Lanternfall Duel: no DOM here, so the same functions drive
// the player's clicks, the Keeper's brain and the screenshot setups.

import { cardDef, shuffledDeck } from './cards.js';

export const LANES = 3;
export const MAX_OIL = 6;
export const START_HAND = 5;
export const MAX_HAND = 7;

let uidCounter = 1;

export function makeCreature(cardId, owner) {
  const def = cardDef(cardId);
  return {
    uid: uidCounter++, cardId, owner,
    name: def.name, sigil: def.sigil, cost: def.cost,
    atk: def.atk, hp: def.hp, maxHp: def.hp, ability: def.ability,
    // A spirit lit this round is still catching its breath unless it is Swift.
    ready: def.ability === 'swift',
    attacked: false,
  };
}

function makeSide(rng, life) {
  const deck = shuffledDeck(rng);
  return {
    life, maxLife: life, oil: 0, maxOil: 0,
    deck, hand: [], discard: [],
    board: [null, null, null],
  };
}

export function newDuel(rng, difficulty) {
  const storm = difficulty === 'storm';
  const state = {
    rng, difficulty,
    round: 1, turn: 'player', phase: 'title', // title | playing | keeper | over
    player: makeSide(rng, 20),
    keeper: makeSide(rng, storm ? 24 : 20),
    log: [], stats: { played: 0, dealt: 0, taken: 0, slain: 0 },
    winner: null,
  };
  state.keeper.oilBonus = storm ? 1 : 0;
  for (let i = 0; i < START_HAND; i++) { drawCard(state, 'player'); drawCard(state, 'keeper'); }
  startTurn(state, 'player');
  return state;
}

export function foeOf(side) { return side === 'player' ? 'keeper' : 'player'; }

export function logLine(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
}

export function drawCard(state, side) {
  const s = state[side];
  if (s.hand.length >= MAX_HAND) return null;
  if (s.deck.length === 0) {
    // An empty oil-lamp deck burns its owner: fatigue keeps late games decisive.
    s.life -= 1;
    logLine(state, `${side === 'player' ? 'Your' : "The Keeper's"} deck is dry — 1 lantern sputters out.`);
    checkEnd(state);
    return null;
  }
  const id = s.deck.pop();
  s.hand.push(id);
  return id;
}

// Oil refills and grows by one each round, capped at six: round 1 starts at two
// so the opening hand always has a real choice in it.
export function startTurn(state, side) {
  const s = state[side];
  state.turn = side;
  s.maxOil = Math.min(MAX_OIL, 1 + state.round + (s.oilBonus || 0));
  s.oil = s.maxOil;
  for (const c of s.board) if (c) { c.ready = true; c.attacked = false; }
  if (!(state.round === 1 && side === 'player')) drawCard(state, side);
}

export function endRoundIfNeeded(state) {
  if (state.turn === 'keeper') state.round += 1;
}

// Surge reads the board live: +2 attack while another same-sigil ally stands.
export function effectiveAtk(state, creature) {
  let atk = creature.atk;
  if (creature.ability === 'surge') {
    const allies = state[creature.owner].board;
    if (allies.some((c) => c && c.uid !== creature.uid && c.sigil === creature.sigil)) atk += 2;
  }
  return atk;
}

export function surgeActive(state, creature) {
  return creature.ability === 'surge' && effectiveAtk(state, creature) > creature.atk;
}

export function emptyLanes(state, side) {
  const out = [];
  state[side].board.forEach((c, i) => { if (!c) out.push(i); });
  return out;
}

export function guardsOf(state, side) {
  return state[side].board.filter((c) => c && c.ability === 'guard');
}

// Legal targets for an attacker: any enemy spirit, or the enemy face when the
// pier opposite stands empty — but a Guard anywhere must be fought first.
export function legalTargets(state, attacker) {
  const foe = foeOf(attacker.owner);
  const lane = state[attacker.owner].board.findIndex((c) => c && c.uid === attacker.uid);
  const guards = guardsOf(state, foe);
  if (guards.length > 0) return guards.map((c) => ({ kind: 'creature', uid: c.uid }));
  const targets = state[foe].board.filter(Boolean).map((c) => ({ kind: 'creature', uid: c.uid }));
  if (!state[foe].board[lane]) targets.push({ kind: 'face' });
  return targets;
}

export function findCreature(state, uid) {
  for (const side of ['player', 'keeper']) {
    const lane = state[side].board.findIndex((c) => c && c.uid === uid);
    if (lane >= 0) return { creature: state[side].board[lane], side, lane };
  }
  return null;
}

// Play hand[handIndex] into a lane. Returns an event list the view animates:
// {type:'spark'|'tide'|'draw'|'play', ...}. Assumes the move is legal.
export function playCard(state, side, handIndex, lane) {
  const s = state[side];
  const cardId = s.hand[handIndex];
  const def = cardDef(cardId);
  s.hand.splice(handIndex, 1);
  s.oil -= def.cost;
  const creature = makeCreature(cardId, side);
  s.board[lane] = creature;
  if (side === 'player') state.stats.played += 1;
  const events = [{ type: 'play', side, lane, uid: creature.uid, name: def.name }];
  logLine(state, `${side === 'player' ? 'You light' : 'Keeper lights'} ${def.name} (${def.cost} oil).`);
  if (def.ability === 'spark') {
    const foe = foeOf(side);
    state[foe].life -= 1;
    if (side === 'player') state.stats.dealt += 1; else state.stats.taken += 1;
    events.push({ type: 'spark', side, target: foe, amount: 1 });
    logLine(state, `✦ Spark singes ${foe === 'player' ? 'your' : "the Keeper's"} lanterns for 1.`);
  } else if (def.ability === 'tide') {
    const healed = Math.min(2, s.maxLife - s.life);
    s.life += healed;
    events.push({ type: 'tide', side, amount: healed });
    if (healed > 0) logLine(state, `≈ Tide restores ${healed} lantern-life.`);
  } else if (def.ability === 'draw') {
    const drew = drawCard(state, side);
    events.push({ type: 'draw', side, drew: !!drew });
    if (drew) logLine(state, `🃏 ${def.name} draws a card.`);
  }
  checkEnd(state);
  return events;
}

// One attack. Creatures strike back with their own attack; the face cannot.
// Returns events for damage numbers, deaths and the win check.
export function attack(state, attackerUid, target) {
  const found = findCreature(state, attackerUid);
  if (!found) return [];
  const { creature: attacker } = found;
  const foe = foeOf(attacker.owner);
  const power = effectiveAtk(state, attacker);
  attacker.attacked = true;
  const events = [{ type: 'lunge', uid: attacker.uid, from: attacker.owner }];
  if (target.kind === 'face') {
    state[foe].life -= power;
    if (attacker.owner === 'player') state.stats.dealt += power; else state.stats.taken += power;
    events.push({ type: 'face-hit', side: foe, amount: power, attackerName: attacker.name });
    logLine(state, `${attacker.name} strikes ${foe === 'player' ? 'your' : "the Keeper's"} lanterns for ${power}!`);
  } else {
    const hit = findCreature(state, target.uid);
    if (!hit) return events;
    const defender = hit.creature;
    const back = effectiveAtk(state, defender);
    defender.hp -= power;
    attacker.hp -= back;
    events.push({ type: 'clash', attackerUid: attacker.uid, defenderUid: defender.uid, dealt: power, taken: back });
    logLine(state, `${attacker.name} (${power}⚔) clashes with ${defender.name} (${back}⚔ back).`);
    for (const c of [defender, attacker]) {
      if (c.hp <= 0) {
        const grave = findCreature(state, c.uid);
        if (grave) {
          state[grave.side].board[grave.lane] = null;
          state[grave.side].discard.push(c.cardId);
          if (c.owner === 'keeper') state.stats.slain += 1;
          events.push({ type: 'death', uid: c.uid, side: c.owner, lane: grave.lane, name: c.name });
          logLine(state, `🕯 ${c.name} gutters out and sinks.`);
        }
      }
    }
  }
  checkEnd(state);
  return events;
}

export function checkEnd(state) {
  if (state.phase === 'over') return;
  if (state.keeper.life <= 0) { state.winner = 'player'; state.phase = 'over'; }
  else if (state.player.life <= 0) { state.winner = 'keeper'; state.phase = 'over'; }
}

export function canPlayAnything(state, side) {
  const s = state[side];
  return emptyLanes(state, side).length > 0 &&
    s.hand.some((id) => cardDef(id).cost <= s.oil);
}

export function readyAttackers(state, side) {
  return state[side].board.filter((c) => c && c.ready && !c.attacked);
}
