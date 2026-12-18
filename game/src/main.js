// Lanternfall Duel — turn flow and input. Rules live in state.js, the Keeper's
// choices in ai.js, drawing in render.js; this file wires clicks and keys to
// them and paces the Keeper's turn so every blow can be read as it lands.

import { SIGILS, cardDef, makeRng, sigilSvg } from './cards.js';
import {
  attack, checkEnd, drawCard, effectiveAtk, emptyLanes, findCreature, legalTargets,
  logLine, makeCreature, newDuel, playCard, startTurn,
} from './state.js';
import { chooseAttack, choosePlay, keeperIntent } from './ai.js';
import { sfx, wakeAudio } from './audio.js';
import {
  boardCardEl, burstSparks, els, floatAt, hurtOrb, render, shakeTable, showEnd,
} from './render.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
let difficulty = params.get('difficulty') === 'storm' ? 'storm' : 'calm';
let state = newDuel(makeRng(seed), difficulty);
let view = freshView();
let busy = false;

function freshView() {
  return { selectedHand: null, attackerUid: null, targetUids: new Set(),
           faceTarget: false, openLanes: new Set(), justPlayedUid: null };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const myTurn = () => state.phase === 'playing' && state.turn === 'player' && !busy;

function draw() { render(state, view); refreshIntent(); }
function refreshIntent() {
  if (state.phase === 'over') {
    els.intent.innerHTML = state.winner === 'player'
      ? '🏮 The harbour is lit from pier to pier.' : '🌑 Darkness settles over the water.';
  } else if (state.turn === 'keeper') {
    els.intent.innerHTML = '🏮 The Keeper moves… watch his lanterns.';
  } else {
    els.intent.innerHTML = keeperIntent(state);
  }
}

function clearSelection() {
  view.selectedHand = null; view.attackerUid = null;
  view.targetUids = new Set(); view.faceTarget = false; view.openLanes = new Set();
}

// ---------- effects for rule events ----------
function floatXY(x, y, text, kind) {
  const node = document.createElement('div');
  node.className = `float-num ${kind}`;
  node.textContent = text;
  node.style.left = `${x}px`; node.style.top = `${y}px`;
  els.fx.appendChild(node);
  setTimeout(() => node.remove(), 1200);
}
function centre(el) {
  if (!el) return { x: innerWidth / 2, y: innerHeight / 2 };
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

async function animateEvents(events, before) {
  for (const ev of events) {
    if (ev.type === 'play') {
      sfx.play();
      const el = boardCardEl(ev.uid);
      if (el) burstSparks(el, 10);
    } else if (ev.type === 'spark') {
      sfx.spark();
      const orb = ev.target === 'keeper' ? els.keeperLife : els.playerLife;
      floatAt(orb, '−1 ✦', 'dmg'); hurtOrb(ev.target);
    } else if (ev.type === 'tide' && ev.amount > 0) {
      sfx.tide();
      floatAt(ev.side === 'player' ? els.playerLife : els.keeperLife, `+${ev.amount} ≈`, 'heal');
    } else if (ev.type === 'draw') {
      sfx.draw();
    } else if (ev.type === 'face-hit') {
      sfx.faceHit();
      const orb = ev.side === 'keeper' ? els.keeperLife : els.playerLife;
      floatAt(orb, `−${ev.amount}`, 'dmg'); hurtOrb(ev.side); burstSparks(orb, 18);
      if (ev.amount >= 4) shakeTable();
    } else if (ev.type === 'clash') {
      sfx.clash();
      const d = before.get(ev.defenderUid), a = before.get(ev.attackerUid);
      if (d) floatXY(d.x, d.y, `−${ev.dealt}`, 'dmg');
      if (a && ev.taken > 0) floatXY(a.x, a.y - 26, `−${ev.taken}`, 'dmg');
      if (ev.dealt >= 4 || ev.taken >= 4) shakeTable();
    } else if (ev.type === 'death') {
      sfx.death();
      const at = before.get(ev.uid);
      if (at) floatXY(at.x, at.y + 30, '🕯 sunk', 'info');
    }
  }
}

function snapshotPositions() {
  const map = new Map();
  document.querySelectorAll('.board-card').forEach((el) => {
    map.set(Number(el.dataset.uid), centre(el));
  });
  return map;
}

async function finishIfOver() {
  if (state.phase !== 'over') return false;
  clearSelection(); draw();
  await sleep(650);
  if (state.winner === 'player') sfx.win(); else sfx.lose();
  showEnd(state);
  return true;
}

// ---------- player actions ----------
async function playerPlayCard(handIndex, lane) {
  const def = cardDef(state.player.hand[handIndex]);
  clearSelection();
  const events = playCard(state, 'player', handIndex, lane);
  view.justPlayedUid = events[0].uid;
  draw();
  await animateEvents(events, new Map());
  view.justPlayedUid = null;
  logLine(state, `${def.name} lit on ${['West Pier', 'Lantern Row', 'East Pier'][lane]}. ` +
    (def.ability === 'swift' ? 'Swift — it may strike now!' : 'It wakes next round.'));
  draw();
  await finishIfOver();
}

async function playerAttack(attackerUid, target) {
  busy = true;
  const before = snapshotPositions();
  const el = boardCardEl(attackerUid);
  if (el) { el.style.setProperty('--lunge-y', '-38px'); el.classList.add('lunging'); }
  clearSelection(); draw();
  const el2 = boardCardEl(attackerUid);
  if (el2) { el2.style.setProperty('--lunge-y', '-38px'); el2.classList.add('lunging'); }
  await sleep(360);
  const events = attack(state, attackerUid, target);
  draw();
  await animateEvents(events, before);
  busy = false;
  draw();
  await finishIfOver();
}

function selectHandCard(index) {
  const id = state.player.hand[index];
  if (!id) return;
  const def = cardDef(id);
  if (def.cost > state.player.oil) {
    sfx.denied();
    logLine(state, `Not enough oil for ${def.name} (needs ${def.cost}, you have ${state.player.oil}).`);
    draw(); return;
  }
  if (emptyLanes(state, 'player').length === 0) {
    sfx.denied();
    logLine(state, 'All three piers are lit — attack, or end your turn.');
    draw(); return;
  }
  clearSelection();
  view.selectedHand = index;
  view.openLanes = new Set(emptyLanes(state, 'player'));
  sfx.select();
  logLine(state, `${def.name} chosen — click a glowing pier to light it.`);
  draw();
}

function selectAttacker(uid) {
  const found = findCreature(state, uid);
  if (!found) return;
  const c = found.creature;
  if (!c.ready) { sfx.denied(); logLine(state, `${c.name} is still waking (🌙) — it fights next round.`); draw(); return; }
  if (c.attacked) { sfx.denied(); logLine(state, `${c.name} has already struck this round.`); draw(); return; }
  clearSelection();
  view.attackerUid = uid;
  for (const t of legalTargets(state, c)) {
    if (t.kind === 'face') view.faceTarget = true;
    else view.targetUids.add(t.uid);
  }
  sfx.select();
  logLine(state, view.faceTarget
    ? `${c.name} (${effectiveAtk(state, c)}⚔) — strike a red spirit, or the Keeper's lanterns!`
    : `${c.name} (${effectiveAtk(state, c)}⚔) — choose its target.`);
  draw();
}

// ---------- Keeper turn, paced for readability ----------
async function keeperTurn() {
  busy = true;
  clearSelection();
  state.turn = 'keeper';
  startTurn(state, 'keeper');
  logLine(state, `— Round ${state.round}: the Keeper draws and gathers ${state.keeper.oil} oil. —`);
  draw();
  await sleep(750);

  // Play cards one at a time until oil or piers run out.
  for (let guard = 0; guard < 6; guard++) {
    const move = choosePlay(state);
    if (!move) break;
    const events = playCard(state, 'keeper', move.handIndex, move.lane);
    view.justPlayedUid = events[0].uid;
    draw();
    await animateEvents(events, new Map());
    view.justPlayedUid = null;
    draw();
    if (await finishIfOver()) { busy = false; return; }
    await sleep(620);
  }

  // Then attack with every ready spirit, in the Keeper's chosen order.
  for (let guard = 0; guard < 6; guard++) {
    const move = chooseAttack(state);
    if (!move) break;
    const before = snapshotPositions();
    const el = boardCardEl(move.attackerUid);
    if (el) { el.style.setProperty('--lunge-y', '38px'); el.classList.add('lunging'); }
    await sleep(380);
    const events = attack(state, move.attackerUid, move.target);
    draw();
    await animateEvents(events, before);
    draw();
    if (await finishIfOver()) { busy = false; return; }
    await sleep(560);
  }

  state.round += 1;
  startTurn(state, 'player');
  sfx.turn();
  logLine(state, `— Round ${state.round}: your turn. Oil ${state.player.oil}/${state.player.maxOil}, card drawn. —`);
  busy = false;
  draw();
}

async function endPlayerTurn() {
  if (!myTurn()) return;
  sfx.turn();
  await keeperTurn();
}

// ---------- input wiring ----------
document.addEventListener('click', (e) => {
  wakeAudio();
  if (!myTurn()) return;
  const handEl = e.target.closest('.hand-card');
  if (handEl) {
    const i = Number(handEl.dataset.hand);
    if (view.selectedHand === i) { clearSelection(); draw(); }
    else selectHandCard(i);
    return;
  }
  const slot = e.target.closest('.lane-slot.open-target');
  if (slot && view.selectedHand !== null) {
    playerPlayCard(view.selectedHand, Number(slot.dataset.lane));
    return;
  }
  if (e.target.closest('#keeper-life') && view.faceTarget && view.attackerUid) {
    playerAttack(view.attackerUid, { kind: 'face' });
    return;
  }
  const cardEl = e.target.closest('.board-card');
  if (cardEl) {
    const uid = Number(cardEl.dataset.uid);
    if (view.attackerUid && view.targetUids.has(uid)) {
      playerAttack(view.attackerUid, { kind: 'creature', uid });
    } else if (cardEl.dataset.side === 'player') {
      if (view.attackerUid === uid) { clearSelection(); draw(); }
      else selectAttacker(uid);
    } else {
      const found = findCreature(state, uid);
      if (found) {
        const c = found.creature;
        logLine(state, `Keeper's ${c.name}: ${effectiveAtk(state, c)}⚔ / ${c.hp}♥` +
          (c.ability ? ` — ${c.ability}.` : '.') +
          (view.attackerUid ? ' A Guard blocks the way!' : ''));
        draw();
      }
    }
    return;
  }
  if (view.selectedHand !== null || view.attackerUid) { clearSelection(); draw(); }
});

els.endTurn.addEventListener('click', () => { wakeAudio(); endPlayerTurn(); });

document.addEventListener('keydown', (e) => {
  wakeAudio();
  if (state.phase === 'title' && (e.key === 'Enter' || e.key === ' ')) { startGame(); return; }
  if (!myTurn()) return;
  if (e.key >= '1' && e.key <= '7') selectHandCard(Number(e.key) - 1);
  else if (e.key === 'Enter') endPlayerTurn();
  else if (e.key === 'Escape') { clearSelection(); draw(); }
});

// ---------- title / restart ----------
function buildLegend() {
  document.getElementById('sigil-legend').innerHTML = Object.entries(SIGILS).map(([key, s]) =>
    `<span class="legend-chip sigil-${key}" style="background:linear-gradient(160deg,rgba(0,0,0,.25),rgba(0,0,0,.45))">` +
    `${sigilSvg(key)}${s.label}</span>`).join('');
}

function setDifficulty(d) {
  difficulty = d;
  document.getElementById('diff-calm').classList.toggle('chosen', d === 'calm');
  document.getElementById('diff-storm').classList.toggle('chosen', d === 'storm');
}
document.getElementById('diff-calm').addEventListener('click', () => { wakeAudio(); sfx.select(); setDifficulty('calm'); });
document.getElementById('diff-storm').addEventListener('click', () => { wakeAudio(); sfx.select(); setDifficulty('storm'); });

function startGame() {
  wakeAudio();
  state = newDuel(makeRng(seed + Math.floor(Math.random() * 997)), difficulty);
  state.phase = 'playing';
  view = freshView(); busy = false;
  els.title.classList.add('hidden');
  els.end.classList.add('hidden');
  logLine(state, `Round 1 — you hold ${state.player.oil} oil. Click a card, then a pier. ${keeperIntent(state).replace(/<[^>]+>/g, '')}`);
  sfx.deal(); setTimeout(() => sfx.play(), 180);
  draw();
}
document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('again-btn').addEventListener('click', () => {
  els.end.classList.add('hidden');
  els.title.classList.remove('hidden');
  state.phase = 'title';
});

// ---------- screenshot / demo setups (?shot=cover|win|loss) ----------
// These deal a genuine mid-duel position through the same state functions the
// game uses, so screenshots show real renders; win/loss still need the final
// real click (attack the face / end the turn) to reach their end screens.
function place(side, cardId, lane, { hp = null, ready = true, attacked = false } = {}) {
  const c = makeCreature(cardId, side);
  if (hp !== null) c.hp = hp;
  c.ready = ready; c.attacked = attacked;
  state[side].board[lane] = c;
  return c;
}
function setHand(side, ids) { state[side].hand = [...ids]; }

function setupShot(kind) {
  state = newDuel(makeRng(20261218), 'calm');
  state.phase = 'playing';
  view = freshView();
  els.title.classList.add('hidden');
  if (kind === 'cover') {
    state.round = 5;
    state.player.life = 14; state.keeper.life = 11;
    state.player.maxOil = 6; state.player.oil = 5; // exactly enough for the Whale
    state.keeper.maxOil = 6; state.keeper.oil = 1;
    place('keeper', 'lantern-warden', 0, { hp: 4 });
    place('keeper', 'pyre-dancer', 1, { hp: 3 });
    place('keeper', 'mist-heron', 2, { hp: 2 });
    place('player', 'briar-stag', 0, { hp: 4 });
    place('player', 'kelp-scout', 1, { hp: 1, attacked: true });
    // East pier left open with a Surge whale selected in hand: the decision frame.
    setHand('player', ['aurora-whale', 'wick-sprite', 'harbour-seal', 'comet-rider', 'tide-pup']);
    setHand('keeper', ['cinder-fox', 'star-moth', 'reef-golem', 'ember-imp']);
    state.player.deck = state.player.deck.slice(0, 13);
    state.keeper.deck = state.keeper.deck.slice(0, 12);
    state.player.discard = ['ember-imp', 'dock-mouse', 'kelp-scout'];
    state.keeper.discard = ['tide-pup', 'wick-sprite'];
    logLine(state, 'Pyre Dancer surges beside the Warden — your Aurora Whale answers on the East Pier?');
    draw();
    selectHandCard(0); // whale selected, open pier glowing
    return;
  }
  if (kind === 'win') {
    state.round = 7;
    state.player.life = 9; state.keeper.life = 3;
    state.player.maxOil = 6; state.player.oil = 3;
    state.keeper.maxOil = 6; state.keeper.oil = 0;
    place('keeper', 'harbour-seal', 0, { hp: 2 });
    place('player', 'comet-rider', 1, { hp: 2 }); // 4⚔, open pier opposite: lethal
    place('player', 'lantern-warden', 2, { hp: 5 });
    setHand('player', ['wick-sprite', 'tide-pup', 'cinder-fox']);
    setHand('keeper', ['star-moth', 'ember-imp']);
    logLine(state, 'The Keeper flickers at 3 lantern-life — Comet Rider can finish this!');
    draw();
    return;
  }
  if (kind === 'loss') {
    state.round = 8;
    state.player.life = 2; state.keeper.life = 12;
    state.player.maxOil = 6; state.player.oil = 1;
    state.keeper.maxOil = 6; state.keeper.oil = 2;
    place('keeper', 'aurora-whale', 1, { hp: 5 });
    place('keeper', 'cinder-fox', 2, { hp: 2 });
    place('player', 'kelp-scout', 0, { hp: 1, attacked: true });
    setHand('player', ['tide-pup']);
    setHand('keeper', ['wick-sprite', 'harbour-seal', 'star-moth']);
    logLine(state, 'Two lanterns left and the Aurora Whale bears down…');
    draw();
  }
}

// ---------- boot ----------
buildLegend();
setDifficulty(difficulty);
const shot = params.get('shot');
if (shot === 'cover' || shot === 'win' || shot === 'loss') setupShot(shot);
else { state.phase = 'title'; draw(); }

// A small handle for automated playtests (read-only intent; the game needs no console).
window.Lanternfall = {
  get state() { return state; },
  get view() { return view; },
  startGame, endPlayerTurn, selectHandCard, selectAttacker,
};
