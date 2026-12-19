import { anim, SPR, reduce, countUp, coinBurst, confetti, fireBill, addEmitter, ditherSwap, ditherBand, INKS } from './fx.js';
import { cardHTML, newCard, mountStudio, bindTilt, stickerSVG, STICKERS } from './card.js';

{
/* ================= utilities ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n).toLocaleString('en-US');
const uid = () => Math.random().toString(36).slice(2, 9);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const now = () => Date.now();
const DEW = (c = '') => `<svg class="dewi ${c}" viewBox="0 0 24 24" aria-hidden="true"><use href="#dew"/></svg>`;
const todayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

const COLORS = ['#14b46c', '#2a8cff', '#ff7a3d', '#a259ff', '#f5b400'];
const CROWD = ['Maple', 'Juniper', 'Rowan', 'Hazel', 'Aspen', 'Willow', 'Cedar', 'Linden', 'Birch', 'Sequoia', 'Alder', 'Poppy', 'Fern', 'Laurel'];
const AVC = ['#14b46c', '#2a8cff', '#ff7a3d', '#a259ff', '#f5b400', '#ff5f8f', '#0fb5ae'];
const avColor = n => AVC[[...String(n)].reduce((a, c) => a + c.charCodeAt(0), 0) % AVC.length];
const CATS = ['Office', 'Games', 'Kitchen', 'Work', 'Culture', 'Weather', 'Friends'];
const M = 60e3, HR = 60 * M, DAY = 24 * HR;
const GROWER_CUT = .03;

const TEMPLATES = [
  ['Will the next pizza order include pineapple?', 'Kitchen', ['Yes', 'No']],
  ['Which mug runs out of the dishwasher first?', 'Kitchen', ['Blue mug', 'Cat mug', 'Plain white']],
  ['Does the 3pm meeting end early?', 'Work', ['Ends early', 'On time', 'Runs over']],
  ['How many reactions will the launch post get?', 'Work', ['Under 40', '40 to 80', 'Over 80']],
  ['Which plant gets watered first tomorrow?', 'Office', ['Fern', 'Cactus', 'Monstera', 'Pothos']],
  ['Will it rain before lunch?', 'Weather', ['Yes', 'No']],
  ['Next genre on the office speaker', 'Culture', ['Indie', 'Pop', 'Classical', 'Something weird']],
  ['Who arrives first on Monday?', 'Office', ['Sam', 'Noor', 'Jules', 'Dev']],
  ['Does the vending machine eat a coin today?', 'Office', ['It strikes again', 'Behaves']],
];

/* ================= state ================= */
const KEY = 'canopy.v1';
let S;
function seed() {
  const defs = [
    ['Will Gerald the office fern sprout a new leaf today?', 'Office', 'Gerald has been suspiciously still all week. We count fronds when this tree closes.', ['Yes, new leaf', 'Still sulking'], [640, 410], 4 * M],
    ["Who takes Friday's ping-pong final?", 'Games', 'Four players, one paddle with a crack in it.', ['Ava', 'Marcus', 'Priya', 'Leo'], [1200, 860, 1480, 390], 2 * DAY],
    ['How many coffees does the team drink this week?', 'Office', 'Counted from the machine log on Friday afternoon.', ['Under 150', '150 to 250', 'Over 250'], [300, 1100, 720], 5 * DAY],
    ['Does the sourdough starter survive the holidays?', 'Kitchen', 'Nobody signed up to feed it.', ['Thrives', 'Barely alive', 'Rest in peace'], [520, 780, 260], 9 * DAY],
    ['Which team ships dark mode first?', 'Work', 'First merged pull request wins.', ['Design', 'Platform', 'Mobile'], [900, 650, 1320], 14 * DAY],
    ['Top genre on the shared playlist next month', 'Culture', 'Most added tracks in the shared playlist.', ['Lo-fi', 'Hyperpop', 'Jazz', 'Country', 'Synthwave'], [700, 420, 510, 180, 330], 20 * DAY],
  ];
  return {
    v: 1, balance: 0, card: null, bets: [], redemptions: [], activity: [], owned: [], sky: 'default',
    lastDrip: '', streak: 0, blaster: { finish: 'glass', color: '#ff5a4a', sticker: 'leaf', ink: 'leaf' }, fired: 0,
    trees: defs.map((d, i) => makeTree({ title: d[0], cat: d[1], desc: d[2], branches: d[3], pools: d[4], closesIn: d[5], creator: CROWD[i], created: now() - (2 + i) * HR })),
  };
}
function makeTree({ title, cat, desc = '', branches, pools, closesIn, creator, mine = false, created = now() }) {
  const t = {
    id: uid(), title, cat, desc, creator, mine, createdAt: created, closesAt: now() + closesIn, status: 'open', winner: null,
    branches: branches.map((l, j) => ({ id: uid(), label: l, pool: pools ? pools[j] : 0, color: COLORS[j % COLORS.length] })),
    history: [],
  };
  synthHistory(t);
  return t;
}
function synthHistory(t) {
  const end = shares(t), n = 24;
  for (let k = 0; k < n; k++) {
    const f = 1 - k / (n - 1);
    let s = end.map(v => Math.max(.02, v + (Math.random() - .5) * .25 * f));
    const sum = s.reduce((a, b) => a + b, 0);
    t.history.push({ t: t.createdAt + (now() - t.createdAt) * k / (n - 1), s: s.map(v => v / sum) });
  }
}
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const d = JSON.parse(raw); if (d && d.v === 1 && Array.isArray(d.trees)) return d; }
  } catch (e) { /* storage unavailable */ }
  return seed();
}
let saveT = 0;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } }, 120);
}

/* ================= tree maths ================= */
const total = t => t.branches.reduce((a, b) => a + b.pool, 0);
const shares = t => { const T = total(t); return t.branches.map(b => T ? b.pool / T : 1 / t.branches.length); };
const share = (t, b) => { const T = total(t); return T ? b.pool / T : 1 / t.branches.length; };
const mult = (t, b, add = 0) => { const T = total(t) + add, P = b.pool + add; return P ? (T * (1 - GROWER_CUT)) / P : 0; };
const isOpen = t => t.status === 'open' && t.closesAt > now();
const tree = id => S.trees.find(t => t.id === id);
function pushHist(t) {
  t.history.push({ t: now(), s: shares(t) });
  if (t.history.length > 90) t.history.splice(1, 1);
}
function left(t) {
  if (t.status === 'resolved') return 'Settled';
  const ms = t.closesAt - now();
  if (ms <= 0) return t.mine ? 'Awaiting result' : 'Settling';
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
  if (d) return `${d}d ${h}h left`;
  if (h) return `${h}h ${m}m left`;
  return `${m}m ${String(sec).padStart(2, '0')}s left`;
}

/* ================= tree drawing ================= */
function treeSVG(t, { big = false, grow = false } = {}) {
  const W = big ? 520 : 240, H = big ? 360 : 190, n = t.branches.length, T = total(t);
  const cx = W / 2, ground = H - 12, fork = H * .6;
  const tw = (big ? 15 : 8) + Math.min(big ? 9 : 5, Math.log10(T + 10) * 1.6);
  const order = t.branches.map((b, i) => ({ b, i, sh: share(t, b) })).sort((a, c) => a.sh - c.sh);
  let br = '', lf = '';
  for (const { b, i, sh } of order) {
    const a = (n === 1 ? 0 : -60 + 120 * i / (n - 1)) * Math.PI / 180;
    const len = H * (big ? .2 : .19) + H * .24 * Math.sqrt(sh);
    const ex = cx + Math.sin(a) * len * 1.4, ey = fork - Math.cos(a) * len * .95 - H * .05;
    const qx = cx + Math.sin(a) * len * .2 + 1, qy = fork - len * .55;
    const sw = Math.max(2.5, tw * (.3 + sh * .75));
    br += `<path class="br" pathLength="1" style="--i:${i}" d="M${cx} ${fork + 4} Q${qx.toFixed(1)} ${qy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}" stroke="#8d6a4f" stroke-width="${sw.toFixed(1)}"/>`;
    const r = (big ? 15 : 8) + (big ? 44 : 23) * Math.sqrt(sh);
    const lose = t.status === 'resolved' && t.winner !== b.id;
    lf += `<g class="leafs${lose ? ' lose' : ''}" style="--i:${i}">
      <circle cx="${(ex - r * .62).toFixed(1)}" cy="${(ey + r * .28).toFixed(1)}" r="${(r * .62).toFixed(1)}" fill="${b.color}" opacity=".82"/>
      <circle cx="${(ex + r * .62).toFixed(1)}" cy="${(ey + r * .22).toFixed(1)}" r="${(r * .58).toFixed(1)}" fill="${b.color}" opacity=".82"/>
      <circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="${r.toFixed(1)}" fill="${b.color}"/>
      <circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="${(r - 1).toFixed(1)}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.5"/>
      <ellipse cx="${(ex - r * .32).toFixed(1)}" cy="${(ey - r * .38).toFixed(1)}" rx="${(r * .32).toFixed(1)}" ry="${(r * .2).toFixed(1)}" fill="#fff" opacity=".6" transform="rotate(-30 ${(ex - r * .32).toFixed(1)} ${(ey - r * .38).toFixed(1)})"/>
      ${big && r > 26 ? `<text x="${ex.toFixed(1)}" y="${(ey + 6).toFixed(1)}" text-anchor="middle" font-size="${Math.min(22, r * .5).toFixed(0)}">${Math.round(sh * 100)}%</text>` : ''}
    </g>`;
  }
  const label = `${esc(t.title)}: ${t.branches.map(b => `${esc(b.label)} ${Math.round(share(t, b) * 100)}%`).join(', ')}`;
  return `<svg class="tree${grow && !reduce ? ' grow' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">
    <ellipse cx="${cx}" cy="${ground + 3}" rx="${W * .26}" ry="${big ? 9 : 5}" fill="rgba(12,40,28,.08)"/>
    <path class="trunk" pathLength="1" d="M${cx - 1} ${ground} C${cx + 2} ${ground - (ground - fork) * .4} ${cx - 2} ${fork + 20} ${cx} ${fork + 4}" stroke="#7a5a43" stroke-width="${tw.toFixed(1)}"/>
    ${br}${lf}
  </svg>`;
}

