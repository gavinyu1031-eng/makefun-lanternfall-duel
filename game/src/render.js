// DOM rendering for Lanternfall Duel. The whole table re-renders from state on
// every change (it is small), while one-shot effects — floating damage numbers,
// lantern sparks, screen shake — are layered on top by the fx helpers below.

import { ABILITIES, SIGILS, cardDef, sigilSvg } from './cards.js';
import { effectiveAtk, surgeActive } from './state.js';

const $ = (id) => document.getElementById(id);

export const els = {
  table: $('table'), intent: $('intent-line'), log: $('log-line'), round: $('round-badge'),
  keeperHand: $('keeper-hand'), keeperRow: $('keeper-row'), playerRow: $('player-row'),
  playerHand: $('player-hand'), keeperLife: $('keeper-life'), playerLife: $('player-life'),
  keeperLifeNum: $('keeper-life-num'), playerLifeNum: $('player-life-num'),
  keeperOil: $('keeper-oil'), playerOil: $('player-oil'),
  keeperPiles: $('keeper-piles'), playerPiles: $('player-piles'),
  endTurn: $('end-turn'), fx: $('fx-layer'),
  title: $('title-screen'), end: $('end-screen'),
  endTitle: $('end-title'), endText: $('end-text'), endStats: $('end-stats'), endLanterns: $('end-lanterns'),
  sr: $('sr-status'),
};

function oilHtml(side, label) {
  let drops = '';
  for (let i = 0; i < side.maxOil; i++)
    drops += `<span class="${i < side.oil ? 'full' : 'spent'}">💧</span>`;
  return `<div class="oil-title">${label} OIL</div><div class="oil-drops">${drops || '—'}</div>` +
    `<div class="oil-num">${side.oil} / ${side.maxOil}</div>`;
}

function pilesHtml(side, who) {
  return `${who} deck <b>${side.deck.length}</b><br>sunk <b>${side.discard.length}</b>`;
}

function abilityHtml(ability) {
  if (!ability) return '';
  const a = ABILITIES[ability];
  return `<div class="ability">${a.icon} ${a.text}</div>`;
}

function cardFace({ name, sigil, cost, atk, hp, maxHp, ability, boosted }) {
  const wounded = hp < maxHp ? ' wounded' : '';
  return `<div class="art"></div>
    <div class="glyph">${sigilSvg(sigil, '#ffffff')}</div>
    <div class="cost" title="Oil cost">${cost}</div>
    <div class="sigil-tag">${sigilSvg(sigil)}${SIGILS[sigil].label}</div>
    <div class="cname">${name}</div>
    ${abilityHtml(ability)}
    <div class="stats">
      <div class="atk${boosted ? ' boosted' : ''}" title="Attack">${atk}</div>
      <div class="hp${wounded}" title="Health">${hp}</div>
    </div>`;
}

// view = { selectedHand, attackerUid, targetUids:Set, faceTarget, openLanes:Set, justPlayedUid }
export function render(state, view) {
  els.keeperLifeNum.textContent = Math.max(0, state.keeper.life);
  els.playerLifeNum.textContent = Math.max(0, state.player.life);
  els.keeperOil.innerHTML = oilHtml(state.keeper, 'KEEPER');
  els.playerOil.innerHTML = oilHtml(state.player, 'YOUR');
  els.keeperPiles.innerHTML = pilesHtml(state.keeper, 'Keeper');
  els.playerPiles.innerHTML = pilesHtml(state.player, 'Your');
  els.round.textContent = `ROUND ${state.round} · ${state.turn === 'player' ? 'YOUR TURN' : "KEEPER'S TURN"}`;
  const last = state.log[state.log.length - 1];
  if (last) { els.log.textContent = last; els.sr.textContent = last; }

  // Keeper hand: face-down backs, count readable.
  els.keeperHand.innerHTML = state.keeper.hand.map((_, i) =>
    `<div class="card-back" style="animation-delay:${i * 60}ms"></div>`).join('') +
    `<span class="hand-count">× ${state.keeper.hand.length} in hand</span>`;

  renderRow(state, 'keeper', view);
  renderRow(state, 'player', view);

  // Player hand: big face-up cards, unaffordable ones dimmed, number-key hints.
  els.playerHand.innerHTML = state.player.hand.map((id, i) => {
    const d = cardDef(id);
    const cls = ['card', 'hand-card', `sigil-${d.sigil}`];
    if (view.selectedHand === i) cls.push('selected');
    if (d.cost > state.player.oil || state.turn !== 'player') cls.push('unaffordable');
    return `<div class="${cls.join(' ')}" data-hand="${i}" role="button" tabindex="0"
      aria-label="${d.name}, cost ${d.cost}, attack ${d.atk}, health ${d.hp}"
      style="animation-delay:${i * 70}ms">
      <div class="key-hint">${i + 1}</div>
      ${cardFace({ ...d, maxHp: d.hp, boosted: false })}
    </div>`;
  }).join('') || '<div style="color:#9fd8cb;font-weight:700;padding-bottom:80px">Hand empty — end your turn to draw.</div>';

  els.keeperLife.classList.toggle('targetable', !!view.faceTarget);
  els.endTurn.disabled = state.phase !== 'playing' || state.turn !== 'player';
  els.endTurn.textContent = state.turn === 'player' ? 'END TURN ⏎' : 'KEEPER…';
}

