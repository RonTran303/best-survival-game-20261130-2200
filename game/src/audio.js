// Tiny synthesised sound effects for Ashen Vale Survival.
// Everything is generated with the Web Audio API at play time: no audio
// files, no network. Silent until the player first interacts with the page.
let ctx = null;

function audio() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

/** A short blip: frequency slides from `from` to `to` over `seconds`. */
export function blip(from, to, seconds, type = 'sine', gain = 0.06) {
  const ac = audio();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, ac.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), ac.currentTime + seconds);
    g.gain.setValueAtTime(gain, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + seconds);
    osc.connect(g).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + seconds);
  } catch {
    // Sound is garnish; a failure here must never break the game.
  }
}

export const sfx = {
  chop() { blip(220, 90, 0.08, 'triangle', 0.08); },
  gather() { blip(520, 880, 0.12, 'sine', 0.07); },
  build() { blip(180, 320, 0.16, 'square', 0.05); },
  hurt() { blip(160, 60, 0.25, 'sawtooth', 0.09); },
  eat() { blip(400, 600, 0.1, 'sine', 0.06); },
  wolf() { blip(300, 90, 0.5, 'sawtooth', 0.05); },
};
