// The Keeper's brain: readable on purpose. He telegraphs his intent before his
// turn, plays the strongest spirits his oil allows, takes favourable trades,
// and goes for your lanterns when he is ahead — so you can plan against him.

import { cardDef } from './cards.js';
import { effectiveAtk, emptyLanes, guardsOf, legalTargets, readyAttackers } from './state.js';

function creatureValue(state, c) {
  let v = effectiveAtk(state, c) * 1.6 + c.hp;
  if (c.ability === 'guard') v += 2.2;
  if (c.ability === 'surge') v += 1.2;
  if (c.ability === 'swift') v += 0.8;
  return v;
}

function handValue(id) {
  const d = cardDef(id);
  let v = d.atk * 1.6 + d.hp + d.cost * 0.4;
  if (d.ability === 'guard') v += 2.2;
  if (d.ability === 'draw') v += 1.6;
  if (d.ability === 'spark') v += 1.1;
  if (d.ability === 'tide') v += 1.0;
  if (d.ability === 'surge') v += 1.2;
  if (d.ability === 'swift') v += 0.8;
  return v;
}

// One honest sentence about what the Keeper is about to do, shown on his turn
// approach so the player can counter it (drop a Guard, race, or trade first).
export function keeperIntent(state) {
  const ready = readyAttackers(state, 'keeper');
  const facePower = ready.reduce((sum, c) => {
    const lane = state.keeper.board.findIndex((x) => x && x.uid === c.uid);
    return sum + (!state.player.board[lane] && guardsOf(state, 'player').length === 0
      ? effectiveAtk(state, c) : 0);
  }, 0);
  if (facePower >= state.player.life && facePower > 0)
    return '☠ The Keeper means to <b>snuff your last lanterns</b> — block or race him!';
  const playerGuards = guardsOf(state, 'player');
  if (playerGuards.length > 0)
    return `🛡 The Keeper must chew through your <b>${playerGuards[0].name}</b> (Guard, ${playerGuards[0].hp}♥) first.`;
  if (facePower >= 5)
    return `🔥 The Keeper will strike your lanterns for about <b>${facePower}</b> — fill the empty piers!`;
  const big = state.keeper.hand.map(cardDef).filter((d) => d.cost <= Math.min(6, state.round + 2))
    .sort((a, b) => b.cost - a.cost)[0];
  if (big && big.cost >= 4)
    return `🏮 The Keeper is saving oil for something big — a <b>${big.cost}-oil spirit</b> is coming.`;
  if (ready.length > 0)
    return '⚔ The Keeper will trade spirits where the exchange favours him.';
  return '🌙 The Keeper watches the water, oil gathering…';
}

// Choose the next card to play, or null. Greedy by value-per-oil, but a Guard
// jumps the queue when the Keeper's life is low, and Surge wants a sigil-mate.
export function choosePlay(state) {
  const k = state.keeper;
  const lanes = emptyLanes(state, 'keeper');
  if (lanes.length === 0) return null;
  let best = null;
  k.hand.forEach((id, handIndex) => {
    const def = cardDef(id);
    if (def.cost > k.oil) return;
    let score = handValue(id) / (def.cost + 0.6);
    if (def.ability === 'guard' && k.life <= 9) score += 2.4;
    // Never waste a Tide heal at full lanterns while a bigger spirit is
    // one round of oil away — hold it and let the heal matter later.
    if (def.ability === 'tide' && k.life >= k.maxLife - 1) {
      const biggerSoon = k.hand.some((other) => cardDef(other).cost === k.maxOil + 1);
      score -= biggerSoon ? 4.5 : 1.2;
    }
    if (def.ability === 'surge' && k.board.some((c) => c && c.sigil === def.sigil)) score += 1.5;
    if (def.ability === 'spark' && state.player.life <= 2) score += 3;
    if (!best || score > best.score) best = { handIndex, score, def };
  });
  if (!best) return null;
  // Lane choice: a Guard shelters the emptiest pier; attackers prefer a pier
  // whose opposite number they can kill, else an open run at the face.
  let lane = lanes[0];
  let laneScore = -Infinity;
  for (const i of lanes) {
    const opposite = state.player.board[i];
    let s = 0;
    if (best.def.ability === 'guard') s += opposite ? 1 : 2.5;
    else if (!opposite) s += 2;
    else if (best.def.atk >= opposite.hp) s += 1.6;
    else s -= 0.5;
    if (s > laneScore) { laneScore = s; lane = i; }
  }
  return { handIndex: best.handIndex, lane };
}

// Choose one attack, or null when no ready spirit has a legal target.
// Order of thought: lethal face > kill a Guard > favourable trade > face when
// ahead > any trade that removes a bigger threat.
export function chooseAttack(state) {
  const ready = readyAttackers(state, 'keeper')
    .sort((a, b) => effectiveAtk(state, b) - effectiveAtk(state, a));
  for (const attacker of ready) {
    const power = effectiveAtk(state, attacker);
    const targets = legalTargets(state, attacker);
    const face = targets.find((t) => t.kind === 'face');
    if (face && power >= state.player.life) return { attackerUid: attacker.uid, target: face };
  }
  let best = null;
  for (const attacker of ready) {
    const power = effectiveAtk(state, attacker);
    for (const target of legalTargets(state, attacker)) {
      let score = -Infinity;
      if (target.kind === 'face') {
        score = power * 1.35 + (state.keeper.life >= state.player.life ? 1.6 : 0);
        if (state.player.life <= 8) score += 2.2;
      } else {
        const defender = state.player.board.find((c) => c && c.uid === target.uid);
        if (!defender) continue;
        const kills = power >= defender.hp;
        const survives = attacker.hp > effectiveAtk(state, defender);
        score = (kills ? creatureValue(state, defender) : power * 0.7)
          - (survives ? 0 : creatureValue(state, attacker) * 0.85);
        if (defender.ability === 'guard') {
          score += 1.8;
          // Patience at the wall: if a bigger ready spirit can fell this
          // Guard alone, do not feed a small one into it first.
          const biggerCanKill = ready.some((other) => other.uid !== attacker.uid &&
            effectiveAtk(state, other) >= defender.hp);
          if (!kills && biggerCanKill) score -= 3.2;
        }
        if (kills && survives) score += 2;
      }
      if (!best || score > best.score) best = { attackerUid: attacker.uid, target, score };
    }
  }
  // The Keeper never throws a spirit away for nothing: a truly bad trade waits.
  if (best && best.score < -2.5 && state.round > 2) return null;
  return best ? { attackerUid: best.attackerUid, target: best.target } : null;
}