/* ================= shared fragments ================= */
const tagLive = t => isOpen(t) ? `<span class="tag live">${esc(t.cat)}</span>` : t.status === 'resolved' ? `<span class="badge-res">Settled</span>` : `<span class="tag">${esc(t.cat)}</span>`;
function oddsRows(t, max = 3) {
  const list = t.branches.slice().sort((a, b) => b.pool - a.pool).slice(0, max);
  return list.map(b => {
    const p = share(t, b) * 100;
    const win = t.status === 'resolved' && t.winner === b.id;
    return `<div class="orow"><i class="dot" style="background:${b.color}"></i><span class="lab">${win ? '✓ ' : ''}${esc(b.label)}</span><span class="pct num">${Math.round(p)}%</span><span class="meter"><i style="width:${p.toFixed(1)}%;background:${b.color}"></i></span></div>`;
  }).join('') + (t.branches.length > max ? `<div class="fine">+${t.branches.length - max} more branch${t.branches.length - max > 1 ? 'es' : ''}</div>` : '');
}
function treeCard(t, grow = true) {
  const soon = isOpen(t) && t.closesAt - now() < HR;
  return `<a class="tcard glass" href="#tree-${t.id}" data-tree="${t.id}">
    <div class="top-row">${tagLive(t)}<span class="time${soon ? ' soon' : ''}" data-left="${t.id}">${left(t)}</span></div>
    <div class="art">${treeSVG(t, { grow })}</div>
    <h3>${esc(t.title)}</h3>
    <div class="odds">${oddsRows(t)}</div>
    <div class="foot-row"><span class="pool">${DEW()}<b class="num" data-pool="${t.id}">${fmt(total(t))}</b></span><span>by ${esc(t.mine ? 'you' : t.creator)}</span></div>
  </a>`;
}
function patchTree(t) {
  $$(`[data-tree="${t.id}"]`).forEach(c => {
    const o = $('.odds', c); if (o) o.innerHTML = oddsRows(t);
    const a = $('.art', c); if (a) a.innerHTML = treeSVG(t);
  });
  $$(`[data-pool="${t.id}"]`).forEach(n => { n.textContent = fmt(total(t)); });
  if (current.view === 'tree' && current.id === t.id) refreshDetail(t);
}
const av = n => `<span class="av" style="background:${avColor(n)}">${esc(String(n).slice(0, 1).toUpperCase())}</span>`;
function feedItem(a, fresh) {
  const t = tree(a.treeId);
  return `<li class="${fresh ? 'new' : ''}">${av(a.who)}<span class="what"><b>${esc(a.who)}</b> backed <b>${esc(a.label)}</b><br><a class="muted" href="#tree-${esc(a.treeId)}">${esc(t ? t.title : 'a tree')}</a></span><span class="amt num">${DEW()}${fmt(a.amt)}</span></li>`;
}

/* ================= toasts, sheet ================= */
function toast(title, sub = '', icon = DEW()) {
  const el = document.createElement('div');
  el.className = 'toast glass';
  el.innerHTML = `${icon}<div>${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, 3600);
}
let sheetLock = false, lastFocus = null;
function openSheet(html, { wide = false } = {}) {
  lastFocus = document.activeElement;
  const sh = $('#sheet'), p = $('#panel');
  p.className = 'panel glass' + (wide ? ' wide' : '');
  p.innerHTML = `<button class="iconbtn x" data-close aria-label="Close"><svg><use href="#i-x"/></svg></button>${html}`;
  sh.hidden = false;
  document.body.style.overflow = 'hidden';
  setTimeout(() => (p.querySelector('input,button:not(.x)') || p).focus?.(), 60);
  return p;
}
function closeSheet() {
  if (sheetLock) return;
  $('#sheet').hidden = true;
  $('#panel').innerHTML = '';
  document.body.style.overflow = '';
  lastFocus?.focus?.();
}
$('#sheet').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

/* ================= balance ================= */
let shownBal = 0;
function setBalance(v) {
  const from = shownBal;
  S.balance = Math.max(0, Math.round(v));
  shownBal = S.balance;
  save();
  $$('[data-bal]').forEach(n => countUp(n, from, S.balance));
  const pill = $('#balPill');
  if (pill) { pill.classList.remove('pulse'); void pill.offsetWidth; pill.classList.add('pulse'); }
}
function navRight() {
  $('#navRight').innerHTML = S.card
    ? `<a class="bal glass" id="balPill" href="#wallet" aria-label="Your Dew balance">${DEW()}<b class="num" data-bal>${fmt(S.balance)}</b></a>`
    : `<button class="btn sm" data-start>Get started</button>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-start]');
  if (b) { e.preventDefault(); openOnboarding(); }
});
function needCard() {
  if (S.card) return false;
  openOnboarding();
  return true;
}

