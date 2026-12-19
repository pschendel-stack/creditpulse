// Canopy effects: one full-screen canvas for bills, coins, confetti and sparks,
// plus dither-wave transitions. No libraries: springs are generated as CSS linear().

export const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LIN = CSS.supports('transition-timing-function', 'linear(0, 1)');

export function spring({ stiffness = 180, damping = 20, mass = 1 } = {}) {
  const dt = 1 / 120;
  let x = 0, v = 0, t = 0;
  const pts = [0];
  while (t < 3) {
    const a = (-stiffness * (x - 1) - damping * v) / mass;
    v += a * dt; x += v * dt; t += dt; pts.push(x);
    if (t > .25 && Math.abs(x - 1) < .001 && Math.abs(v) < .01) break;
  }
  const n = Math.min(pts.length, 48), step = (pts.length - 1) / (n - 1), s = [];
  for (let i = 0; i < n; i++) s.push(+pts[Math.round(i * step)].toFixed(4));
  s[n - 1] = 1;
  return { duration: Math.round(t * 1000), easing: LIN ? `linear(${s.join(',')})` : 'cubic-bezier(.2,.9,.25,1.15)' };
}
export const SPR = {
  snappy: spring({ stiffness: 320, damping: 26 }),
  bouncy: spring({ stiffness: 210, damping: 13 }),
  soft: spring({ stiffness: 120, damping: 19 }),
};
document.documentElement.style.setProperty('--spring', SPR.bouncy.easing);

export function anim(el, frames, opts = SPR.snappy) {
  if (!el || reduce || !el.animate) return null;
  return el.animate(frames, { fill: 'both', ...opts });
}

/* ---------------- canvas engine ---------------- */
const cv = document.getElementById('fx');
const ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1;
function size() {
  DPR = Math.min(2, devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  cv.width = W * DPR; cv.height = H * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
size();
addEventListener('resize', size);

const parts = [];
const emitters = new Set();
let running = false, last = 0;

function frame(now) {
  const dt = Math.min(.033, (now - last) / 1000 || .016);
  last = now;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  for (const e of emitters) e(dt, now);
  // far things first so near bills cover them
  parts.sort((a, b) => (a.z || 0) - (b.z || 0));
  for (let i = parts.length - 1; i >= 0; i--) if (!parts[i].step(dt, now)) parts.splice(i, 1);
  for (const p of parts) p.draw();
  if (parts.length || emitters.size) requestAnimationFrame(frame);
  else { running = false; ctx.clearRect(0, 0, W, H); }
}
function kick() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
export function addEmitter(fn) { emitters.add(fn); kick(); return () => emitters.delete(fn); }

const rnd = (a, b) => a + Math.random() * (b - a);
const DROP = new Path2D('M12 2.2c3.7 4.7 7.2 8.8 7.2 12.6a7.2 7.2 0 0 1-14.4 0c0-3.8 3.5-7.9 7.2-12.6Z');

/* ---------------- bills (landing blaster) ---------------- */
export const INKS = {
  leaf: ['#2fcf86', '#0e8a52', '#d9ffe9'],
  dew: ['#55c3ff', '#0f6fc7', '#e3f5ff'],
  gold: ['#ffd35a', '#c08a12', '#fff5d1'],
  rose: ['#ff8fb4', '#c43f6d', '#ffe6ef'],
};
const billCache = {};
function billSprite(ink, back) {
  const key = ink + back;
  if (billCache[key]) return billCache[key];
  const [a, b, light] = INKS[ink] || INKS.leaf;
  const c = document.createElement('canvas');
  const w = 132, h = 60;
  c.width = w * 2; c.height = h * 2;
  const g = c.getContext('2d');
  g.scale(2, 2);
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, back ? b : a); grad.addColorStop(1, back ? a : b);
  g.fillStyle = grad;
  g.beginPath(); g.roundRect(1, 1, w - 2, h - 2, 6); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.4;
  g.beginPath(); g.roundRect(5, 5, w - 10, h - 10, 4); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.14)';
  for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(w / 2, h / 2, 10 + i * 6, 0, Math.PI * 2); g.strokeStyle = 'rgba(255,255,255,.08)'; g.stroke(); }
  g.fillStyle = light;
  g.beginPath(); g.ellipse(w / 2, h / 2, 17, 17, 0, 0, Math.PI * 2); g.fill();
  g.save(); g.translate(w / 2 - 12 * .95, h / 2 - 12 * 1.05); g.scale(.95, .95);
  g.fillStyle = back ? a : b; g.fill(DROP); g.restore();
  g.fillStyle = light; g.font = '700 11px Geist, system-ui, sans-serif';
  g.textBaseline = 'middle';
  g.fillText(back ? 'CANOPY' : 'ONE DEW', 12, h / 2);
  g.textAlign = 'right'; g.fillText('1', w - 12, 16); g.fillText('1', w - 12, h - 15);
  billCache[key] = c;
  return c;
}

