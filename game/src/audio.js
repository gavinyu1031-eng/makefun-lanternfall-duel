// Harbour sounds, all synthesized with WebAudio: no audio files, works offline.
// Chimes for lanterns, a low thud for clashes, a soft splash when a spirit sinks.

let ctx = null;
let master = null;

export function wakeAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  } catch { ctx = null; }
}

function tone(freq, { type = 'sine', dur = 0.35, gain = 0.22, slide = null, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise({ dur = 0.25, gain = 0.2, freq = 900, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

// A pentatonic ladder, so every chime sits in the same harbour key.
const LADDER = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export const sfx = {
  deal()   { noise({ dur: 0.12, gain: 0.10, freq: 2400 }); },
  select() { tone(LADDER[2], { type: 'triangle', dur: 0.18, gain: 0.14 }); },
  play()   { tone(LADDER[0], { type: 'triangle', dur: 0.4, gain: 0.2 });
             tone(LADDER[3], { dur: 0.5, gain: 0.16, delay: 0.07 }); noise({ dur: 0.15, gain: 0.08, freq: 1600 }); },
  spark()  { tone(1568, { type: 'square', dur: 0.16, gain: 0.07, slide: 784 }); },
  tide()   { tone(392, { dur: 0.55, gain: 0.16, slide: 587 }); noise({ dur: 0.4, gain: 0.05, freq: 700 }); },
  draw()   { tone(LADDER[4], { type: 'triangle', dur: 0.22, gain: 0.13 }); },
  clash()  { noise({ dur: 0.22, gain: 0.30, freq: 650 }); tone(98, { dur: 0.35, gain: 0.30, slide: 55 }); },
  faceHit(){ noise({ dur: 0.3, gain: 0.34, freq: 500 }); tone(82, { dur: 0.5, gain: 0.36, slide: 44 });
             tone(1175, { dur: 0.4, gain: 0.10, delay: 0.03 }); },
  death()  { tone(659, { dur: 0.7, gain: 0.16, slide: 196 }); noise({ dur: 0.5, gain: 0.07, freq: 500, delay: 0.08 }); },
  denied() { tone(196, { type: 'square', dur: 0.16, gain: 0.07 }); },
  turn()   { tone(LADDER[1], { type: 'triangle', dur: 0.3, gain: 0.14 });
             tone(LADDER[3], { type: 'triangle', dur: 0.36, gain: 0.12, delay: 0.1 }); },
  win()    { LADDER.forEach((f, i) => tone(f, { type: 'triangle', dur: 0.9, gain: 0.2, delay: i * 0.13 }));
             tone(1318.5, { dur: 1.4, gain: 0.16, delay: 0.82 }); },
  lose()   { [392, 349.23, 311.13, 261.63].forEach((f, i) =>
               tone(f, { dur: 0.9, gain: 0.18, delay: i * 0.24 })); },
};
