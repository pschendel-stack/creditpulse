// Illustrated trees. One tree per question; each branch grows a limb and a crown of foliage
// whose size follows its share of the pool. Shapes are seeded from ids, so live updates only
// resize the crowns instead of reshuffling them.

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const f = n => n.toFixed(1);

function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let a = hash(seed);
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
function mix(a, b, p) {
  const x = rgb(a), y = rgb(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * p)).join(',')})`;
}

const W = 520, H = 380, CX = 260, GROUND = 344;

function crown(ex, ey, R, color, r, { lose, win, label, big }) {
  const base = lose ? '#b9c3bd' : color;
  const dark = mix(base, '#0c1a13', .34), mid = mix(base, '#ffffff', .2), light = mix(base, '#ffffff', .48);
  const puffs = [{ x: ex, y: ey, r: R * .62 }];
  const m = 9;
  for (let j = 0; j < m; j++) {
    const th = j / m * Math.PI * 2 + r() * .5;
    const d = R * (.36 + .3 * r());
    puffs.push({ x: ex + Math.cos(th) * d * 1.08, y: ey + Math.sin(th) * d * .74, r: R * (.4 + .2 * r()) });
  }
  const circ = (p, dx, dy, k, fill, extra = '') => `<circle cx="${f(p.x + dx)}" cy="${f(p.y + dy)}" r="${f(p.r * k)}" fill="${fill}"${extra}/>`;
  let s = '';
  s += puffs.map(p => circ(p, R * .07, R * .11, 1, dark)).join('');
  s += puffs.map(p => circ(p, 0, 0, 1, base)).join('');
  s += puffs.filter(p => p.y < ey + R * .05).map(p => circ(p, -R * .07, -R * .09, .74, mid)).join('');
  s += puffs.filter(p => p.y < ey - R * .1 && p.x < ex + R * .2).map(p => circ(p, -R * .1, -R * .12, .4, light)).join('');
  // dew sheen and a few dark leaf flecks for texture
  s += `<ellipse cx="${f(ex - R * .38)}" cy="${f(ey - R * .42)}" rx="${f(R * .16)}" ry="${f(R * .09)}" fill="#fff" opacity=".55" transform="rotate(-28 ${f(ex - R * .38)} ${f(ey - R * .42)})"/>`;
  for (let j = 0; j < 5; j++) {
    const a = r() * Math.PI * 2, d = R * (.2 + .5 * r());
    s += `<ellipse cx="${f(ex + Math.cos(a) * d)}" cy="${f(ey + Math.sin(a) * d * .7 + R * .15)}" rx="${f(R * .07)}" ry="${f(R * .035)}" fill="${dark}" opacity=".35" transform="rotate(${(r() * 180) | 0} ${f(ex + Math.cos(a) * d)} ${f(ey + Math.sin(a) * d * .7 + R * .15)})"/>`;
  }
  if (win) {
    for (let j = 0; j < 4; j++) {
      const a = r() * Math.PI * 2, d = R * (.3 + .35 * r()), x = ex + Math.cos(a) * d, y = ey + Math.sin(a) * d * .7;
      s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(R * .1)}" fill="#ffd35a" stroke="#c08a12" stroke-width="1.5"/><circle cx="${f(x - R * .03)}" cy="${f(y - R * .03)}" r="${f(R * .035)}" fill="#fff" opacity=".8"/>`;
    }
  }
  if (big && label && R > 34) {
    s += `<text x="${f(ex)}" y="${f(ey + R * .14)}" text-anchor="middle" font-size="${Math.min(30, R * .42) | 0}" fill="#fff" stroke="${dark}" stroke-width="3" paint-order="stroke" font-weight="750">${label}</text>`;
  }
  return s;
}

