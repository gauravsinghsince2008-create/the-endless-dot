// production-focused dot behavior (ES Module)
const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');

let DPR = Math.max(1, window.devicePixelRatio || 1);

function resize() {
  DPR = Math.max(1, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * DPR);
  canvas.height = Math.floor(window.innerHeight * DPR);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// Utilities
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const len = (x, y) => Math.sqrt(x*x + y*y);
const lerp = (a, b, t) => a + (b - a) * t;
const rgb = (r,g,b) => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;

// State
const dot = {
  x: innerWidth * 0.55,
  y: innerHeight * 0.5,
  vx: 0, vy: 0,
  r: 14,
  color: { r: 100, g: 170, b: 255 }, // calm blue
  scared: 0 // 0..1
};

const cursor = {
  x: innerWidth / 2,
  y: innerHeight / 2,
  prevX: null, prevY: null,
  vx: 0, vy: 0,
  lastMove: performance.now()
};

const trail = [];
const MAX_TRAIL = 260;

// Track mouse
window.addEventListener('mousemove', (e) => {
  const now = performance.now();
  const dt = Math.max(1, now - cursor.lastMove);
  cursor.lastMove = now;
  cursor.prevX = cursor.x;
  cursor.prevY = cursor.y;
  cursor.x = e.clientX;
  cursor.y = e.clientY;
  if (cursor.prevX !== null) {
    cursor.vx = (cursor.x - cursor.prevX) / (dt/16);
    cursor.vy = (cursor.y - cursor.prevY) / (dt/16);
  }
});

// Optional: keyboard quick-teleport (debugging accessible by keyboard)
window.addEventListener('keydown', (ev) => {
  if (ev.code === 'Space') {
    teleportDot();
  }
});

// Teleport routine
function teleportDot() {
  const pad = 80;
  const w = innerWidth, h = innerHeight;
  let nx = clamp(w - dot.x + (Math.random()*160 - 80), pad, w - pad);
  let ny = clamp(h - dot.y + (Math.random()*160 - 80), pad, h - pad);
  const dx = nx - cursor.x, dy = ny - cursor.y;
  if (len(dx, dy) < 220) {
    const ang = Math.atan2(dy, dx);
    nx = cursor.x + Math.cos(ang) * 280;
    ny = cursor.y + Math.sin(ang) * 280;
  }
  dot.x = clamp(nx, pad, w - pad);
  dot.y = clamp(ny, pad, h - pad);
  dot.vx = dot.vy = 0;
  // brief big trail flash
  trail.push({x: dot.x, y: dot.y, life: 1.0, sz: dot.r * 4, alpha: 0.5, flash: true});
}

// Main animation
let last = performance.now();
function frame(now) {
  const dt = Math.min(40, now - last); last = now;

  // clear canvas
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // geometry to cursor
  const dx = cursor.x - dot.x;
  const dy = cursor.y - dot.y;
  const dist = Math.max(0.0001, len(dx, dy));

  const cursorSpeed = len(cursor.vx, cursor.vy);
  // detect if cursor movement is toward the dot (approx)
  let movingToward = false;
  if (cursor.prevX !== null) {
    const cdx = cursor.vx, cdy = cursor.vy;
    const toDotX = dot.x - cursor.prevX, toDotY = dot.y - cursor.prevY;
    const dp = cdx * toDotX + cdy * toDotY;
    movingToward = dp > 0.5;
  }

  const approachFactor = clamp((220 - dist) / 220, 0, 1);
  const velocityFactor = clamp(cursorSpeed / 30, 0, 1);
  dot.scared = clamp(dot.scared * 0.9 + approachFactor * (movingToward ? 1.0 : 0.35) * velocityFactor * 1.6, 0, 1);

  // color states
  const calm = { r: 100, g: 170, b: 255 };
  const scared = { r: 255, g: 40, b: 40 };
  const curious = { r: 255, g: 210, b: 70 };

  let state = 'calm';
  if (movingToward && approachFactor > 0.05 && cursorSpeed > 0.3) state = 'chased';
  const cursorStopped = cursorSpeed < 0.25;
  if (cursorStopped && dist < 200) state = 'curious';

  const targetColor = state === 'chased' ? scared : (state === 'curious' ? curious : calm);
  dot.color.r = lerp(dot.color.r, targetColor.r, 0.12);
  dot.color.g = lerp(dot.color.g, targetColor.g, 0.12);
  dot.color.b = lerp(dot.color.b, targetColor.b, 0.12);

  // movement
  const baseSpeed = 3.2; // tuned for desktop feel
  const desiredSpeed = clamp(baseSpeed * (1 + (1 - clamp(dist/300, 0, 1)) * 2.2), 1.6, 28);

  // direction away from cursor
  let ax = -(dx / dist);
  let ay = -(dy / dist);

  // predictive dodge
  ax += -cursor.vx * 0.02;
  ay += -cursor.vy * 0.02;

  // perpendicular jitter (keeps it uncapturable)
  const perp = Math.atan2(ay, ax) + Math.PI / 2;
  const jitter = Math.sin(now / 120 + dot.x * 0.01) * 0.72;
  ax += Math.cos(perp) * jitter * (0.35 + dot.scared * 0.8);
  ay += Math.sin(perp) * jitter * (0.35 + dot.scared * 0.8);

  // normalize
  const alen = Math.max(0.0001, len(ax, ay));
  ax /= alen; ay /= alen;

  // occasional brave gesture (tiny chance)
  if (Math.random() < 0.0009) {
    dot.vx += -ax * 6;
    dot.vy += -ay * 6;
  }

  // accelerate, friction, integrate
  dot.vx += ax * desiredSpeed * 0.14;
  dot.vy += ay * desiredSpeed * 0.14;
  dot.vx *= 0.86; dot.vy *= 0.86;
  dot.x += dot.vx * (dt / 16);
  dot.y += dot.vy * (dt / 16);

  // bounds & teleporting
  const pad = 12 + dot.r;
  const w = innerWidth, h = innerHeight;
  if (dot.x < pad) { dot.x = pad; dot.vx = Math.abs(dot.vx) * 0.5; }
  if (dot.x > w - pad) { dot.x = w - pad; dot.vx = -Math.abs(dot.vx) * 0.5; }
  if (dot.y < pad) { dot.y = pad; dot.vy = Math.abs(dot.vy) * 0.5; }
  if (dot.y > h - pad) { dot.y = h - pad; dot.vy = -Math.abs(dot.vy) * 0.5; }

  const cornerDist = Math.min(dot.x, w - dot.x, dot.y, h - dot.y);
  if (cornerDist < 30 && len(dot.vx, dot.vy) < 0.8) teleportDot();
  if (dist < Math.max(dot.r + 6, 36)) teleportDot();

  // trail
  trail.push({ x: dot.x + (Math.random() - 0.5) * 4, y: dot.y + (Math.random() - 0.5) * 4, life: 1.0, sz: dot.r * 0.9, alpha: 0.18 + dot.scared * 0.13 });
  if (trail.length > MAX_TRAIL) trail.splice(0, trail.length - MAX_TRAIL);

  // draw trail
  for (let i = trail.length - 1; i >= 0; --i) {
    const p = trail[i];
    p.life -= 0.02;
    if (p.life <= 0) { trail.splice(i, 1); continue; }
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.sz * (0.4 + p.life * 0.6), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(180,180,180,${p.alpha * p.life * 0.28})`;
    ctx.fill();
  }

  // draw dot
  const grad = ctx.createRadialGradient(dot.x - 2, dot.y - 2, dot.r * 0.12, dot.x, dot.y, dot.r * 3.2);
  const cstr = rgb(dot.color.r, dot.color.g, dot.color.b);
  grad.addColorStop(0, cstr);
  grad.addColorStop(0.5, cstr);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.beginPath();
  ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
  ctx.fillStyle = cstr;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(0,0,0,0.06)';
  ctx.stroke();

  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(dot.x, dot.y, dot.r * 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// gentle breathing to show alive (short)
(function breathing() {
  const id = setInterval(() => {
    dot.x += Math.sin(performance.now() / 900) * 0.18;
    dot.y += Math.cos(performance.now() / 1100) * 0.18;
  }, 60);
  setTimeout(() => clearInterval(id), 6000);
})();