export function fireBill(x, y, angle, ink = 'leaf') {
  if (reduce) return;
  const sp = rnd(650, 1150), a = angle + rnd(-.28, .28);
  const z = rnd(.55, 1.35);
  const p = {
    x, y, z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rnd(80, 220),
    rot: a + rnd(-.6, .6), vr: rnd(-7, 7), phi: rnd(0, 6), vphi: rnd(5, 13) * (Math.random() < .5 ? -1 : 1),
    ph: rnd(0, 6), t: 0, gold: Math.random() < .06,
    step(dt) {
      this.t += dt;
      this.vy += 900 * dt * (.6 + this.z * .4);
      this.vx *= 1 - 1.5 * dt; this.vy *= 1 - .9 * dt;
      this.vx += Math.sin(this.t * 6 + this.ph) * 260 * dt;
      this.x += this.vx * dt; this.y += this.vy * dt;
      this.rot += this.vr * dt; this.phi += this.vphi * dt;
      return this.y < H + 120 && this.t < 9;
    },
    draw() {
      const f = Math.cos(this.phi), s = .42 * this.z;
      const img = billSprite(this.gold ? 'gold' : ink, f < 0);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.translate(this.x, this.y); ctx.rotate(this.rot);
      ctx.transform(1, 0, Math.sin(this.phi) * .35, Math.max(.06, Math.abs(f)), 0, 0);
      ctx.scale(s, s);
      ctx.drawImage(img, -66, -30, 132, 60);
      ctx.fillStyle = `rgba(0,30,15,${(1 - Math.abs(f)) * .35})`;
      ctx.fillRect(-66, -30, 132, 60);
    },
  };
  parts.push(p); kick();
}

