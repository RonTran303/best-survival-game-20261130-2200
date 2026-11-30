// Keyboard and mouse input for Ashen Vale Survival.
// WASD / arrows move, Shift sprints, E gathers, Q eats, 1-3 pick a building,
// mouse click swings the axe or places the chosen building.
export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, clicked: null };
  const input = {
    keys, mouse,
    /** Normalised movement vector for this frame. */
    move() {
      let mx = 0; let my = 0;
      if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
      if (keys.has('d') || keys.has('arrowright')) mx += 1;
      if (keys.has('w') || keys.has('arrowup')) my -= 1;
      if (keys.has('s') || keys.has('arrowdown')) my += 1;
      const len = Math.hypot(mx, my);
      if (len > 0) { mx /= len; my /= len; }
      return { mx, my, sprint: keys.has('shift') };
    },
  };
  window.addEventListener('keydown', (e) => {
    keys.add(e.key.toLowerCase());
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.clicked = {
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height),
      button: e.button,
    };
  });
  return input;
}

/** Consume a just-pressed key (edge trigger for E, Q, 1-3, R). */
export function pressed(input, key) {
  if (!input.keys.has(key)) return false;
  input.keys.delete(key);
  return true;
}