function renderRow(state, side, view) {
  const row = side === 'keeper' ? els.keeperRow : els.playerRow;
  row.innerHTML = state[side].board.map((c, lane) => {
    if (!c) {
      const open = side === 'player' && view.openLanes.has(lane);
      return `<div class="lane-slot${open ? ' open-target' : ''}" data-lane="${lane}" data-side="${side}">
        ${open ? '<span class="slot-hint">▼ LIGHT HERE ▼</span>' : ''}</div>`;
    }
    const cls = ['card', 'board-card', `sigil-${c.sigil}`];
    const mine = side === 'player';
    if (mine && c.ready && !c.attacked && state.turn === 'player' && state.phase === 'playing') cls.push('ready');
    if (mine && !c.ready) cls.push('sleeping');
    if (mine && c.attacked) cls.push('spent');
    if (view.attackerUid === c.uid) cls.push('attacker');
    if (view.targetUids.has(c.uid)) cls.push('targetable');
    if (view.justPlayedUid === c.uid) cls.push('just-played');
    let badge = '';
    if (mine && !c.ready) badge = '<div class="state-badge">🌙 waking…</div>';
    else if (mine && c.attacked) badge = '<div class="state-badge">✓ struck</div>';
    else if (surgeActive(state, c)) badge = '<div class="state-badge">⇈ SURGE +2</div>';
    else if (c.ability === 'guard') badge = '<div class="state-badge">🛡 GUARD</div>';
    // A state badge (GUARD / SURGE / waking / struck) replaces the ability
    // line on the small board card — both at once would overlap and blur.
    return `<div class="lane-slot" data-lane="${lane}" data-side="${side}">
      <div class="${cls.join(' ')}" data-uid="${c.uid}" data-side="${side}" role="button" tabindex="0"
        aria-label="${c.name}, attack ${effectiveAtk(state, c)}, health ${c.hp}">
        ${cardFace({ name: c.name, sigil: c.sigil, cost: c.cost, atk: effectiveAtk(state, c),
                     hp: c.hp, maxHp: c.maxHp, ability: badge ? null : c.ability,
                     boosted: surgeActive(state, c) })}
        ${badge}
      </div></div>`;
  }).join('');
}

// ---------- one-shot effects ----------
function centreOf(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export function floatAt(el, text, kind) {
  if (!el) return;
  const { x, y } = centreOf(el);
  const node = document.createElement('div');
  node.className = `float-num ${kind}`;
  node.textContent = text;
  node.style.left = `${x}px`; node.style.top = `${y}px`;
  els.fx.appendChild(node);
  setTimeout(() => node.remove(), 1200);
}

export function burstSparks(el, count = 16) {
  if (!el) return;
  const { x, y } = centreOf(el);
  for (let i = 0; i < count; i++) {
    const s = document.createElement('div');
    s.className = 'spark';
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const dist = 70 + Math.random() * 130;
    s.style.left = `${x}px`; s.style.top = `${y}px`;
    s.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    s.style.setProperty('--dy', `${Math.sin(angle) * dist - 50}px`);
    s.style.animationDelay = `${Math.random() * 0.15}s`;
    els.fx.appendChild(s);
    setTimeout(() => s.remove(), 1750);
  }
}

export function shakeTable() {
  els.table.classList.remove('shake');
  void els.table.offsetWidth; // restart the animation
  els.table.classList.add('shake');
}

export function hurtOrb(side) {
  const orb = side === 'keeper' ? els.keeperLife : els.playerLife;
  orb.classList.remove('hurt');
  void orb.offsetWidth;
  orb.classList.add('hurt');
}

export function boardCardEl(uid) {
  return document.querySelector(`.board-card[data-uid="${uid}"]`);
}

export function showEnd(state) {
  const won = state.winner === 'player';
  els.end.classList.remove('hidden');
  els.end.querySelector('.end-card').classList.toggle('lost', !won);
  els.endLanterns.textContent = won ? '🏮 ✨ 🏮 ✨ 🏮' : '🌑 🕯 🌑 🕯 🌑';
  els.endTitle.textContent = won ? 'ALL LANTERNS LIT!' : 'THE LANTERNS GO DARK';
  els.endText.textContent = won
    ? 'The Keeper bows and rows into the mist. Every pier of the harbour glows gold — the night is yours, Lamplighter.'
    : 'One by one your lanterns gutter and sink. The Keeper trims his wick and waits, patient as the tide, for your return.';
  els.endStats.innerHTML = `
    <div><b>${state.round}</b><span>ROUNDS</span></div>
    <div><b>${state.stats.dealt}</b><span>DAMAGE DEALT</span></div>
    <div><b>${state.stats.slain}</b><span>SPIRITS SUNK</span></div>
    <div><b>${Math.max(0, state.player.life)}</b><span>YOUR LANTERNS</span></div>
    <div><b>${state.difficulty === 'storm' ? '⛈ STORM' : '🌙 CALM'}</b><span>DIFFICULTY</span></div>`;
  if (won) burstSparks(els.endTitle, 42);
}