/* ================= router ================= */
const current = { view: 'home', id: null };
const TABS = ['home', 'forest', 'plant', 'harvest', 'wallet'];
function route() {
  const h = (location.hash || '#home').slice(1);
  let view = TABS.includes(h) ? h : 'home', id = null;
  if (h.startsWith('tree-') && tree(h.slice(5))) { view = 'tree'; id = h.slice(5); }
  current.view = view; current.id = id;
  if (!$('#sheet').hidden && !sheetLock) closeSheet();
  const v = $('#view');
  v.classList.remove('view-in'); void v.offsetWidth; v.classList.add('view-in');
  ({ home: viewHome, forest: viewForest, tree: viewTree, plant: viewPlant, harvest: viewHarvest, wallet: viewWallet })[view](id);
  const tab = view === 'tree' ? 'forest' : view;
  $$('[data-tab]').forEach(a => { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  moveLens();
  scrollTo(0, 0);
  document.title = view === 'home' ? 'Canopy' : `${view === 'tree' ? tree(id).title : view[0].toUpperCase() + view.slice(1)} · Canopy`;
}
function moveLens() {
  [['#tabs', '#lens'], ['#dock', '#dockLens']].forEach(([w, l]) => {
    const wrap = $(w), lens = $(l), a = wrap && $('[aria-current="page"]', wrap);
    if (!a || !wrap.offsetParent && w === '#dock' && getComputedStyle(wrap).display === 'none') return;
    if (!a) return;
    const to = { transform: `translateX(${a.offsetLeft}px)`, width: a.offsetWidth + 'px' };
    if (!lens.style.width || reduce) { Object.assign(lens.style, to); return; }
    const from = { transform: lens.style.transform, width: lens.style.width };
    Object.assign(lens.style, to);
    anim(lens, [from, to], SPR.bouncy);
  });
}
addEventListener('hashchange', route);
addEventListener('resize', () => { $('#lens').style.width = ''; $('#dockLens').style.width = ''; moveLens(); });

/* ================= HOME ================= */
let heroOff = null;
function viewHome() {
  const hot = S.trees.filter(isOpen).sort((a, b) => total(b) - total(a)).slice(0, 3);
  const T = S.trees.reduce((a, t) => a + total(t), 0);
  $('#view').innerHTML = `
  <section class="hero2" id="hero">
    <div class="hero-copy">
      <h1><span class="blaster" id="blaster" aria-hidden="true">${blasterSVG()}</span><span>Unlimited Dew?</span></h1>
      <p class="sub">Not quite. But your first 1,000 are free, on a play-money card you design yourself. Plant a tree, branch the outcomes, and bet Dew on what happens.</p>
      <div class="row center">
        ${S.card ? `<a class="btn" href="#forest">Explore the forest</a>` : `<button class="btn" data-start>Get started</button>`}
        <a class="btn ghost" href="#plant">Plant a tree</a>
      </div>
      <p class="holdhint"><span class="key">Hold</span> anywhere up here to make it rain · <button class="linkish" id="custBl">Customize blaster</button></p>
    </div>
    <div class="blpanel glass" id="blpanel" hidden></div>
  </section>

  <section class="section">
    <h2>Three moves, one forest</h2>
    <p class="lead">Every question is a tree. Every possible answer is a branch. The more Dew a branch holds, the thicker it grows.</p>
    <div class="steps">
      <div class="step glass"><div class="art">${treeSVG(makeTree({ title: 'demo', cat: '', branches: ['a', 'b'], pools: [50, 50], closesIn: HR }), { grow: true })}</div><h3>Plant</h3><p>Anyone can plant a tree. Ask a question, add two to five branches and pick when it closes.</p></div>
      <div class="step glass"><div class="art bets-art">${[18, 26, 14, 22, 30].map((s, i) => `<i style="--s:${s}px;--d:${i * .18}s"></i>`).join('')}</div><h3>Bet</h3><p>Back a branch with Dew. Odds move live as the crowd piles in, and winners split the whole pool.</p></div>
      <div class="step glass"><div class="art">${stickerSVG('sparkle').replace('<svg', '<svg width="84" height="84"')}</div><h3>Harvest</h3><p>Cash your Dew out for pretend rewards: badges, themes, vouchers and one very golden acorn.</p></div>
    </div>
  </section>

  <section class="section">
    <h2>Growing right now</h2>
    <p class="lead"><span class="num">${fmt(T)}</span> Dew is riding on ${S.trees.filter(isOpen).length} open trees.</p>
    <div class="split">
      <div class="grid g2">${hot.map(t => treeCard(t)).join('')}</div>
      <div class="feed glass"><div class="feedhead"><span class="tag live">Live</span><span class="muted">Crowd bets</span></div><ol id="feed">${S.activity.slice(0, 6).map(a => feedItem(a)).join('')}</ol></div>
    </div>
    <p class="sample">The crowd here is simulated so the forest feels alive.</p>
  </section>

  <section class="cta glass">
    <canvas class="dband" id="dband" aria-hidden="true"></canvas>
    <div>
      <h2>Your card. Your stickers. Your CVV.</h2>
      <p>Get started and we print you a Canopy card loaded with 1,000 Dew. Cover it in stickers and engrave a CVV only you know. No account, nothing to sign.</p>
      ${S.card ? `<a class="btn dark" href="#wallet">Open my card</a>` : `<button class="btn dark" data-start>Print my card</button>`}
    </div>
    <div class="cta-card">${cardHTML(S.card || { ...newCard('Your name'), number: '0420 •••• •••• 2026', cvv: '729', finish: 'obsidian', stickers: [{ id: 'a', k: 'leaf', x: 86, y: 40, r: 14, s: .7 }, { id: 'b', k: 'lucky', x: 62, y: 36, r: -12, s: .95 }, { id: 'c', k: 'sun', x: 40, y: 32, r: 0, s: .6 }] }, { balance: S.card ? S.balance : null })}</div>
  </section>

  <section class="section">
    <h2>What Dew buys in the Harvest</h2>
    <p class="lead">Every reward here is pretend. The codes look real and do nothing, which is the point.</p>
    <div class="grid">${REWARDS.slice(0, 3).map(rewardCard).join('')}</div>
  </section>

  <footer class="foot"><span>Canopy · play money only, no real-world value</span><span>Made with Dew and liquid glass</span></footer>`;
  bindHero();
  ditherBand($('#dband'));
  $$('.cardwrap', $('#view')).forEach(bindTilt);
  bindRewardButtons();
}

/* ---------- the Dew blaster ---------- */
const FIN = {
  glass: ['rgba(255,255,255,.75)', 'rgba(190,230,255,.45)', 'rgba(255,255,255,.6)', '#cfe6f2'],
  chrome: ['#ffffff', '#9aa4aa', '#eef1f3', '#7d878c'],
  gold: ['#fff1b8', '#d39f22', '#ffe08a', '#a9781a'],
  smoky: ['#6d7471', '#262b29', '#4a514e', '#1b1f1e'],
};
const BL_COLORS = ['#ff5a4a', '#14b46c', '#1f9cf2', '#ffb627', '#a98bff', '#0c1a13'];
function blasterSVG() {
  const b = S.blaster, f = FIN[b.finish] || FIN.glass, ink = (INKS[b.ink] || INKS.leaf)[0];
  return `<svg viewBox="0 0 220 150" width="100%" height="100%">
    <defs>
      <linearGradient id="blb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${f[0]}"/><stop offset=".55" stop-color="${f[1]}"/><stop offset="1" stop-color="${f[2]}"/></linearGradient>
      <linearGradient id="blg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${f[3]}"/><stop offset=".5" stop-color="${f[1]}"/><stop offset="1" stop-color="${f[3]}"/></linearGradient>
    </defs>
    <path d="M60 80 46 138q-1 8 7 8h30q7 0 8-7l10-59Z" fill="url(#blg)" stroke="rgba(0,0,0,.12)"/>
    <path d="M100 84q24 2 25 23-2 9-14 9" fill="none" stroke="#2a2f2d" stroke-width="5" stroke-linecap="round"/>
    <path d="M104 86q9 7 6 18" stroke="${b.color}" stroke-width="7" stroke-linecap="round" fill="none"/>
    <rect x="12" y="20" width="192" height="66" rx="17" fill="url(#blb)" stroke="rgba(0,0,0,.14)"/>
    <rect x="28" y="34" width="122" height="36" rx="9" fill="rgba(0,20,10,.22)"/>
    ${[0, 1, 2, 3, 4].map(i => `<rect x="${34 + i * 4}" y="${40 + i * 2}" width="96" height="22" rx="3" fill="${ink}" stroke="rgba(255,255,255,.5)"/>`).join('')}
    <rect x="12" y="74" width="192" height="6" fill="${b.color}"/>
    <rect x="194" y="28" width="20" height="50" rx="6" fill="#1b211f"/>
    <rect x="198" y="40" width="12" height="26" rx="2" fill="${ink}"/>
    <rect x="22" y="24" width="174" height="12" rx="6" fill="#fff" opacity=".45"/>
    ${b.sticker !== 'none' ? `<g transform="translate(148 32) rotate(-10) scale(.42)">${stickerSVG(b.sticker).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>` : ''}
  </svg>`;
}
function bindHero() {
  heroOff?.();
  const hero = $('#hero'), bl = $('#blaster');
  if (!hero || !bl) return;
  const svg = () => bl.firstElementChild;
  let angle = -0.15, flip = false, firing = false, acc = 0, aimX = null, aimY = null;
  const pivot = () => { const r = bl.getBoundingClientRect(); return { x: r.left + r.width * .36, y: r.top + r.height * .55, s: r.width / 220 }; };
  function aim(x, y) {
    const p = pivot();
    angle = Math.atan2(y - p.y, x - p.x);
    flip = Math.abs(angle) > Math.PI / 2;
    svg().style.transform = `rotate(${angle}rad)${flip ? ' scaleY(-1)' : ''}`;
  }
  function muzzle() {
    const p = pivot(), vx = 133 * p.s, vy = (flip ? 29.5 : -29.5) * p.s;
    return { x: p.x + vx * Math.cos(angle) - vy * Math.sin(angle), y: p.y + vx * Math.sin(angle) + vy * Math.cos(angle) };
  }
  const skip = e => e.target.closest('a,button,input,select,label,.blpanel');
  const down = e => {
    if (skip(e) || e.button > 0) return;
    e.preventDefault();
    firing = true; aimX = e.clientX; aimY = e.clientY; aim(aimX, aimY);
    hero.setPointerCapture?.(e.pointerId);
    bl.classList.add('firing');
  };
  const move = e => { aimX = e.clientX; aimY = e.clientY; if (!skip(e) || firing) aim(aimX, aimY); };
  const up = () => { firing = false; bl.classList.remove('firing'); };
  hero.addEventListener('pointerdown', down);
  hero.addEventListener('pointermove', move);
  hero.addEventListener('pointerup', up);
  hero.addEventListener('pointercancel', up);
  hero.addEventListener('lostpointercapture', up);
  hero.addEventListener('contextmenu', e => { if (firing) e.preventDefault(); });
  const stop = addEmitter(dt => {
    if (!hero.isConnected) { stop(); return; }
    if (!firing) return;
    acc += dt * 24;
    while (acc >= 1) {
      acc--;
      const m = muzzle();
      fireBill(m.x, m.y, angle, S.blaster.ink);
      S.fired = (S.fired || 0) + 1;
    }
  });
  heroOff = () => { stop(); };
  $('#custBl').addEventListener('click', () => {
    const p = $('#blpanel');
    p.hidden = !p.hidden;
    if (!p.hidden) { drawBlPanel(); anim(p, [{ opacity: 0, transform: 'translateY(16px) scale(.97)' }, { opacity: 1, transform: 'none' }], SPR.bouncy); }
  });
  // quiet intro volley so the idea is obvious
  if (!reduce && !sessionStorage.getItem('cn-volley')) {
    try { sessionStorage.setItem('cn-volley', '1'); } catch (e) { /* ignore */ }
    setTimeout(() => {
      if (!hero.isConnected) return;
      const r = hero.getBoundingClientRect();
      aim(r.left + r.width * .8, r.top + r.height * .2);
      firing = true; setTimeout(() => { firing = false; }, 700);
    }, 900);
  }
}
function drawBlPanel() {
  const b = S.blaster;
  $('#blpanel').innerHTML = `
    <div class="blgroup"><span>Finish</span>${Object.keys(FIN).map(f => `<button class="chip" data-bf="${f}" aria-pressed="${b.finish === f}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}</div>
    <div class="blgroup"><span>Colour</span>${BL_COLORS.map(c => `<button class="dotbtn" data-bc="${c}" style="--c:${c}" aria-pressed="${b.color === c}" aria-label="Colour ${c}"></button>`).join('')}</div>
    <div class="blgroup"><span>Sticker</span><button class="chip" data-bs="none" aria-pressed="${b.sticker === 'none'}">None</button>${['leaf', 'lucky', 'flame', 'star', 'gg'].map(k => `<button class="stkbtn" data-bs="${k}" aria-pressed="${b.sticker === k}" aria-label="${k} sticker">${stickerSVG(k)}</button>`).join('')}</div>
    <div class="blgroup"><span>Ink</span>${Object.keys(INKS).map(k => `<button class="dotbtn" data-bi="${k}" style="--c:${INKS[k][0]}" aria-pressed="${b.ink === k}" aria-label="${k} ink"></button>`).join('')}</div>`;
  $('#blpanel').onclick = e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.bf) b.finish = t.dataset.bf;
    if (t.dataset.bc) b.color = t.dataset.bc;
    if (t.dataset.bs) b.sticker = t.dataset.bs;
    if (t.dataset.bi) b.ink = t.dataset.bi;
    save();
    const tr = $('#blaster').firstElementChild.style.transform;
    $('#blaster').innerHTML = blasterSVG();
    $('#blaster').firstElementChild.style.transform = tr;
    anim($('#blaster'), [{ transform: 'scale(1.15)' }, { transform: 'scale(1)' }], SPR.bouncy);
    drawBlPanel();
  };
}

/* ================= FOREST ================= */
const forestUI = { q: '', cat: 'All', sort: 'hot' };
function viewForest() {
  const cats = ['All', 'Mine', 'Closing soon', ...CATS.filter(c => S.trees.some(t => t.cat === c))];
  $('#view').innerHTML = `
    <div class="head"><div><h1>The forest</h1><p>Every tree is a question. Tap one to see its branches and back the one you believe in.</p></div><a class="btn" href="#plant"><svg><use href="#i-plant"/></svg>Plant a tree</a></div>
    <div class="toolbar glass">
      <label class="search"><svg><use href="#i-search"/></svg><input class="in" id="fq" placeholder="Search trees" value="${esc(forestUI.q)}" autocomplete="off" aria-label="Search trees"></label>
      <div class="chips" id="fcats">${cats.map(c => `<button class="chip" data-cat="${esc(c)}" aria-pressed="${forestUI.cat === c}">${esc(c)}</button>`).join('')}</div>
      <select class="in" id="fsort" aria-label="Sort trees">${[['hot', 'Biggest pool'], ['soon', 'Closing soon'], ['new', 'Newest'], ['settled', 'Settled']].map(([v, l]) => `<option value="${v}"${forestUI.sort === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
    </div>
    <div class="grid" id="fgrid"></div>`;
  drawForest(true);
  $('#fq').addEventListener('input', e => { forestUI.q = e.target.value; drawForest(); });
  $('#fsort').addEventListener('change', e => { forestUI.sort = e.target.value; drawForest(); });
  $('#fcats').addEventListener('click', e => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    forestUI.cat = b.dataset.cat;
    $$('#fcats .chip').forEach(c => c.setAttribute('aria-pressed', c === b));
    drawForest();
  });
}
function drawForest(grow = false) {
  const q = forestUI.q.trim().toLowerCase();
  let list = S.trees.filter(t => (forestUI.sort === 'settled' ? t.status === 'resolved' : t.status !== 'resolved'));
  if (q) list = list.filter(t => (t.title + ' ' + t.branches.map(b => b.label).join(' ')).toLowerCase().includes(q));
  if (forestUI.cat === 'Mine') list = list.filter(t => t.mine || S.bets.some(b => b.treeId === t.id));
  else if (forestUI.cat === 'Closing soon') list = list.filter(t => isOpen(t) && t.closesAt - now() < DAY);
  else if (forestUI.cat !== 'All') list = list.filter(t => t.cat === forestUI.cat);
  const sorters = { hot: (a, b) => total(b) - total(a), soon: (a, b) => a.closesAt - b.closesAt, new: (a, b) => b.createdAt - a.createdAt, settled: (a, b) => (b.resolvedAt || 0) - (a.resolvedAt || 0) };
  list.sort(sorters[forestUI.sort]);
  $('#fgrid').innerHTML = list.length ? list.map(t => treeCard(t, grow)).join('')
    : `<div class="empty glass" style="grid-column:1/-1"><h3>No trees here yet</h3><p>Try another filter, or be the first to plant one.</p><p style="margin-top:16px"><a class="btn" href="#plant">Plant a tree</a></p></div>`;
}

/* ================= TREE DETAIL ================= */
const slip = { branch: null, amt: 50 };
function viewTree(id) {
  const t = tree(id);
  if (!slip.branch || !t.branches.some(b => b.id === slip.branch)) slip.branch = t.branches.slice().sort((a, b) => b.pool - a.pool)[0].id;
  slip.amt = Math.min(slip.amt, Math.max(1, S.balance)) || 50;
  $('#view').innerHTML = `
    <a class="backlink" href="#forest">← Forest</a>
    <div class="detail">
      <div class="main glass">
        <div class="top-row" style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">${tagLive(t)}<span class="time" data-left="${t.id}">${left(t)}</span></div>
        <h1>${esc(t.title)}</h1>
        ${t.desc ? `<p class="desc">${esc(t.desc)}</p>` : ''}
        <p class="fine" style="margin-top:8px">Planted by ${esc(t.mine ? 'you' : t.creator)} · pool ${DEW('inl')}<b class="num" data-pool="${t.id}">${fmt(total(t))}</b></p>
        <div class="bigart" id="bigart">${treeSVG(t, { big: true, grow: true })}</div>
        <div class="branches" id="blines"></div>
        <div class="chart"><h3>Odds over time</h3><svg id="chart" role="img" aria-label="Share of the pool for each branch over time"></svg></div>
      </div>
      <aside class="slip glass" id="slip"></aside>
    </div>`;
  refreshDetail(t, true);
  const ro = new ResizeObserver(() => drawChart(t));
  ro.observe($('#chart'));
}
function refreshDetail(t, full = false) {
  $('#blines').innerHTML = t.branches.map(b => {
    const p = share(t, b) * 100, win = t.status === 'resolved' && t.winner === b.id;
    return `<div class="bline${win ? ' win' : ''}"><span class="nm"><i style="background:${b.color}"></i>${esc(b.label)}${win ? ' · winner' : ''}</span><span class="x num">pays ${mult(t, b).toFixed(2)}×</span><b class="num">${p.toFixed(0)}%</b><span class="meter"><i style="width:${p.toFixed(1)}%;background:${b.color}"></i></span></div>`;
  }).join('');
  if (!full) { $('#bigart').innerHTML = treeSVG(t, { big: true }); drawChart(t); }
  drawSlip(t, full);
}
function drawChart(t) {
  const svg = $('#chart'); if (!svg) return;
  const w = svg.clientWidth || 600, h = 170, pad = 6;
  const hs = t.history.length > 1 ? t.history : [...t.history, { t: now(), s: shares(t) }];
  const t0 = hs[0].t, t1 = Math.max(hs[hs.length - 1].t, t0 + 1);
  const X = v => pad + (v - t0) / (t1 - t0) * (w - pad * 2 - 40), Y = v => pad + (1 - v) * (h - pad * 2);
  let out = [0, .25, .5, .75, 1].map(v => `<line x1="${pad}" x2="${w - 40}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(12,26,19,.07)"/><text x="${w - 34}" y="${Y(v) + 4}" font-size="12" fill="#84928a" font-family="Geist Mono, monospace">${v * 100}%</text>`).join('');
  t.branches.forEach((b, i) => {
    const pts = hs.map(p => `${X(p.t).toFixed(1)},${Y(p.s[i] ?? 0).toFixed(1)}`).join(' ');
    out += `<polyline points="${pts}" fill="none" stroke="${b.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
    const lp = hs[hs.length - 1];
    out += `<circle cx="${X(lp.t)}" cy="${Y(lp.s[i] ?? 0)}" r="4" fill="${b.color}" stroke="#fff" stroke-width="2"/>`;
  });
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.innerHTML = out;
}
function drawSlip(t, full) {
  const el = $('#slip'); if (!el) return;
  const mine = S.bets.filter(b => b.treeId === t.id);
  const myList = mine.length ? `<div class="mybets"><div class="mini-h">Your bets here</div>${mine.map(b => {
    const br = t.branches.find(x => x.id === b.branchId);
    const st = b.status === 'open' ? `<span class="num">est ${fmt(b.amount * mult(t, br))}</span>` : b.status === 'won' ? `<span class="st won num">+${fmt(b.payout)}</span>` : b.status === 'refund' ? `<span class="st">Refunded</span>` : `<span class="st lost">Lost</span>`;
    return `<div class="betrow"><span>${DEW('inl')}<b class="num">${fmt(b.amount)}</b> on ${esc(br?.label)}</span>${st}</div>`;
  }).join('')}</div>` : '';

  if (t.status === 'resolved') {
    const w = t.branches.find(b => b.id === t.winner);
    el.innerHTML = `<h2>Settled</h2><p class="muted">This tree closed and <b style="color:var(--ink)">${esc(w?.label)}</b> won. Winners split the pool.</p>${myList}<a class="btn ghost block" href="#forest">Find another tree</a>`;
    return;
  }
  if (!isOpen(t)) {
    el.innerHTML = t.mine
      ? `<h2>Your tree closed</h2><div class="resolve"><b>What actually happened?</b><p class="fine">Pick the winning branch. Winners get paid instantly and you collect a ${GROWER_CUT * 100}% grower's cut.</p>${t.branches.map(b => `<button class="pick" data-win="${b.id}" style="--c:${b.color}"><i style="background:${b.color}"></i><span>${esc(b.label)}</span><span>${Math.round(share(t, b) * 100)}%</span></button>`).join('')}</div>${myList}`
      : `<h2>Settling…</h2><p class="muted">Betting is closed. The result lands in a moment.</p>${myList}`;
    $$('[data-win]', el).forEach(b => b.addEventListener('click', () => resolveTree(t, b.dataset.win)));
    return;
  }
  const br = t.branches.find(b => b.id === slip.branch);
  const amt = Math.max(0, Math.floor(slip.amt || 0));
  const pay = amt * mult(t, br, amt);
  if (!full && $('#slipPicks', el)) {
    // live patch without stealing focus
    $$('.pick', el).forEach(p => { const b = t.branches.find(x => x.id === p.dataset.b); p.lastElementChild.textContent = mult(t, b).toFixed(2) + '×'; });
    $('#payNum', el).textContent = fmt(pay);
    $('#payX', el).textContent = (amt ? pay / amt : mult(t, br)).toFixed(2) + '×';
    const mb = $('.mybets', el); if (mb) mb.outerHTML = myList; else if (myList) el.insertAdjacentHTML('beforeend', myList);
    return;
  }
  el.innerHTML = `
    <h2>Back a branch</h2>
    <div class="picks" id="slipPicks" role="radiogroup" aria-label="Branches">${t.branches.map(b => `<button class="pick" role="radio" data-b="${b.id}" style="--c:${b.color}" aria-pressed="${b.id === slip.branch}" aria-checked="${b.id === slip.branch}"><i style="background:${b.color}"></i><span>${esc(b.label)}</span><span>${mult(t, b).toFixed(2)}×</span></button>`).join('')}</div>
    <label class="f">Stake<span class="amtbox">${DEW()}<input class="in" id="amt" inputmode="numeric" value="${amt}" autocomplete="off"></span></label>
    <div class="quick">${[10, 50, 100].map(v => `<button class="chip" data-q="${v}">+${v}</button>`).join('')}<button class="chip" data-q="max">Max</button></div>
    <input type="range" id="amtR" min="1" max="${Math.max(1, S.balance)}" value="${Math.min(amt, Math.max(1, S.balance))}" aria-label="Stake slider">
    <div class="payout"><span>If it hits<br><span class="fine" id="payX">${(amt ? pay / amt : mult(t, br)).toFixed(2)}×</span></span><b class="num">${DEW()}<span id="payNum">${fmt(pay)}</span></b></div>
    <div class="betbtnwrap"><button class="btn block" id="placeBet">${S.card ? 'Place bet' : 'Get started to bet'}</button></div>
    <p class="fine">Pari-mutuel: winners split the whole pool in proportion to their stake, minus a ${GROWER_CUT * 100}% grower's cut. Your balance: ${DEW('inl')}<b class="num" data-bal>${fmt(S.balance)}</b></p>
    ${myList}`;
  const setAmt = v => {
    slip.amt = Math.max(0, Math.min(S.balance, Math.floor(v) || 0));
    $('#amt').value = slip.amt; $('#amtR').value = Math.max(1, slip.amt);
    const b2 = t.branches.find(b => b.id === slip.branch), p2 = slip.amt * mult(t, b2, slip.amt);
    $('#payNum').textContent = fmt(p2);
    $('#payX').textContent = (slip.amt ? p2 / slip.amt : mult(t, b2)).toFixed(2) + '×';
  };
  $('#slipPicks').addEventListener('click', e => {
    const p = e.target.closest('.pick'); if (!p) return;
    slip.branch = p.dataset.b;
    $$('.pick', el).forEach(n => { n.setAttribute('aria-pressed', n === p); n.setAttribute('aria-checked', n === p); });
    setAmt(slip.amt);
  });
  $('#amt').addEventListener('input', e => setAmt(e.target.value.replace(/\D/g, '')));
  $('#amtR').addEventListener('input', e => setAmt(e.target.value));
  $$('[data-q]', el).forEach(b => b.addEventListener('click', () => setAmt(b.dataset.q === 'max' ? S.balance : (slip.amt || 0) + +b.dataset.q)));
  $('#placeBet').addEventListener('click', e => placeBet(t, e.currentTarget));
}
function placeBet(t, btn) {
  if (needCard()) return;
  const amt = Math.floor(slip.amt);
  if (!isOpen(t)) return toast('Betting has closed', 'This tree is no longer taking Dew.');
  if (!amt || amt < 1) return toast('Add a stake first', 'Even 1 Dew counts.');
  if (amt > S.balance) return toast('Not enough Dew', 'Claim your daily drip on the Card tab.');
  const br = t.branches.find(b => b.id === slip.branch);
  coinBurst(btn, Math.min(26, 6 + Math.round(Math.sqrt(amt))));
  setBalance(S.balance - amt);
  br.pool += amt;
  S.bets.push({ id: uid(), treeId: t.id, branchId: br.id, amount: amt, at: now(), status: 'open' });
  S.activity.unshift({ who: S.card.name.split(' ')[0] || 'You', amt, label: br.label, treeId: t.id, at: now(), me: true });
  S.activity.length = Math.min(S.activity.length, 40);
  pushHist(t);
  save();
  btn.textContent = 'Bet placed ✓';
  setTimeout(() => { if (btn.isConnected) btn.textContent = 'Place bet'; }, 1400);
  $$('[data-pool="' + t.id + '"]').forEach(n => countUp(n, total(t) - amt, total(t)));
  refreshDetail(t);
  ditherSwap($('#blines'), () => {});
}
function resolveTree(t, winnerId, auto = false) {
  if (t.status === 'resolved') return;
  t.status = 'resolved'; t.winner = winnerId; t.resolvedAt = now();
  const T = total(t), w = t.branches.find(b => b.id === winnerId), pot = T * (1 - GROWER_CUT);
  let won = 0, mineBets = 0;
  for (const b of S.bets.filter(x => x.treeId === t.id && x.status === 'open')) {
    mineBets++;
    if (!w.pool) { b.status = 'refund'; b.payout = b.amount; won += b.amount; }
    else if (b.branchId === winnerId) { b.status = 'won'; b.payout = Math.round(b.amount / w.pool * pot); won += b.payout; }
    else { b.status = 'lost'; b.payout = 0; }
  }
  const cut = t.mine ? Math.round(T * GROWER_CUT) : 0;
  if (won + cut) setBalance(S.balance + won + cut);
  pushHist(t);
  save();
  if (mineBets || t.mine) {
    if (won > 0) { toast(`You called it: ${w.label}`, `+${fmt(won)} Dew from "${t.title}"`); confetti(innerWidth / 2, innerHeight / 3, 110); }
    else if (mineBets) toast(`${w.label} won "${t.title}"`, 'Not your branch this time.');
    if (cut) toast(`Grower's cut: +${fmt(cut)} Dew`, `From your tree "${t.title}"`);
  }
  patchTree(t);
  if (current.view === 'tree' && current.id === t.id) ditherSwap($('#slip'), () => drawSlip(t, true));
  if (auto && !t.mine) setTimeout(respawn, 15000);
}
function respawn() {
  const open = S.trees.filter(t => isOpen(t) && !t.mine);
  if (open.filter(t => t.closesAt - now() < 40 * M).length >= 2) return;
  const used = new Set(open.map(t => t.title));
  const tpl = TEMPLATES.filter(x => !used.has(x[0]));
  if (!tpl.length) return;
  const [title, cat, branches] = pick(tpl);
  const t = makeTree({ title, cat, branches, pools: branches.map(() => Math.round(rnd(60, 400))), closesIn: rnd(6, 25) * M, creator: pick(CROWD) });
  S.trees.unshift(t);
  save();
  if (current.view === 'forest') drawForest();
}

/* ================= PLANT ================= */
const draft = { title: '', desc: '', cat: 'Office', branches: ['Yes', 'No'], close: 60, seed: 0 };
const CLOSES = [[10, '10 minutes'], [60, '1 hour'], [360, '6 hours'], [1440, '1 day'], [4320, '3 days'], [10080, '1 week']];
function viewPlant() {
  $('#view').innerHTML = `
    <div class="head"><div><h1>Plant a tree</h1><p>Anyone can plant one. Ask something with a clear answer, give it branches, and let the forest decide.</p></div></div>
    <div class="plant">
      <form class="glass" id="pform" novalidate>
        <label class="f">Your question<input class="in" id="p-title" maxlength="90" placeholder="Will the office fern survive December?" value="${esc(draft.title)}" autocomplete="off"></label>
        <label class="f">Details <span class="muted" style="font-weight:450">optional</span><textarea class="in" id="p-desc" maxlength="240" placeholder="How will the result be decided?">${esc(draft.desc)}</textarea></label>
        <div class="two">
          <label class="f">Category<select class="in" id="p-cat">${CATS.map(c => `<option${draft.cat === c ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
          <label class="f">Closes in<select class="in" id="p-close">${CLOSES.map(([v, l]) => `<option value="${v}"${draft.close === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        </div>
        <div class="f"><span>Branches <span class="muted" style="font-weight:450">2 to 5 possible outcomes</span></span><div class="blist" id="blist"></div><button type="button" class="chip" id="addB" style="justify-self:start">+ Add branch</button></div>
        <label class="f">Seed the pool <span class="muted" style="font-weight:450">optional, split evenly across branches</span><span class="amtbox">${DEW()}<input class="in" id="p-seed" inputmode="numeric" value="${draft.seed || ''}" placeholder="0" autocomplete="off"></span></label>
        <p class="fine" id="perr" role="alert"></p>
        <button class="btn" id="pgo">Plant it</button>
        <p class="fine">You decide the result when it closes and keep a ${GROWER_CUT * 100}% grower's cut of everything bet on it.</p>
      </form>
      <div class="preview"><div class="mini-h">Preview</div><div id="pprev"></div></div>
    </div>`;
  drawBranches(); preview(true);
  const f = $('#pform');
  f.addEventListener('input', e => {
    const id = e.target.id;
    if (id === 'p-title') draft.title = e.target.value;
    if (id === 'p-desc') draft.desc = e.target.value;
    if (id === 'p-cat') draft.cat = e.target.value;
    if (id === 'p-close') draft.close = +e.target.value;
    if (id === 'p-seed') { e.target.value = e.target.value.replace(/\D/g, ''); draft.seed = +e.target.value || 0; }
    if (id.startsWith('pb-')) draft.branches[+id.slice(3)] = e.target.value;
    preview();
  });
  f.addEventListener('change', e => { if (e.target.tagName === 'SELECT') f.dispatchEvent(new Event('input')); });
  $('#addB').addEventListener('click', () => { if (draft.branches.length < 5) { draft.branches.push(''); drawBranches(); preview(); $(`#pb-${draft.branches.length - 1}`).focus(); } });
  $('#blist').addEventListener('click', e => {
    const b = e.target.closest('[data-rm]'); if (!b) return;
    draft.branches.splice(+b.dataset.rm, 1); drawBranches(); preview();
  });
  f.addEventListener('submit', e => { e.preventDefault(); plant(); });
}
function drawBranches() {
  $('#blist').innerHTML = draft.branches.map((b, i) => `<div class="bitem"><i style="background:${COLORS[i]}"></i><input class="in" id="pb-${i}" maxlength="32" value="${esc(b)}" placeholder="Branch ${i + 1}" aria-label="Branch ${i + 1}" autocomplete="off"><button type="button" class="iconbtn" data-rm="${i}" aria-label="Remove branch ${i + 1}"${draft.branches.length <= 2 ? ' disabled' : ''}><svg><use href="#i-x"/></svg></button></div>`).join('');
  $('#addB').disabled = draft.branches.length >= 5;
}
function previewTree() {
  const br = draft.branches.map((b, i) => b.trim() || `Branch ${i + 1}`);
  const seedEach = draft.seed ? draft.seed / br.length : 0;
  const t = makeTree({ title: draft.title.trim() || 'Your question shows up here', cat: draft.cat, branches: br, pools: br.map((_, i) => seedEach || 10 + i * 0), closesIn: draft.close * M, creator: 'you', mine: true });
  return t;
}
let prevT = 0;
function preview(grow = false) {
  clearTimeout(prevT);
  prevT = setTimeout(() => { const p = $('#pprev'); if (p) p.innerHTML = treeCard(previewTree(), grow).replace('<a ', '<div ').replace(/<\/a>$/, '</div>'); }, grow ? 0 : 90);
}
function plant() {
  const err = $('#perr');
  const br = draft.branches.map(b => b.trim()).filter(Boolean);
  if (draft.title.trim().length < 8) { err.textContent = 'Give your question at least 8 characters.'; $('#p-title').focus(); return; }
  if (br.length < 2) { err.textContent = 'Add at least two branches.'; return; }
  if (new Set(br.map(b => b.toLowerCase())).size !== br.length) { err.textContent = 'Each branch needs a different name.'; return; }
  if (draft.seed && !S.card) { err.textContent = 'Seeding needs Dew. Get your card first, or plant without a seed.'; return; }
  if (draft.seed > S.balance) { err.textContent = `You only have ${fmt(S.balance)} Dew to seed with.`; return; }
  err.textContent = '';
  const seedEach = draft.seed / br.length;
  const t = makeTree({ title: draft.title.trim(), desc: draft.desc.trim(), cat: draft.cat, branches: br, pools: br.map(() => seedEach), closesIn: draft.close * M, creator: S.card?.name || 'Guest grower', mine: true });
  t.history = [{ t: now(), s: shares(t) }];
  if (draft.seed) setBalance(S.balance - draft.seed);
  S.trees.unshift(t);
  save();
  const btn = $('#pgo');
  coinBurst(btn, 10);
  ditherSwap($('#pprev'), () => {});
  toast('Tree planted', 'The crowd will find it in a moment.');
  Object.assign(draft, { title: '', desc: '', branches: ['Yes', 'No'], seed: 0 });
  setTimeout(() => { location.hash = 'tree-' + t.id; }, 900);
}

/* ================= HARVEST ================= */
const RART = {
  ring: `<circle cx="50" cy="50" r="34" fill="none" stroke="#35aef5" stroke-width="14"/><circle cx="50" cy="50" r="34" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="20 120" opacity=".8"/>`,
  cup: `<path d="M20 34h52v26a24 24 0 0 1-24 24h-4a24 24 0 0 1-24-24Z" fill="#fff"/><path d="M72 40h6a12 12 0 0 1 0 24h-8" fill="none" stroke="#fff" stroke-width="7"/><path d="M34 10c-4 6 4 10 0 16M50 8c-4 6 4 10 0 16" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/>`,
  sapling: `<path d="M50 92V50" stroke="#0f8a4e" stroke-width="7" stroke-linecap="round"/><path d="M50 56C50 36 36 26 14 26c0 22 14 30 36 30Z" fill="#2fcf7f"/><path d="M50 50c0-18 12-30 34-30 0 20-12 30-34 30Z" fill="#7be3b8"/><rect x="28" y="84" width="44" height="12" rx="6" fill="#8d6a4f"/>`,
  gift: `<rect x="8" y="22" width="84" height="56" rx="10" fill="#fff"/><rect x="8" y="34" width="84" height="10" fill="#0c1a13" opacity=".8"/><rect x="18" y="56" width="30" height="8" rx="4" fill="#ffb627"/>`,
  hoodie: `<path d="M32 14c4 10 32 10 36 0l20 14 6 30-14 4v34H20V62L6 58l6-30Z" fill="#fff"/><path d="M38 16c2 14 22 14 24 0" fill="none" stroke="#0f8a4e" stroke-width="4"/><path d="M36 66h28" stroke="#0f8a4e" stroke-width="5" stroke-linecap="round"/>`,
  trophy: `<path d="M28 10h44v24a22 22 0 0 1-44 0Z" fill="#ffd35a"/><path d="M28 18H14c0 14 6 20 16 22M72 18h14c0 14-6 20-16 22" fill="none" stroke="#ffd35a" stroke-width="6"/><rect x="44" y="54" width="12" height="18" fill="#e0a92e"/><rect x="28" y="72" width="44" height="14" rx="4" fill="#c08a12"/>`,
};
const artSVG = (k, c = 'pic-svg') => {
  const a = RART[k] || STICKERS[k] || '';
  return `<svg class="${c}" viewBox="-10 -10 120 120" aria-hidden="true">${RART[k] ? '' : `<g class="cut">${a}</g>`}${a}</svg>`;
};
const REWARDS = [
  { id: 'leaf', name: 'Glass leaf badge', cost: 250, kind: 'Badge', art: 'leaf', bg: 'linear-gradient(135deg,#c9fbe3,#7be3b8)', blurb: 'A frosted leaf next to your name on the leaderboard.' },
  { id: 'aurora', name: 'Aurora sky theme', cost: 600, kind: 'Theme', art: 'sparkle', bg: 'linear-gradient(135deg,#c7b8ff,#9ee8ff)', blurb: 'Swaps the morning sky for violet and ice.', sky: 'aurora' },
  { id: 'coffee', name: 'Coffee voucher', cost: 900, kind: 'Voucher', art: 'cup', bg: 'linear-gradient(135deg,#d9a877,#8d5a35)', blurb: 'One pretend flat white. Show the code to no one.' },
  { id: 'sapling', name: 'Plant a sapling', cost: 1200, kind: 'Impact', art: 'sapling', bg: 'linear-gradient(135deg,#e6ffd0,#a7e98c)', blurb: 'A make-believe sapling, planted in a make-believe park.' },
  { id: 'ring', name: 'Dewdrop avatar ring', cost: 500, kind: 'Badge', art: 'ring', bg: 'linear-gradient(135deg,#e3f5ff,#9fd4ff)', blurb: 'A glossy ring around your initial everywhere it shows.' },
  { id: 'sunset', name: 'Golden hour theme', cost: 600, kind: 'Theme', art: 'sun', bg: 'linear-gradient(135deg,#ffe9a6,#ffb3b3)', blurb: 'Peach and gold blobs behind every pane of glass.', sky: 'sunset' },
  { id: 'mint', name: 'Mint frost theme', cost: 450, kind: 'Theme', art: 'clover', bg: 'linear-gradient(135deg,#d4ffb0,#b0fff4)', blurb: 'Cool greens for a calmer forest.', sky: 'mint' },
  { id: 'gift', name: '$25 gift card', cost: 3000, kind: 'Gift card', art: 'gift', bg: 'linear-gradient(135deg,#2b3a32,#0c1a13)', blurb: 'Demo only. The code looks very convincing and buys nothing.' },
  { id: 'hoodie', name: 'Canopy hoodie', cost: 5000, kind: 'Merch', art: 'hoodie', bg: 'linear-gradient(135deg,#7be3b8,#14b46c)', blurb: 'Imaginary heavyweight cotton in forest green.' },
  { id: 'acorn', name: 'Golden acorn trophy', cost: 10000, kind: 'Trophy', art: 'trophy', bg: 'linear-gradient(135deg,#fff1b8,#e0a92e)', blurb: 'For people who have truly read the forest.' },
];
const owns = id => S.owned.includes(id);
function rewardCard(r) {
  const own = owns(r.id), repeat = !r.sky && !['leaf', 'ring', 'acorn'].includes(r.id);
  let action;
  if (r.sky && own) action = S.sky === r.sky ? `<button class="chip" data-equip="default">Unequip</button>` : `<button class="chip" data-equip="${r.sky}">Equip</button>`;
  else if (own && !repeat) action = `<span class="owned">✓ Owned</span>`;
  else action = `<button class="btn sm" data-redeem="${r.id}">${S.card && S.balance < r.cost ? `Need ${fmt(r.cost - S.balance)}` : 'Redeem'}</button>`;
  return `<div class="reward glass"><div class="pic" style="background:${r.bg}">${artSVG(r.art)}</div><span class="tag" style="justify-self:start;width:max-content">${r.kind}</span><h3>${esc(r.name)}</h3><p>${esc(r.blurb)}</p><div class="buy"><span class="price num">${DEW()}${fmt(r.cost)}</span>${action}</div></div>`;
}
function viewHarvest() {
  const next = REWARDS.filter(r => !owns(r.id) && r.cost > S.balance).sort((a, b) => a.cost - b.cost)[0];
  const pct = next ? Math.min(100, S.balance / next.cost * 100) : 100;
  $('#view').innerHTML = `
    <div class="head"><div><h1>The Harvest</h1><p>Cash out your Dew. Every reward is fake: the codes are real-looking and redeem nothing.</p></div></div>
    <div class="prog glass">
      <div class="big num">${DEW()}<span data-bal>${fmt(S.balance)}</span></div>
      <div><div class="fine" style="margin-bottom:6px">${next ? `${fmt(Math.max(0, next.cost - S.balance))} Dew to ${esc(next.name)}` : 'You can afford everything here. Show-off.'}</div><div class="track"><i style="width:${pct}%"></i></div></div>
      ${S.card ? `<a class="btn ghost sm" href="#forest">Earn more</a>` : `<button class="btn sm" data-start>Get 1,000 Dew</button>`}
    </div>
    <div class="grid" id="rgrid">${REWARDS.map(rewardCard).join('')}</div>
    ${S.redemptions.length ? `<div class="section"><h2>Your harvest</h2><p class="lead">Codes you've redeemed, newest first.</p><div class="harvested">${S.redemptions.slice().reverse().map(x => { const r = REWARDS.find(y => y.id === x.rewardId); return `<div class="betrow"><span><b>${esc(r?.name)}</b><br><span class="fine">${new Date(x.at).toLocaleDateString()}</span></span><span class="num">${esc(x.code)}</span></div>`; }).join('')}</div></div>` : ''}`;
  bindRewardButtons();
}
function bindRewardButtons() {
  $$('[data-redeem]').forEach(b => b.addEventListener('click', () => redeemFlow(REWARDS.find(r => r.id === b.dataset.redeem), b)));
  $$('[data-equip]').forEach(b => b.addEventListener('click', () => { S.sky = b.dataset.equip; applySky(); save(); route(); }));
}
const code = () => 'CNPY-' + Array.from({ length: 2 }, () => Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('')).join('-');
function redeemFlow(r, btn) {
  if (needCard()) return;
  if (S.balance < r.cost) { toast(`${fmt(r.cost - S.balance)} Dew short`, 'Back a few winning branches and come back.'); return; }
  const p = openSheet(`<h2>Redeem ${esc(r.name)}?</h2><p class="lead">${DEW('inl')}<b class="num">${fmt(r.cost)}</b> leaves your card. You'll have ${fmt(S.balance - r.cost)} Dew after.</p>
    <div class="reward-hero" id="rhero" style="background:${r.bg}">${artSVG(r.art)}</div>
    <div class="row" style="margin-top:18px"><button class="btn" id="rgo">Redeem</button><button class="btn ghost" data-close>Not now</button></div>`);
  $('#rgo', p).addEventListener('click', e => {
    coinBurst(e.currentTarget, 14);
    setBalance(S.balance - r.cost);
    const c = code();
    S.redemptions.push({ id: uid(), rewardId: r.id, code: c, at: now() });
    if (!S.owned.includes(r.id)) S.owned.push(r.id);
    if (r.sky) { S.sky = r.sky; applySky(); }
    save();
    const box = $('#rhero', p).parentElement;
    ditherSwap(box, () => {
      box.innerHTML = `<button class="iconbtn x" data-close aria-label="Close"><svg><use href="#i-x"/></svg></button><h2>Harvested</h2><p class="lead">${esc(r.name)} is yours${r.sky ? ' and already equipped' : ''}. Here's your (very fake) code.</p>
        <div class="codebox"><span class="fine">Redemption code</span><span class="code" id="rcode">${c}</span><div class="row" style="justify-content:center"><button class="chip" id="copyc">Copy code</button></div></div>
        <div class="row" style="margin-top:18px"><button class="btn" data-close>Done</button></div>`;
      const rc = $('#rcode', box).getBoundingClientRect();
      confetti(rc.left + rc.width / 2, rc.top, 90);
      $('#copyc', box).addEventListener('click', async ev => {
        try { await navigator.clipboard.writeText(c); ev.target.textContent = 'Copied'; } catch (er) { ev.target.textContent = 'Copy failed: select it instead'; }
      });
    });
    if (current.view === 'harvest') setTimeout(() => { const keep = $('#sheet').hidden; viewHarvest(); }, 50);
  });
}
function applySky() { document.body.dataset.sky = S.sky || 'default'; }

/* ================= CARD / WALLET ================= */
function viewWallet() {
  if (!S.card) {
    $('#view').innerHTML = `
      <div class="head"><div><h1>Your card</h1><p>You don't have a Canopy card yet. It's free, holds 1,000 Dew to start, and you design it.</p></div></div>
      <div class="wallet"><div class="hold glass">${cardHTML({ ...newCard('Your name'), number: '0420 •••• •••• ••••', stickers: [{ id: 'q', k: 'sparkle', x: 74, y: 34, r: 10, s: .9 }] })}<button class="btn" data-start>Get started</button></div>
      <div class="panelbox glass"><h2>What you get</h2>${perks()}</div></div>`;
    bindTilt($('.cardwrap'));
    return;
  }
  const open = S.bets.filter(b => b.status === 'open'), settled = S.bets.filter(b => b.status !== 'open');
  const wins = settled.filter(b => b.status === 'won');
  const wagered = S.bets.reduce((a, b) => a + b.amount, 0);
  const best = wins.reduce((a, b) => Math.max(a, b.payout - b.amount), 0);
  const canDrip = S.lastDrip !== todayKey();
  const dripAmt = 150 + 25 * Math.min(6, S.streak);
  const atRisk = open.reduce((a, b) => a + b.amount, 0);
  const board = CROWD.slice(0, 8).map((n, i) => ({ n, v: 4200 - i * 410 + Math.round(Math.sin(i * 3.1) * 120) })).concat([{ n: S.card.name, v: S.balance + atRisk, me: true }]).sort((a, b) => b.v - a.v);
  $('#view').innerHTML = `
    <div class="head"><div><h1>Your card</h1><p>Tap the card to flip it. Your Dew lives here.</p></div><div class="row"><button class="btn ghost" id="custom">Customize card</button></div></div>
    <div class="wallet">
      <div class="hold glass">
        <div id="wcard">${cardHTML(S.card, { id: 'myCard', balance: S.balance })}</div>
        <div class="kpis">
          <div class="kpi"><b class="num" data-bal>${fmt(S.balance)}</b><span>Dew on card</span></div>
          <div class="kpi"><b class="num">${fmt(atRisk)}</b><span>Riding on ${open.length} bet${open.length === 1 ? '' : 's'}</span></div>
          <div class="kpi"><b class="num">${settled.length ? Math.round(wins.length / settled.length * 100) + '%' : '–'}</b><span>Win rate</span></div>
          <div class="kpi"><b class="num">${fmt(best)}</b><span>Best profit</span></div>
        </div>
        <div class="drip">
          <div><b>Daily drip</b><br><span class="fine">${canDrip ? `+${fmt(dripAmt)} Dew · ${S.streak ? `streak ${S.streak} day${S.streak === 1 ? '' : 's'}` : 'start a streak'}` : 'Come back tomorrow for more'}</span></div>
          <button class="btn blue sm" id="drip"${canDrip ? '' : ' disabled'}>${canDrip ? 'Claim' : 'Claimed'}</button>
        </div>
        ${S.balance < 25 && !open.length ? `<div class="drip"><div><b>Running dry?</b><br><span class="fine">Take a one-time refill of 300 Dew.</span></div><button class="btn sm" id="refill">Refill</button></div>` : ''}
      </div>
      <div style="display:grid;gap:18px">
        <div class="panelbox glass"><h2>Open bets</h2>${open.length ? open.map(b => betRow(b)).join('') : `<p class="muted">Nothing riding right now. <a href="#forest" style="color:var(--leaf2);font-weight:600">Find a tree</a></p>`}</div>
        <div class="panelbox glass"><h2>Leaderboard</h2><ol class="lb">${board.map((x, i) => `<li class="${x.me ? 'me' : ''}"><span class="rk">${i + 1}</span>${av(x.n)}<span>${esc(x.n)}${x.me ? ' (you)' : ''}${x.me && owns('leaf') ? ' ' + artSVG('leaf', 'mini-badge') : ''}</span><b class="num">${fmt(x.v)}</b></li>`).join('')}</ol></div>
        ${settled.length ? `<div class="panelbox glass"><h2>History</h2>${settled.slice().reverse().slice(0, 8).map(b => betRow(b)).join('')}</div>` : ''}
        <div class="panelbox glass"><h2>Start over</h2><p class="muted">Wipe your card, bets and trees from this browser.</p><button class="btn ghost sm" id="reset" style="justify-self:start">Reset demo</button></div>
      </div>
    </div>`;
  const wrap = $('#wcard .cardwrap');
  bindTilt(wrap);
  $('#myCard').addEventListener('click', () => $('#myCard').classList.toggle('flipped'));
  $('#custom').addEventListener('click', openStudio);
  $('#drip')?.addEventListener('click', e => {
    const y = new Date(); y.setDate(y.getDate() - 1);
    S.streak = S.lastDrip === todayKey(y) ? S.streak + 1 : 1;
    S.lastDrip = todayKey();
    coinBurst(e.currentTarget, 14);
    setBalance(S.balance + dripAmt);
    toast(`+${fmt(dripAmt)} Dew`, `Daily drip claimed. Streak: ${S.streak}`);
    setTimeout(viewWallet, 1700);
  });
  $('#refill')?.addEventListener('click', e => { coinBurst(e.currentTarget, 12); setBalance(S.balance + 300); setTimeout(viewWallet, 1500); });
  $('#reset').addEventListener('click', () => {
    const p = openSheet(`<h2>Reset everything?</h2><p class="lead">Your card, Dew, bets, trees and rewards in this browser will be gone.</p><div class="row"><button class="btn dark" id="doReset">Reset demo</button><button class="btn ghost" data-close>Keep it</button></div>`);
    $('#doReset', p).addEventListener('click', () => { try { localStorage.removeItem(KEY); sessionStorage.clear(); } catch (e) { /* ignore */ } location.hash = 'home'; location.reload(); });
  });
}
function betRow(b) {
  const t = tree(b.treeId); if (!t) return '';
  const br = t.branches.find(x => x.id === b.branchId);
  const st = b.status === 'open' ? `<span class="num">est ${fmt(b.amount * mult(t, br))}</span>` : b.status === 'won' ? `<span class="st won num">+${fmt(b.payout)}</span>` : b.status === 'refund' ? `<span class="st">Refunded</span>` : `<span class="st lost num">−${fmt(b.amount)}</span>`;
  return `<a class="betrow" href="#tree-${t.id}"><span><b class="num">${fmt(b.amount)}</b> on ${esc(br?.label)}<br><span class="fine">${esc(t.title)}</span></span>${st}</a>`;
}
const perks = () => `<ul class="perks">
  <li>${DEW()}1,000 Dew loaded the moment it prints</li>
  <li>${stickerSVG('star')}Sixteen die-cut stickers to stick anywhere</li>
  <li>${stickerSVG('sparkle')}A CVV you choose, engraved as you type</li>
  <li>${stickerSVG('leaf')}No account, no email, nothing real. It lives in this browser.</li></ul>`;

/* ================= onboarding: get started → card ================= */
function openOnboarding() {
  if (S.card) { location.hash = 'wallet'; return; }
  const name0 = '';
  const p = openSheet(`<div class="dots" id="obdots"><i class="on"></i><i></i><i></i><i></i></div><div id="ob"></div>`);
  const dots = n => $$('#obdots i', p).forEach((d, i) => d.classList.toggle('on', i === n));
  const ob = $('#ob', p);
  ob.innerHTML = `<h2>Get your Canopy card</h2><p class="lead">A play-money card that holds Dew. No sign-up: we just need a name to print on it.</p>
    <label class="f">Name on card<input class="in" id="ob-name" maxlength="22" placeholder="Maya Collins" value="${esc(name0)}" autocomplete="off"></label>
    ${perks()}
    <button class="btn block" id="obGo">Print my card</button>`;
  $('#ob-name', p).focus();
  const go = () => {
    const name = $('#ob-name', p).value.trim() || 'Guest grower';
    const card = newCard(name);
    dots(1);
    sheetLock = true;
    ob.innerHTML = `<h2>Printing…</h2><p class="lead">Fresh from the press. Careful, it's warm.</p>
      <div class="slot"><div class="print shimmer">${cardHTML(card, { balance: 0, still: true })}</div></div>
      <p class="fine" id="obNum" style="text-align:center;margin-top:14px">Loading Dew…</p>`;
    const n = $('#obNum', p);
    setTimeout(() => { countUp(n, 0, 1000, 900); setTimeout(() => { n.textContent = '1,000 Dew loaded'; const b = $('.cbal', ob); if (b) b.innerHTML = '<small>Dew</small>1,000'; }, 950); }, reduce ? 0 : 1300);
    setTimeout(() => {
      sheetLock = false;
      ob.insertAdjacentHTML('beforeend', `<div class="row" style="margin-top:18px"><button class="btn" id="obCustom">Customize it</button><button class="btn ghost" id="obSkip">Skip for now</button></div>`);
      $('#obCustom', p).addEventListener('click', () => toStudio(card));
      $('#obSkip', p).addEventListener('click', () => { card.cvv = String(Math.floor(Math.random() * 1000)).padStart(3, '0'); issue(card); });
    }, reduce ? 50 : 2400);
  };
  $('#obGo', p).addEventListener('click', go);
  $('#ob-name', p).addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  function toStudio(card) {
    dots(2);
    p.classList.add('wide');
    mountStudio(ob, card, { title: 'Make it yours', doneLabel: 'Finish card', onDone: c => issue(c) });
  }
  function issue(card) {
    dots(3);
    p.classList.remove('wide');
    S.card = card;
    if (!S.balance) S.balance = 0;
    save();
    ob.innerHTML = `<h2>You're in</h2><p class="lead">Your card is ready with 1,000 Dew. Go back a branch, or plant a tree of your own.</p>
      <div style="margin:6px 0 18px">${cardHTML(card, { balance: 1000 })}</div>
      <div class="row"><a class="btn" href="#forest" data-close>Explore the forest</a><a class="btn ghost" href="#plant" data-close>Plant a tree</a></div>`;
    bindTilt($('.cardwrap', ob));
    shownBal = 0;
    navRight();
    setBalance(1000);
    const r = $('.ccard', ob).getBoundingClientRect();
    confetti(r.left + r.width / 2, r.top + r.height / 3, 120);
    if (current.view === 'home' || current.view === 'wallet' || current.view === 'harvest') setTimeout(() => ({ home: viewHome, wallet: viewWallet, harvest: viewHarvest })[current.view](), 30);
  }
}
function openStudio() {
  const d = JSON.parse(JSON.stringify(S.card));
  const p = openSheet('<div id="stHost"></div>', { wide: true });
  mountStudio($('#stHost', p), d, {
    title: 'Customize your card', doneLabel: 'Save card',
    onDone: c => { S.card = c; save(); closeSheet(); viewWallet(); toast('Card saved', 'Looking sharp.'); },
  });
}

/* ================= crowd simulation ================= */
function simStep() {
  const open = S.trees.filter(isOpen);
  if (!open.length) { respawn(); return; }
  const weights = open.map(t => (t.mine ? 3 : 1) * (t.closesAt - now() < HR ? 2 : 1));
  let r = Math.random() * weights.reduce((a, b) => a + b, 0), t = open[0];
  for (let i = 0; i < open.length; i++) { r -= weights[i]; if (r <= 0) { t = open[i]; break; } }
  const sh = shares(t);
  const wts = sh.map(v => .35 + v + Math.random() * .6);
  let q = Math.random() * wts.reduce((a, b) => a + b, 0), bi = 0;
  for (let i = 0; i < wts.length; i++) { q -= wts[i]; if (q <= 0) { bi = i; break; } }
  const b = t.branches[bi];
  const amt = Math.round(8 + Math.random() ** 2.2 * 260);
  b.pool += amt;
  pushHist(t);
  const a = { who: pick(CROWD), amt, label: b.label, treeId: t.id, at: now() };
  S.activity.unshift(a);
  S.activity.length = Math.min(S.activity.length, 40);
  save();
  patchTree(t);
  const feed = $('#feed');
  if (feed) {
    feed.insertAdjacentHTML('afterbegin', feedItem(a, true));
    while (feed.children.length > 6) feed.lastElementChild.remove();
  }
}
function tick() {
  $$('[data-left]').forEach(n => { const t = tree(n.dataset.left); if (t) n.textContent = left(t); });
  for (const t of S.trees) {
    if (t.status === 'open' && t.closesAt <= now()) {
      if (t.mine) {
        if (!t.notified) { t.notified = true; save(); toast('Your tree closed', `Pick the winner of "${t.title}"`, stickerSVG('sun')); if (current.view === 'tree' && current.id === t.id) drawSlip(t, true); }
      } else {
        const sh = shares(t).map(v => v + Math.random() * .25);
        const wi = sh.indexOf(Math.max(...sh));
        resolveTree(t, t.branches[wi].id, true);
      }
    }
  }
}

/* ================= glass highlight follows the pointer ================= */
document.addEventListener('pointermove', e => {
  const g = e.target.closest?.('.glass');
  if (!g) return;
  const r = g.getBoundingClientRect();
  g.style.setProperty('--mx', e.clientX - r.left + 'px');
  g.style.setProperty('--my', e.clientY - r.top + 'px');
}, { passive: true });

/* ================= boot ================= */
S = load();
shownBal = S.balance;
forestUI.q = '';
if (!S.activity.length) for (let i = 0; i < 6; i++) { const t = pick(S.trees.filter(isOpen)); if (!t) break; const b = pick(t.branches); S.activity.push({ who: pick(CROWD), amt: Math.round(rnd(20, 240)), label: b.label, treeId: t.id, at: now() - i * 40e3 }); }
applySky();
navRight();
route();
tick();
setInterval(tick, 1000);
(function loopSim() { setTimeout(() => { if (!document.hidden) simStep(); loopSim(); }, rnd(1800, 3600)); })();
respawn();
}
