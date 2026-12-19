// The Canopy play-money card: rendering, die-cut stickers, engraved CVV, and the studio.
import { anim, SPR, reduce, sparks } from './fx.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const rnd = (a, b) => a + Math.random() * (b - a);

const starPath = (cx, cy, R, r, n = 5) => {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const a = (-90 + i * 180 / n) * Math.PI / 180, rr = i % 2 ? r : R;
    d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(1) + ' ' + (cy + Math.sin(a) * rr).toFixed(1);
  }
  return d + 'Z';
};
const FONT = 'font-family="Geist,system-ui,sans-serif" font-weight="800"';

export const STICKERS = {
  leaf: `<path d="M16 84C12 46 40 14 86 14c2 42-26 72-70 70Z" fill="#2fcf7f"/><path d="M20 80C38 60 56 42 76 26" stroke="#0f8a4e" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  drop: `<path d="M50 6c18 22 33 39 33 57a33 33 0 0 1-66 0c0-18 15-35 33-57Z" fill="#35aef5"/><path d="M35 62c0-9 5-17 11-24" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" opacity=".85"/>`,
  sun: `<path d="${starPath(50, 50, 47, 31, 12)}" fill="#ffb627"/><circle cx="50" cy="50" r="25" fill="#ffd84d"/><circle cx="41" cy="46" r="3.5" fill="#6b3d00"/><circle cx="59" cy="46" r="3.5" fill="#6b3d00"/><path d="M40 57q10 9 20 0" stroke="#6b3d00" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
  star: `<path d="${starPath(50, 53, 47, 21)}" fill="#ffcf3a" stroke="#f5a700" stroke-width="3" stroke-linejoin="round"/>`,
  heart: `<path d="M50 88C18 66 8 50 8 33a21 21 0 0 1 42-6 21 21 0 0 1 42 6c0 17-10 33-42 55Z" fill="#ff5f8f"/><ellipse cx="30" cy="32" rx="8" ry="5" fill="#fff" opacity=".6" transform="rotate(-30 30 32)"/>`,
  acorn: `<rect x="46" y="4" width="8" height="16" rx="4" fill="#6b4226"/><path d="M22 44h56c0 24-12 42-28 46C34 86 22 68 22 44Z" fill="#e0a05a"/><path d="M14 44c0-17 16-28 36-28s36 11 36 28Z" fill="#8a5a36"/><path d="M32 52c0 13 6 22 13 28" stroke="#fff" stroke-width="5" opacity=".5" fill="none" stroke-linecap="round"/>`,
  shroom: `<path d="M36 52h28l-4 36H40Z" fill="#fff3e0"/><path d="M6 56C6 30 26 12 50 12s44 18 44 44Z" fill="#ff5a4a"/><circle cx="30" cy="36" r="7" fill="#fff"/><circle cx="56" cy="26" r="6" fill="#fff"/><circle cx="72" cy="44" r="5" fill="#fff"/>`,
  rainbow: `<path d="M8 80a42 42 0 0 1 84 0" stroke="#ff5f6d" stroke-width="10" fill="none"/><path d="M18 80a32 32 0 0 1 64 0" stroke="#ffc93d" stroke-width="10" fill="none"/><path d="M28 80a22 22 0 0 1 44 0" stroke="#2fcf86" stroke-width="10" fill="none"/><path d="M38 80a12 12 0 0 1 24 0" stroke="#35aef5" stroke-width="10" fill="none"/>`,
  flame: `<path d="M50 6c4 18 28 28 28 54a28 28 0 0 1-56 0c0-15 8-22 13-33 4 9 8 12 11 12C47 28 44 17 50 6Z" fill="#ff6a3d"/><path d="M50 50c2 8 13 12 13 24a13 13 0 0 1-26 0c0-8 6-12 8-18 2 3 4 4 5 4Z" fill="#ffd84d"/>`,
  sparkle: `<path d="M50 4C54 36 64 46 96 50 64 54 54 64 50 96 46 64 36 54 4 50 36 46 46 36 50 4Z" fill="#a98bff"/><path d="M80 8c1 7 3 9 10 10-7 1-9 3-10 10-1-7-3-9-10-10 7-1 9-3 10-10Z" fill="#ffcf3a"/>`,
  clover: `<path d="M50 50C60 70 64 84 72 94" stroke="#0f8a4e" stroke-width="6" fill="none" stroke-linecap="round"/><g fill="#2fcf7f"><circle cx="36" cy="36" r="17"/><circle cx="64" cy="36" r="17"/><circle cx="36" cy="64" r="17"/><circle cx="64" cy="64" r="17"/></g><circle cx="50" cy="50" r="6" fill="#0f8a4e"/>`,
  smile: `<circle cx="50" cy="50" r="44" fill="#ffd84d"/><ellipse cx="36" cy="40" rx="5" ry="8" fill="#3b2a00"/><ellipse cx="64" cy="40" rx="5" ry="8" fill="#3b2a00"/><path d="M28 58q22 24 44 0" stroke="#3b2a00" stroke-width="6" fill="none" stroke-linecap="round"/>`,
  lucky: `<rect x="4" y="28" width="92" height="44" rx="22" fill="#14b46c"/><text x="50" y="59" text-anchor="middle" ${FONT} font-size="25" fill="#fff">LUCKY</text>`,
  gg: `<path d="M14 18h72a10 10 0 0 1 10 10v36a10 10 0 0 1-10 10H44L26 90V74H14A10 10 0 0 1 4 64V28a10 10 0 0 1 10-10Z" fill="#1f9cf2"/><text x="50" y="58" text-anchor="middle" ${FONT} font-size="32" fill="#fff">GG</text>`,
  moon: `<path d="M66 8a42 42 0 1 0 28 62A34 34 0 0 1 66 8Z" fill="#ffe27a"/><circle cx="40" cy="56" r="5" fill="#f2c94c"/><circle cx="54" cy="74" r="4" fill="#f2c94c"/>`,
  cloud: `<path d="M26 78a18 18 0 0 1-2-36 24 24 0 0 1 46-6 20 20 0 0 1 6 42Z" fill="#eaf6ff" stroke="#9fd4ff" stroke-width="3"/>`,
};
export const stickerSVG = k => {
  const a = STICKERS[k] || STICKERS.leaf;
  return `<svg viewBox="-10 -10 120 120" aria-hidden="true"><g class="cut">${a}</g>${a}</svg>`;
};

export const FINISHES = [
  { id: 'obsidian', name: 'Obsidian' },
  { id: 'glass', name: 'Glass' },
  { id: 'aurora', name: 'Aurora' },
  { id: 'sunset', name: 'Sunset' },
  { id: 'forest', name: 'Forest' },
  { id: 'pearl', name: 'Pearl' },
];

/* single-stroke digits for engraving, drawn in a 60 x 100 box */
const DIGITS = [
  'M30 10C14 10 9 33 9 50s5 40 21 40 21-23 21-40-5-40-21-40Z',
  'M17 27 33 10v80',
  'M11 29C12 16 21 10 31 10c12 0 20 8 20 19 0 15-14 27-40 61h41',
  'M11 21c5-7 12-11 20-11 12 0 19 8 19 18 0 12-10 19-24 19 16 0 27 8 27 21 0 13-11 22-23 22-10 0-18-5-22-13',
  'M40 90V10L8 64h46',
  'M48 10H17l-4 36c6-5 12-7 18-7 13 0 21 11 21 24 0 16-11 27-23 27-10 0-17-5-21-12',
  'M46 16c-5-4-10-6-15-6C16 10 9 30 9 55c0 21 8 35 22 35 13 0 21-10 21-24 0-13-8-22-20-22-12 0-21 8-23 18',
  'M8 10h44L24 90',
  'M30 48c-12 0-19-8-19-19S19 10 30 10s19 8 19 19-7 19-19 19C16 48 8 57 8 69s10 21 22 21 22-9 22-21-8-21-22-21Z',
  'M51 38c-2 10-10 18-21 18C17 56 9 47 9 33S18 10 30 10c14 0 21 11 21 28 0 24-5 52-27 52-6 0-11-2-14-6',
];
function digitGroup(d, i, partial) {
  const x = 4 + i * 62;
  const dd = DIGITS[d];
  return `<g transform="translate(${x} 0)" data-d="${i}">
    <path class="groove" d="${dd}" transform="translate(0 2)"${partial ? ' style="opacity:0"' : ''}/>
    <path class="metal" d="${dd}"${partial ? ' style="opacity:0"' : ''}/>
    <path class="shine" d="${dd}" transform="translate(-.8 -.8)"${partial ? ' style="opacity:0"' : ''}/>
  </g>`;
}
export function cvvSVG(cvv = '', hide = '') {
  const ds = String(cvv || '').split('').filter(c => /\d/.test(c)).slice(0, 3);
  return `<svg class="engr" viewBox="0 0 190 100" aria-label="CVV ${ds.length === 3 ? 'engraved' : 'not set'}">
    <defs><radialGradient id="g-spark-${hide || 'x'}"><stop offset="0" stop-color="#fff"/><stop offset=".25" stop-color="#ffe2a8"/><stop offset=".6" stop-color="rgba(255,150,60,.45)"/><stop offset="1" stop-color="rgba(255,120,40,0)"/></radialGradient></defs>
    ${ds.map((d, i) => digitGroup(+d, i, false)).join('')}
  </svg>`;
}

export function newCard(name) {
  const g = () => String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  const d = new Date();
  return {
    name: (name || 'Guest grower').slice(0, 22),
    number: `0420 ${g()} ${g()} ${g()}`,
    exp: `${String(d.getMonth() + 1).padStart(2, '0')}/${String((d.getFullYear() + 3) % 100).padStart(2, '0')}`,
    cvv: '',
    finish: 'obsidian',
    stickers: [
      { id: uid(), k: 'leaf', x: 80, y: 30, r: 14, s: .9 },
    ],
    issuedAt: Date.now(),
  };
}

export function cardHTML(card, { id = '', flipped = false, balance = null, interactive = false, still = false } = {}) {
  const f = 'finish-' + (card.finish || 'obsidian');
  return `<div class="cardwrap${still ? ' still' : ''}"><div class="tilt"><div class="ccard${flipped ? ' flipped' : ''}"${id ? ` id="${id}"` : ''}>
    <div class="face front ${f}">
      <i class="rim"></i>
      <div class="cface-top">
        <span class="cbrand"><svg viewBox="0 0 24 24"><use href="#dew"/></svg>Canopy</span>
        <span class="cplay">Play money</span>
      </div>
      <div class="row chiprow"><i class="chipgold"></i><svg class="nfc" viewBox="0 0 24 24"><path d="M8 8.5a5 5 0 0 1 0 7M11.5 6a8.5 8.5 0 0 1 0 12M15 3.8a12 12 0 0 1 0 16.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></div>
      <div class="cnum">${esc(card.number)}</div>
      <div class="cbottom">
        <div class="cname"><small>Grower</small>${esc(card.name)}</div>
        <div class="cbal"><small>${balance === null ? 'Valid thru' : 'Dew'}</small>${balance === null ? esc(card.exp) : Math.round(balance).toLocaleString('en-US')}</div>
      </div>
      <div class="stickers${interactive ? '' : ' static'}">${(card.stickers || []).map(stickerEl).join('')}</div>
    </div>
    <div class="face back ${f}">
      <i class="rim"></i>
      <div class="stripe"></div>
      <div class="sigrow">
        <div class="sig">${esc(card.name)}</div>
        <div class="cvvbox"><span>CVV</span>${cvvSVG(card.cvv)}</div>
      </div>
      <div class="backrow"><span class="num">${esc(card.number)}</span><span class="num">${esc(card.exp)}</span></div>
      <p class="backnote">Canopy play-money card. Holds Dew, a pretend currency with no cash value. Not a payment card and can't be used anywhere else.</p>
    </div>
  </div></div></div>`;
}
const stickerEl = s => `<div class="stk" data-id="${esc(s.id)}" style="left:${+s.x}%;top:${+s.y}%;--rot:${+s.r}deg;--sc:${+s.s}" tabindex="-1">${stickerSVG(s.k)}</div>`;

/* pointer tilt + light for any displayed card */
export function bindTilt(wrap) {
  if (!wrap || reduce) return;
  const t = wrap.querySelector('.tilt');
  wrap.addEventListener('pointermove', e => {
    if (wrap.classList.contains('still')) return;
    const r = wrap.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    t.style.transform = `rotateX(${(.5 - y) * 14}deg) rotateY(${(x - .5) * 18}deg)`;
    wrap.style.setProperty('--gx', x * 100 + '%');
    wrap.style.setProperty('--gy', y * 100 + '%');
  });
  wrap.addEventListener('pointerleave', () => { t.style.transform = ''; });
}

/* ---------------- engraving ---------------- */
function engraveDigit(svg, i, d, spark) {
  return new Promise(res => {
    const old = svg.querySelector(`[data-d="${i}"]`);
    if (old) old.remove();
    svg.insertAdjacentHTML('beforeend', digitGroup(d, i, false));
    const g = svg.querySelector(`[data-d="${i}"]`);
    const ps = [...g.querySelectorAll('path')];
    const L = ps[1].getTotalLength();
    ps.forEach(p => { p.style.strokeDasharray = L; p.style.strokeDashoffset = L; });
    if (reduce) { ps.forEach(p => { p.style.strokeDashoffset = 0; }); res(); return; }
    const dur = 520 + L * 2.2, t0 = performance.now();
    spark.style.opacity = 1;
    const step = now => {
      const p = Math.min(1, (now - t0) / dur), e = p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      const off = L * (1 - e);
      ps.forEach(q => { q.style.strokeDashoffset = off; });
      const pt = ps[1].getPointAtLength(L * e);
      const x = 4 + i * 62 + pt.x, y = pt.y;
      spark.setAttribute('transform', `translate(${x} ${y})`);
      const m = svg.getScreenCTM();
      if (m && Math.random() < .7) sparks(m.a * x + m.e, m.d * y + m.f, 2);
      if (p < 1) requestAnimationFrame(step);
      else { spark.style.opacity = 0; res(); }
    };
    requestAnimationFrame(step);
  });
}

/* ---------------- studio ---------------- */
// Renders the customiser into `host`. `draft` is mutated; onDone(draft) is called on save.
export function mountStudio(host, draft, { onDone, doneLabel = 'Save card', title = 'Make it yours' } = {}) {
  let sel = null, engraving = false;
  host.innerHTML = `
    <h2>${esc(title)}</h2>
    <p class="lead">Stick anything anywhere, pick a finish, then engrave a CVV you'll actually remember.</p>
    <div class="studio">
      <div class="canvas">
        <div id="stCard"></div>
        <div class="selbar" id="selbar"></div>
        <p class="hint">Tap a sticker to add it · drag to move · scroll to rotate · <kbd>[</kbd> <kbd>]</kbd> resize · <kbd>⌫</kbd> remove</p>
      </div>
      <div class="tools">
        <label class="f">Name on card<input class="in" id="st-name" maxlength="22" autocomplete="off" value="${esc(draft.name)}"></label>
        <div><div class="mini-h">Finish</div><div class="swatches" id="sw">${FINISHES.map(f => `<button class="sw finish-${f.id}" data-f="${f.id}" aria-pressed="${draft.finish === f.id}" aria-label="${f.name}" title="${f.name}"></button>`).join('')}</div></div>
        <div><div class="mini-h">Stickers</div><div class="stray" id="tray">${Object.keys(STICKERS).map(k => `<button data-k="${k}" aria-label="Add ${k} sticker">${stickerSVG(k)}</button>`).join('')}</div></div>
        <div class="cvvzone" id="cvvzone"></div>
        <button class="btn block" id="stDone">${esc(doneLabel)}</button>
      </div>
    </div>`;
  const $ = s => host.querySelector(s);

  function drawCard(flipped = false) {
    $('#stCard').innerHTML = cardHTML(draft, { id: 'studioCard', flipped, interactive: true, still: true });
    bindStickers();
    markSel();
  }
  function markSel() {
    host.querySelectorAll('.stk').forEach(n => n.classList.toggle('sel', n.dataset.id === sel));
    const bar = $('#selbar');
    bar.innerHTML = sel ? `
      <button class="chip" data-act="rl" aria-label="Rotate left">⟲ Rotate</button>
      <button class="chip" data-act="rr" aria-label="Rotate right">⟳ Rotate</button>
      <button class="chip" data-act="sm">Smaller</button>
      <button class="chip" data-act="bg">Bigger</button>
      <button class="chip" data-act="del">Remove</button>` : `<span class="hint">${draft.stickers.length} of 12 stickers</span>`;
  }
  const cur = () => draft.stickers.find(s => s.id === sel);
  function applyEl(s) {
    const n = host.querySelector(`.stk[data-id="${s.id}"]`);
    if (!n) return;
    n.style.left = s.x + '%'; n.style.top = s.y + '%';
    n.style.setProperty('--rot', s.r + 'deg'); n.style.setProperty('--sc', s.s);
  }
  function act(a) {
    const s = cur(); if (!s) return;
    if (a === 'rl') s.r -= 15;
    if (a === 'rr') s.r += 15;
    if (a === 'sm') s.s = Math.max(.45, +(s.s - .12).toFixed(2));
    if (a === 'bg') s.s = Math.min(2.2, +(s.s + .12).toFixed(2));
    if (a === 'del') {
      const n = host.querySelector(`.stk[data-id="${s.id}"]`);
      draft.stickers = draft.stickers.filter(x => x.id !== s.id); sel = null;
      const p = anim(n, [{ transform: getComputedStyle(n).transform, opacity: 1 }, { transform: 'translate(-50%,-50%) scale(0)', opacity: 0 }], { duration: 220, easing: 'ease-in' });
      if (p) p.onfinish = () => n.remove(); else n?.remove();
      markSel(); return;
    }
    applyEl(s); markSel();
  }
  function bindStickers() {
    const layer = host.querySelector('.stickers');
    if (!layer) return;
    layer.addEventListener('pointerdown', e => {
      const n = e.target.closest('.stk');
      if (!n) { sel = null; markSel(); return; }
      e.preventDefault();
      sel = n.dataset.id; markSel();
      const s = cur(); const r = layer.getBoundingClientRect();
      n.setPointerCapture(e.pointerId); n.classList.add('drag');
      const ox = e.clientX - (r.left + s.x / 100 * r.width), oy = e.clientY - (r.top + s.y / 100 * r.height);
      const mv = ev => {
        s.x = Math.max(0, Math.min(100, (ev.clientX - ox - r.left) / r.width * 100));
        s.y = Math.max(0, Math.min(100, (ev.clientY - oy - r.top) / r.height * 100));
        applyEl(s);
      };
      const up = () => { n.classList.remove('drag'); n.removeEventListener('pointermove', mv); n.removeEventListener('pointerup', up); n.removeEventListener('pointercancel', up); };
      n.addEventListener('pointermove', mv); n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up);
    });
    layer.addEventListener('wheel', e => {
      const s = cur(); if (!s) return;
      e.preventDefault(); s.r += e.deltaY * .15; applyEl(s);
    }, { passive: false });
  }

  function cvvIntro() {
    const z = $('#cvvzone');
    z.innerHTML = draft.cvv && draft.cvv.length === 3
      ? `<div class="mini-h">CVV</div><div class="cvvset"><b>CVV is set</b><span class="hint">It's engraved on the back. Only you know it.</span><div class="row"><button class="chip" id="cvvRe">Engrave a new one</button><button class="chip" id="cvvPeek">Show back</button></div></div>`
      : `<div class="mini-h">Choose your own CVV</div><p class="hint">Pick 3 digits you'll remember. We'll engrave them on your card.</p><div class="row"><button class="btn sm dark" id="cvvSet">Set personal</button><button class="chip" id="cvvRand">Use a random</button></div>`;
    z.querySelector('#cvvSet')?.addEventListener('click', cvvPersonal);
    z.querySelector('#cvvRe')?.addEventListener('click', cvvPersonal);
    z.querySelector('#cvvRand')?.addEventListener('click', async () => {
      const r = String(Math.floor(Math.random() * 1000)).padStart(3, '0');
      await runEngrave(r);
    });
    z.querySelector('#cvvPeek')?.addEventListener('click', () => {
      const c = host.querySelector('#studioCard'); c.classList.toggle('flipped');
    });
  }
  function cvvPersonal() {
    const z = $('#cvvzone');
    z.innerHTML = `<div class="mini-h">Choose your CVV</div><p class="hint">Engraved as you type. Only you will know it.</p>
      <div class="cvvin" role="group" aria-label="CVV digits">${[0, 1, 2].map(i => `<input class="in" id="cvv${i}" inputmode="numeric" maxlength="1" autocomplete="off" aria-label="Digit ${i + 1}">`).join('')}</div>`;
    zoomBack(true);
    draft.cvv = '';
    const svg = host.querySelector('#studioCard .engr');
    svg.querySelectorAll('[data-d]').forEach(n => n.remove());
    const spark = addSpark(svg);
    const ins = [0, 1, 2].map(i => z.querySelector('#cvv' + i));
    setTimeout(() => ins[0].focus(), 350);
    ins.forEach((inp, i) => {
      inp.addEventListener('keydown', e => { if (e.key === 'Backspace' && !inp.value && i > 0) ins[i - 1].focus(); });
      inp.addEventListener('input', async () => {
        inp.value = inp.value.replace(/\D/g, '').slice(-1);
        if (!inp.value) return;
        const digits = ins.map(n => n.value).join('');
        if (i < 2) ins[i + 1].focus();
        engraving = true;
        await engraveDigit(svg, i, +inp.value, spark);
        engraving = false;
        if (digits.length === 3 && ins.every(n => n.value)) finishCvv(digits);
      });
    });
  }
  async function runEngrave(code) {
    zoomBack(true);
    const svg = host.querySelector('#studioCard .engr');
    svg.querySelectorAll('[data-d]').forEach(n => n.remove());
    const spark = addSpark(svg);
    $('#cvvzone').innerHTML = `<div class="mini-h">Engraving…</div><div class="cvvin">${code.split('').map(d => `<input class="in" value="${d}" disabled aria-label="Digit">`).join('')}</div>`;
    await new Promise(r => setTimeout(r, 380));
    for (let i = 0; i < 3; i++) await engraveDigit(svg, i, +code[i], spark);
    finishCvv(code);
  }
  function addSpark(svg) {
    svg.querySelector('.spark')?.remove();
    const id = svg.querySelector('radialGradient').id;
    svg.insertAdjacentHTML('beforeend', `<g class="spark" style="opacity:0"><circle r="16" fill="url(#${id})"/><circle r="2.6" fill="#fff"/></g>`);
    return svg.querySelector('.spark');
  }
  function finishCvv(code) {
    draft.cvv = code;
    setTimeout(() => {
      zoomBack(false);
      const c = host.querySelector('#studioCard');
      c.classList.add('flipped', 'glow');
      setTimeout(() => c.classList.remove('glow'), 1600);
      cvvIntro();
    }, 450);
  }
  function zoomBack(on) {
    const c = host.querySelector('#studioCard');
    if (!c) return;
    if (on) { c.classList.add('flipped'); host.querySelector('#stCard').classList.add('zoom'); }
    else host.querySelector('#stCard').classList.remove('zoom');
  }

  host.querySelector('#tray').addEventListener('click', e => {
    const b = e.target.closest('button[data-k]'); if (!b) return;
    if (draft.stickers.length >= 12) { markSel(); return; }
    const c = host.querySelector('#studioCard');
    if (c.classList.contains('flipped')) { c.classList.remove('flipped'); host.querySelector('#stCard').classList.remove('zoom'); }
    const s = { id: uid(), k: b.dataset.k, x: rnd(20, 80), y: rnd(25, 75), r: rnd(-25, 25), s: rnd(.8, 1.1) };
    draft.stickers.push(s); sel = s.id;
    host.querySelector('.stickers').insertAdjacentHTML('beforeend', stickerEl(s));
    const n = host.querySelector(`.stk[data-id="${s.id}"]`);
    anim(n, [{ transform: `translate(-50%,-50%) rotate(${s.r - 40}deg) scale(1.9)`, opacity: 0 }, { transform: `translate(-50%,-50%) rotate(${s.r}deg) scale(${s.s})`, opacity: 1 }], SPR.bouncy)?.finished.then(a => a.cancel()).catch(() => {});
    markSel();
  });
  host.querySelector('#selbar').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act); });
  host.querySelector('#sw').addEventListener('click', e => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    draft.finish = b.dataset.f;
    host.querySelectorAll('#sw .sw').forEach(n => n.setAttribute('aria-pressed', n === b));
    host.querySelectorAll('#studioCard .face').forEach(f => { f.className = f.className.replace(/finish-\w+/, 'finish-' + draft.finish); });
  });
  host.querySelector('#st-name').addEventListener('input', e => {
    draft.name = e.target.value.slice(0, 22) || 'Guest grower';
    host.querySelectorAll('#studioCard .cname').forEach(n => { n.innerHTML = `<small>Grower</small>${esc(draft.name)}`; });
    host.querySelectorAll('#studioCard .sig').forEach(n => { n.textContent = draft.name; });
  });
  const onKey = e => {
    if (!host.isConnected) { removeEventListener('keydown', onKey); return; }
    if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName) || !sel) return;
    if (e.key === '[') act('sm');
    else if (e.key === ']') act('bg');
    else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); act('del'); }
    else if (e.key === 'Escape') { sel = null; markSel(); e.stopPropagation(); }
  };
  addEventListener('keydown', onKey);
  host.querySelector('#stDone').addEventListener('click', () => {
    if (engraving) return;
    removeEventListener('keydown', onKey);
    if (!draft.cvv) draft.cvv = String(Math.floor(Math.random() * 1000)).padStart(3, '0');
    onDone?.(draft);
  });

  drawCard(false);
  cvvIntro();
}