/* ---------------- coins (place bet) ---------------- */
const piles = new Map();
function coinDraw(c) {
  const r = c.r * c.s;
  const ry = Math.max(.12, Math.abs(Math.cos(c.tilt))) * r;
  const th = r * .3 * Math.abs(Math.sin(c.tilt)) + 1;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalAlpha = c.a;
  if (c.floor && c.phase !== 'scatter') {
    const hgt = Math.max(0, c.floor - c.y);
    ctx.fillStyle = `rgba(10,40,25,${Math.max(0, .18 - hgt / 900)})`;
    ctx.beginPath(); ctx.ellipse(c.x, c.floor + th + 2, r * (1 + hgt / 400), r * .28, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.translate(c.x, c.y); ctx.rotate(c.rot);
  ctx.fillStyle = '#0b7a47';
  ctx.beginPath(); ctx.ellipse(0, th, r, ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-r, 0, r * 2, th);
  const g = ctx.createLinearGradient(-r, -ry, r, ry);
  g.addColorStop(0, '#6ff0b0'); g.addColorStop(.5, '#1fc47b'); g.addColorStop(1, '#0d9a5b');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(0, 0, r, ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.ellipse(0, 0, r * .78, ry * .78, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.save(); ctx.scale(r / 15, (ry / r) * (r / 15)); ctx.translate(-12 * .8, -13 * .8); ctx.scale(.8, .8);
  ctx.fillStyle = '#fff'; ctx.fill(DROP); ctx.restore();
  ctx.globalAlpha = 1;
}
export function coinBurst(el, count = 12) {
  if (reduce || !el) return;
  const rc = el.getBoundingClientRect();
  const cx = rc.left + rc.width / 2, base = rc.bottom + 46;
  let pile = piles.get(el);
  if (!pile) { pile = { bins: {}, last: 0, cx }; piles.set(el, pile); }
  pile.last = performance.now(); pile.cx = cx;
  for (let i = 0; i < count; i++) {
    const c = {
      x: cx + rnd(-18, 18), y: rc.top + rc.height / 2, vx: rnd(-260, 260), vy: rnd(-620, -260),
      r: rnd(11, 16), s: 1, a: 1, tilt: rnd(0, 3), vt: rnd(-10, 10), rot: rnd(-.4, .4), vrot: rnd(-2, 2),
      phase: 'air', floor: 0, z: 2, t: 0, pile,
      step(dt, now) {
        this.t += dt;
        if (this.phase === 'air') {
          this.vy += 1500 * dt; this.x += this.vx * dt; this.y += this.vy * dt;
          this.tilt += this.vt * dt; this.rot += this.vrot * dt;
          const bin = Math.round(this.x / 9);
          this.floor = base + ((bin * 7919) % 9) - (this.pile.bins[bin] || 0) * 2.6;
          if (this.y >= this.floor && this.vy > 0) {
            this.y = this.floor; this.vy *= -.32; this.vx *= .55; this.vt *= .4;
            if (Math.abs(this.vy) < 90) {
              this.phase = 'rest'; this.pile.bins[bin] = (this.pile.bins[bin] || 0) + 1; this.bin = bin;
              this.tilt = 1.22 + rnd(-.12, .12);
            }
          }
        } else if (this.phase === 'rest') {
          this.tilt += (1.22 - this.tilt) * .2;
          if (now - this.pile.last > 1500) {
            this.phase = 'scatter'; this.t = 0;
            this.vx = (this.x - this.pile.cx) * rnd(4, 9) + rnd(-120, 120); this.vy = rnd(-700, -300);
            this.vt = rnd(-12, 12);
            if (this.pile.bins[this.bin]) this.pile.bins[this.bin]--;
          }
        } else {
          this.vy += 1300 * dt; this.x += this.vx * dt; this.y += this.vy * dt;
          this.tilt += this.vt * dt; this.s += dt * 1.8; this.a = Math.max(0, 1 - this.t / .8);
          if (this.a <= 0) return false;
        }
        return this.t < 12;
      },
      draw() { coinDraw(this); },
    };
    parts.push(c);
  }
  kick();
}

/* ---------------- confetti & sparks ---------------- */
const CONF = ['#16b46c', '#1f9cf2', '#ffc93d', '#ff7a3d', '#a98bff', '#7be3b8'];
export function confetti(x, y, n = 70) {
  if (reduce) return;
  for (let i = 0; i < n; i++) {
    const a = rnd(0, Math.PI * 2), sp = rnd(200, 760), drop = Math.random() < .4;
    parts.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 300, r: rnd(4, 8), rot: rnd(0, 6), vr: rnd(-9, 9),
      c: CONF[i % CONF.length], t: 0, life: rnd(1.4, 2.4), drop, z: 3,
      step(dt) {
        this.t += dt; this.vy += 1100 * dt; this.vx *= 1 - 1.4 * dt; this.vy *= 1 - .6 * dt;
        this.x += this.vx * dt; this.y += this.vy * dt; this.rot += this.vr * dt;
        return this.t < this.life;
      },
      draw() {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.globalAlpha = Math.min(1, (this.life - this.t) * 2);
        ctx.translate(this.x, this.y); ctx.rotate(this.rot);
        if (this.drop) { ctx.scale(this.r / 10, this.r / 10); ctx.translate(-12, -13); ctx.fillStyle = '#35aef5'; ctx.fill(DROP); }
        else { ctx.fillStyle = this.c; ctx.fillRect(-this.r / 2, -this.r, this.r, this.r * 2 * Math.abs(Math.cos(this.rot * 1.3)) + 1); }
        ctx.globalAlpha = 1;
      },
    });
  }
  kick();
}
export function sparks(x, y, n = 4) {
  if (reduce) return;
  for (let i = 0; i < n; i++) {
    const a = rnd(0, Math.PI * 2), sp = rnd(40, 220);
    parts.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, t: 0, life: rnd(.25, .6), r: rnd(.8, 2), z: 5,
      step(dt) { this.t += dt; this.vy += 500 * dt; this.x += this.vx * dt; this.y += this.vy * dt; return this.t < this.life; },
      draw() {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.globalCompositeOperation = 'lighter';
        const k = 1 - this.t / this.life;
        ctx.fillStyle = `rgba(255,${180 + 60 * k | 0},${90 + 120 * k | 0},${k})`;
        ctx.beginPath(); ctx.arc(this.x, this.y, this.r * (1 + k), 0, Math.PI * 2); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      },
    });
  }
  kick();
}

/* ---------------- dither waves ---------------- */
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21].map(v => (v + .5) / 64);
const bayer = (x, y) => BAYER[(y & 7) * 8 + (x & 7)];
const hsl = (h, s, l) => `hsl(${h % 360} ${s}% ${l}%)`;