export function treeSVG(t, { big = false, grow = false } = {}) {
  const n = t.branches.length;
  const T = t.branches.reduce((a, b) => a + b.pool, 0);
  const sh = t.branches.map(b => T ? b.pool / T : 1 / n);
  const r = rng(t.id);
  const lg = Math.log10(T + 10);
  const forkY = 222 - Math.min(26, lg * 5.5);
  const tw = 13 + Math.min(9, lg * 2.2);
  const lean = (r() - .5) * 16;
  const tx = CX + lean;
  const phase = Date.now() / 1000;

  // ground
  let s = `<ellipse cx="${CX}" cy="${GROUND + 6}" rx="200" ry="16" fill="rgba(12,40,28,.07)"/>`;
  s += `<path d="M${CX - 170} ${GROUND + 8}Q${CX} ${GROUND - 26} ${CX + 170} ${GROUND + 8}Z" fill="url(#g-mound)"/>`;
  for (let j = 0; j < 14; j++) {
    const x = CX - 150 + j * 300 / 13 + (r() - .5) * 10;
    const y = GROUND + 8 - Math.max(0, 26 * (1 - ((x - CX) / 170) ** 2)) * .82;
    const hgt = 7 + r() * 9, bend = (r() - .5) * 8;
    s += `<path d="M${f(x)} ${f(y + 2)}q${f(bend * .4)} ${f(-hgt * .6)} ${f(bend)} ${f(-hgt)}" stroke="${j % 3 ? '#6cc483' : '#4fae6b'}" stroke-width="3" stroke-linecap="round" fill="none"/>`;
  }

  // trunk
  const trunk = `M${f(CX - tw * 1.9)} ${GROUND}C${f(CX - tw * .9)} ${GROUND - 3} ${f(CX - tw)} ${GROUND - 14} ${f(CX - tw * .95)} ${GROUND - 30}C${f(CX - tw * .8)} ${GROUND - 90} ${f(tx - tw * .78)} ${f(forkY + 40)} ${f(tx - tw * .62)} ${f(forkY)}L${f(tx + tw * .62)} ${f(forkY)}C${f(tx + tw * .78)} ${f(forkY + 40)} ${f(CX + tw * .8)} ${GROUND - 90} ${f(CX + tw * .95)} ${GROUND - 30}C${f(CX + tw)} ${GROUND - 14} ${f(CX + tw * .9)} ${GROUND - 3} ${f(CX + tw * 1.9)} ${GROUND}Z`;
  let tr = `<path d="${trunk}" fill="url(#g-trunk)"/>`;
  tr += `<path d="M${f(CX - tw * .55)} ${GROUND - 24}C${f(CX - tw * .5)} ${GROUND - 90} ${f(tx - tw * .45)} ${f(forkY + 50)} ${f(tx - tw * .35)} ${f(forkY + 6)}" stroke="rgba(255,255,255,.28)" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  for (let j = 0; j < 4; j++) {
    const y = GROUND - 40 - j * (GROUND - forkY - 60) / 3.5, x = CX + lean * (1 - (y - forkY) / (GROUND - forkY)) + (r() - .3) * tw * .8;
    tr += `<path d="M${f(x - 4)} ${f(y)}q4 -6 8 -12" stroke="rgba(55,32,18,.4)" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
  }
  s += `<g class="trunk-g" style="transform-origin:${CX}px ${GROUND}px">${tr}</g>`;

  // limbs + crowns, big crowns first so small ones stay visible
  const order = t.branches.map((b, i) => ({ b, i, p: sh[i] })).sort((a, c) => c.p - a.p);
  let limbs = '', crowns = '';
  for (const { b, i, p } of order) {
    const br = rng(t.id + b.id);
    const a = ((n === 1 ? 0 : -64 + 128 * i / (n - 1)) + (br() - .5) * 8) * Math.PI / 180;
    const len = 64 + 96 * Math.sqrt(p);
    const R = 30 + 64 * Math.sqrt(p);
    const bx = tx + (i - (n - 1) / 2) * tw * .32, by = forkY + 10;
    let ex = bx + Math.sin(a) * len * 1.3, ey = by - Math.cos(a) * len * .9 - 18;
    ey = Math.max(ey, R * .85 + 6);
    ex = Math.min(W - R * 1.05, Math.max(R * 1.05, ex));
    const cx = bx + Math.sin(a) * len * .35, cy = by - len * .55;
    const bw = Math.min(tw * 1.15, tw * (.42 + .75 * p));
    const nrm = (x, y) => { const l = Math.hypot(x, y) || 1; return [-y / l, x / l]; };
    const [nbx, nby] = nrm(cx - bx, cy - by), [ntx, nty] = nrm(ex - cx, ey - cy);
    const nmx = (nbx + ntx) / 2, nmy = (nby + nty) / 2;
    const limb = `M${f(bx - nbx * bw / 2)} ${f(by - nby * bw / 2)}Q${f(cx - nmx * bw * .3)} ${f(cy - nmy * bw * .3)} ${f(ex - ntx * 2)} ${f(ey - nty * 2)}L${f(ex + ntx * 2)} ${f(ey + nty * 2)}Q${f(cx + nmx * bw * .3)} ${f(cy + nmy * bw * .3)} ${f(bx + nbx * bw / 2)} ${f(by + nby * bw / 2)}Z`;
    // a twig off the limb with its own small crown
    const u = .55, mx = (1 - u) ** 2 * bx + 2 * (1 - u) * u * cx + u * u * ex, my = (1 - u) ** 2 * by + 2 * (1 - u) * u * cy + u * u * ey;
    const side = br() < .5 ? -1 : 1, ta = a + side * .75, tl = len * .32;
    const twx = mx + Math.sin(ta) * tl, twy = my - Math.cos(ta) * tl;
    const lose = t.status === 'resolved' && t.winner !== b.id, win = t.status === 'resolved' && t.winner === b.id;
    const delay = -((phase + i * 1.7) % 12);
    limbs += `<g class="limb" style="--i:${i};transform-origin:${f(bx)}px ${f(by)}px"><g class="sway" style="transform-origin:${f(bx)}px ${f(by)}px;animation-delay:${f(delay)}s">
      <path d="${limb}" fill="url(#g-trunk)"/>
      <path d="M${f(mx)} ${f(my)}L${f(twx)} ${f(twy)}" stroke="#7a573f" stroke-width="${f(Math.max(2, bw * .28))}" stroke-linecap="round"/>
    </g></g>`;
    crowns += `<g class="limb" style="--i:${i};transform-origin:${f(bx)}px ${f(by)}px"><g class="sway" style="transform-origin:${f(bx)}px ${f(by)}px;animation-delay:${f(delay)}s"><g class="crown${lose ? ' lose' : ''}" style="--i:${i};transform-origin:${f(ex)}px ${f(ey)}px">
      ${crown(twx, twy, R * .42, b.color, br, { lose })}
      ${crown(ex, ey, R, b.color, br, { lose, win, big, label: `${Math.round(p * 100)}%` })}
    </g></g></g>`;
  }
  s += limbs + crowns;

  const label = `${esc(t.title)}: ${t.branches.map((b, i) => `${esc(b.label)} ${Math.round(sh[i] * 100)}%`).join(', ')}`;
  return `<svg class="tree${grow && !reduce ? ' grow' : ''}${big ? ' big' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${s}</svg>`;
}