// Dissolve an element into a sweeping wave of coloured dither dots, swap its content at full cover, then reveal.
export function ditherSwap(el, swap, { dur = 1150, cell = 5 } = {}) {
  if (!el) { swap(); return; }
  if (reduce) { swap(); return; }
  const rc = el.getBoundingClientRect();
  const c = document.createElement('canvas');
  const style = getComputedStyle(el);
  c.style.cssText = `position:absolute;inset:0;width:100%;height:100%;z-index:20;pointer-events:none;border-radius:${style.borderRadius}`;
  if (style.position === 'static') el.style.position = 'relative';
  const w = Math.ceil(rc.width), h = Math.ceil(rc.height);
  const dpr = Math.min(2, devicePixelRatio || 1);
  c.width = w * dpr; c.height = h * dpr;
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  el.appendChild(c);
  const cols = Math.ceil(w / cell), rows = Math.ceil(h / cell);
  const t0 = performance.now();
  let swapped = false;
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function draw(now) {
    const p = Math.min(1, (now - t0) / dur), time = (now - t0) / 1000;
    if (p >= .5 && !swapped) { swapped = true; swap(); if (!c.isConnected) el.appendChild(c); }
    g.clearRect(0, 0, w, h);
    const f1 = ss(0, .5, p) * 1.5 - .2;   // covering front, rising
    const f2 = ss(.5, 1, p) * 1.5 - .2;   // uncovering front, rising behind it
    for (let j = 0; j < rows; j++) {
      const v = 1 - j / rows;
      for (let i = 0; i < cols; i++) {
        const u = i / cols;
        const wob = Math.sin(u * 7 + time * 5) * .05 + Math.sin(u * 13 - time * 3) * .025;
        const e1 = f1 + wob, e2 = f2 + wob * .7;
        if (v > e1 || v < e2) continue;
        const near1 = 1 - Math.min(1, (e1 - v) / .22), near2 = 1 - Math.min(1, (v - e2) / .22);
        const inten = Math.max(near1, near2 * .9);
        const x = i * cell, y = j * cell;
        g.fillStyle = 'rgba(255,255,255,.94)';
        g.fillRect(x, y, cell, cell);
        if (inten > bayer(i, j) * .95) {
          g.fillStyle = hsl(150 + u * 150 + v * 90 + time * 120, 92, 58 - inten * 8);
          const s = cell * (.45 + inten * .45);
          g.fillRect(x + (cell - s) / 2, y + (cell - s) / 2, s, s);
        }
      }
    }
    if (p < 1) requestAnimationFrame(draw); else c.remove();
  }
  requestAnimationFrame(draw);
}

// Ambient wave field of dither dots, used as a light-mode background band.
export function ditherBand(canvas, { cell = 7 } = {}) {
  const g = canvas.getContext('2d');
  let raf = 0, w = 0, h = 0, visible = true;
  const dpr = Math.min(2, devicePixelRatio || 1);
  function fit() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const ro = new ResizeObserver(fit); ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) raf = requestAnimationFrame(draw); });
  io.observe(canvas);
  function draw(now) {
    raf = 0;
    if (!canvas.isConnected) { ro.disconnect(); io.disconnect(); return; }
    const t = reduce ? 0 : now / 1000;
    g.clearRect(0, 0, w, h);
    const cols = Math.ceil(w / cell), rows = Math.ceil(h / cell);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const u = i / cols, v = j / rows;
      const wave = Math.sin(u * 5 + t * .9 + Math.sin(v * 3 + t * .6) * 1.6) * .5 + .5;
      const crest = Math.max(0, 1 - Math.abs(v - (.35 + wave * .4)) / .32);
      const inten = crest * (.55 + .45 * Math.sin(u * 11 - t * 1.4 + v * 4) ** 2);
      if (inten > bayer(i, j)) {
        g.fillStyle = hsl(140 + u * 160 + wave * 60 + t * 12, 88, 64);
        const s = cell * (.32 + inten * .42);
        g.beginPath(); g.arc(i * cell + cell / 2, j * cell + cell / 2, s / 2, 0, Math.PI * 2); g.fill();
      }
    }
    if (visible && !reduce) raf = requestAnimationFrame(draw);
  }
  raf = requestAnimationFrame(draw);
}

/* ---------------- small helpers ---------------- */
export function countUp(el, from, to, ms = 700) {
  if (!el) return;
  if (reduce || from === to) { el.textContent = Math.round(to).toLocaleString('en-US'); return; }
  const t0 = performance.now();
  const go = now => {
    const p = Math.min(1, (now - t0) / ms), e = 1 - (1 - p) ** 3;
    el.textContent = Math.round(from + (to - from) * e).toLocaleString('en-US');
    if (p < 1) requestAnimationFrame(go);
  };
  requestAnimationFrame(go);
}
