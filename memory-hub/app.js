/* Memory Hub — app logic
   Storage: Supabase (auth, a private "moments" table, a private "moments" photo bucket).
   Without keys in config.js the site still opens a sample board (nothing saved). */
(() => {
'use strict';

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const parseD = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const fmtD = s => { const d = parseD(s); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`; };
const monthYear = s => { const d = parseD(s); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const ratio = m => Math.min(1.8, Math.max(0.6, (m.height || 1) / (m.width || 1)));
const sortDesc = (a, b) => String(b.taken_on).localeCompare(String(a.taken_on)) || String(b.created_at || '').localeCompare(String(a.created_at || ''));

/* ---------- config ---------- */
const CFG = window.MB_CONFIG || {};
const READY = !!(CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase && window.supabase.createClient);
const sb = READY ? window.supabase.createClient(CFG.supabaseUrl.trim(), CFG.supabaseAnonKey.trim()) : null;
const BUCKET = 'moments';

const CATS = {
  cute:     {name:'Cute',     dot:'#ff6f9c', deco:'sticker',  title:'Cute little things',   tag:'Soft, silly and sweet: the moments that made you smile.'},
  travel:   {name:'Travel',   dot:'#a07a4c', deco:'polaroid', title:'Places I’ve been',      tag:'Roads, windows, skies, and the stories in between.'},
  friends:  {name:'Friends',  dot:'#ff5a36', deco:'tape',     title:'My people',             tag:'Inside jokes, late nights and very loud laughs.'},
  family:   {name:'Family',   dot:'#4f7a5f', deco:'soft',     title:'Home & heart',          tag:'The ones who were there from the very first page.'},
  food:     {name:'Food',     dot:'#d2643a', deco:'soft',     title:'Good food, good mood',  tag:'Every plate, cup and slice worth remembering.'},
  everyday: {name:'Everyday', dot:'#3f5b74', deco:'none',     title:'Ordinary, golden',      tag:'Quiet days that turned out to matter.'}
};
const TPLS = {
  blush:     {name:'Blush',     desc:'Soft pink, elegant serif',     deco:'soft',  sw:['#fbf1ee','#fff','#c85a74','#2d1f22']},
  linen:     {name:'Linen',     desc:'Clean white, pure Pinterest',   deco:'none',  sw:['#ffffff','#f2f1ef','#b23a2b','#151515']},
  scrapbook: {name:'Scrapbook', desc:'Paper, tape and handwriting',   deco:'tape',  sw:['#efe7d8','#fffdf6','#b3542f','#2a241b']},
  film:      {name:'Film',      desc:'Warm, dark, analog frames',     deco:'film',  sw:['#17130f','#0d0b09','#e0a95e','#f1e8da']},
  noir:      {name:'Noir',      desc:'Quiet black with a rose glow',  deco:'none',  sw:['#0f0f10','#1b1b1d','#e2b9ad','#f3efe9']}
};

let jMode = (() => { try { return localStorage.getItem('mh-journey') === 'grid' ? 'grid' : 'story'; } catch (e) { return 'story'; } })();
const state = { user:null, name:'', tpl:'blush', moments:[], urls:{}, view:'board', mood:'all', q:'', demo:false, loading:false };

/* ---------- sample art (demo + sign-in collage) ---------- */
const PAL = {
  cute:['#ffd6e4','#ffb3c9','#fff3b0','#ff9cbc','#ff7aa2'], travel:['#f6d8a8','#e8a86b','#fff1c9','#8a9a7b','#5b6e5a'],
  friends:['#ffe39a','#ffb36b','#ffffff','#ff7a59','#e0533a'], family:['#e3ecd9','#c8d8bd','#fff8e1','#8fb59a','#5f8a6c'],
  food:['#ffd9c2','#f2a983','#fff0e0','#d97a4f','#b45732'], everyday:['#dfe7ee','#b9c8d6','#ffffff','#8ea3b6','#5e768c']
};
function art(cat, seed, w, h) {
  const p = PAL[cat] || PAL.everyday; let s = seed * 9301 + 49297;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const hill = (base, amp, col) => {
    let d = `M0 ${h}`; for (let x = 0; x <= w; x += w / 8) d += ` L${x.toFixed(1)} ${(base + Math.sin(x / w * 6 + r() * 3) * amp).toFixed(1)}`;
    return `<path d="${d} L${w} ${h}Z" fill="${col}"/>`;
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p[0]}"/><stop offset="1" stop-color="${p[1]}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><circle cx="${(w * (.25 + r() * .5)).toFixed(0)}" cy="${(h * (.22 + r() * .18)).toFixed(0)}" r="${(w * (.1 + r() * .08)).toFixed(0)}" fill="${p[2]}" opacity=".95"/>${hill(h * .62, h * .05, p[3])}${hill(h * .76, h * .04, p[4])}</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
const SAMPLES = [
  ['cute','Strawberry milk date','Pink straws and the softest afternoon.','Kochi','2026-11-22',3,4],
  ['travel','Munnar in the mist','We drove up before sunrise and the whole valley was a cloud. The tea bushes looked like they were breathing. I wanted to stay in that one bend of the road forever.','Munnar','2026-10-12',4,5],
  ['friends','Beach day with the girls','Sand in everything. Zero regrets.','Cherai Beach','2026-10-02',1,1],
  ['food','First proper latte art','It was supposed to be a heart. It is a potato.','Home','2026-09-18',4,5],
  ['family','Sunday lunch at home','Everyone talking at once, the best kind of noise.','Alappuzha','2026-09-07',4,3],
  ['travel','Varkala cliff sunset','Orange sky, salty air, and a chai that tasted like gold. Some places feel like they were waiting for you to arrive.','Varkala','2026-08-15',2,3],
  ['everyday','Rainy window','The monsoon finally showed up.','','2026-07-04',3,4],
  ['cute','Kitten nap','Found her asleep in the laundry basket again.','','2026-06-21',1,1],
  ['friends','Birthday chaos','Cake on the ceiling. Do not ask.','','2026-05-30',4,5],
  ['family','Grandma’s garden','Jasmine everywhere. She knows every plant by name.','Kottayam','2026-04-19',3,4],
  ['food','Kerala sadya','Twenty-six dishes on one banana leaf.','','2026-04-14',16,9],
  ['travel','Fort Kochi walk','Fishing nets, old doors and the best street art. Every lane had a story painted on its walls, and we read every one of them.','Fort Kochi','2026-02-08',9,16],
  ['everyday','Books & chai','Saturday plans: none. Perfect.','','2026-01-11',4,5],
  ['cute','Paper cranes','Folded a hundred for a wish.','','2025-12-24',1,1]
];
const SAMPLE_VIDEO = { category:'travel', title:'Varkala, the sun going down', note:'Nobody said a word for ten minutes. The waves did all the talking, and the sky kept changing colour like it couldn’t decide which one it liked best.', place:'Varkala', taken_on:'2026-08-16' };
function samples() {
  const list = SAMPLES.map(([c, t, n, pl, d, w, h], i) => ({ id:'s' + i, category:c, title:t, note:n, place:pl, taken_on:d, width:w * 100, height:h * 100, media_type:'image', image_path:'sample/' + i, created_at:'2026-01-01T00:00:0' + (i % 10), _url:art(c, i + 3, w * 100, h * 100) }));
  const mp4 = document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"');
  list.push({ id:'sv', ...SAMPLE_VIDEO, width:540, height:960, duration:6, media_type:'video', image_path:'sample/v', video_path:'sample/v.mp4', created_at:'2026-01-01T00:00:10', _url:'samples/poster.jpg', _vurl: mp4 ? 'samples/clip.mp4' : 'samples/clip.webm' });
  return list.sort(sortDesc);
}

/* ---------- small UI bits ---------- */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
const src = m => m._url || state.urls[m.image_path] || '';
const isVid = m => m.media_type === 'video' && !!(m.video_path || m._vurl);
const vsrc = m => m._vurl || state.urls[m.video_path] || '';
const clock = s => { s = Math.round(s || 0); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
const mediaPaths = list => list.flatMap(m => [m.image_path, m.video_path].filter(Boolean));
/* videos play (muted) only while they're on screen */
const vidIO = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
  const v = e.target;
  if (e.isIntersecting && e.intersectionRatio >= .5 && !document.querySelector('dialog[open]')) {
    if (!v.getAttribute('src') && v.dataset.src) v.src = v.dataset.src;
    v.muted = true; const p = v.play(); if (p) p.catch(() => {});
  } else if (!v.paused) v.pause();
}), { threshold:[0, .5, 1] }) : null;
function wireVideos() {
  if (!vidIO) return; vidIO.disconnect();
  document.querySelectorAll('video[data-auto]').forEach(v => { v.muted = true; if (v.closest('[hidden]')) { v.pause(); return; } vidIO.observe(v); });
}
function pauseAll() { document.querySelectorAll('video[data-auto], #stWin video').forEach(v => v.pause()); }
function markLoaded(root) { requestAnimationFrame(() => root.querySelectorAll('img').forEach(i => { if (i.complete && i.naturalWidth) i.classList.add('in'); })); }
document.addEventListener('load', e => { if (e.target.tagName === 'IMG') e.target.classList.add('in'); }, true);
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.classList.add('in'); }, true);
const firstName = () => (state.name || '').trim().split(/\s+/)[0];

/* ---------- look: template + section mood ---------- */
function applyLook(tplOverride) {
  const b = document.body, tpl = tplOverride || state.tpl;
  const mood = $('#app').hidden ? 'all' : state.view === 'board' ? state.mood : (state.view === 'journey' && jMode === 'story' && CATS[state.storyMood]) ? state.storyMood : 'all';
  b.dataset.tpl = tpl; b.dataset.mood = mood;
  b.dataset.deco = mood !== 'all' ? CATS[mood].deco : (TPLS[tpl] || TPLS.blush).deco;
  requestAnimationFrame(() => { const c = getComputedStyle(b).getPropertyValue('--bg').trim(); if (c) document.querySelector('meta[name=theme-color]').content = c; });
}

/* ---------- auth screen ---------- */
let authMode = 'in', artBuilt = false;
function buildAuthArt() {
  if (artBuilt) return; artBuilt = true;
  const s = samples(), cols = [[], [], [], []];
  s.forEach((m, i) => cols[i % 4].push(`<img src="${m._url}" alt="" style="aspect-ratio:${m.width}/${m.height}">`));
  $('#authArt').innerHTML = cols.map(c => `<div class="col">${c.join('')}${c.join('')}</div>`).join('');
}
function showAuth() {
  $('#app').hidden = true; $('#auth').hidden = false;
  $('#setupNote').hidden = READY; state.view = 'board';
  buildAuthArt(); state.tpl = 'blush'; applyLook();
}
function setAuthMode(m) {
  authMode = m;
  document.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-selected', b.dataset.mode === m));
  $('#nameField').hidden = m !== 'up';
  $('#aPass').autocomplete = m === 'up' ? 'new-password' : 'current-password';
  $('#aGo').textContent = m === 'up' ? 'Create my board' : 'Sign in';
  $('#aForgot').hidden = m === 'up'; $('#aMsg').textContent = '';
}
document.querySelector('#authForm .seg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setAuthMode(b.dataset.mode); });
$('#authForm').addEventListener('submit', async e => {
  e.preventDefault();
  const msg = t => { $('#aMsg').textContent = t; };
  if (!READY) return msg('Sign-up opens once the site is connected. Try the sample board below for now.');
  const email = $('#aEmail').value.trim(), password = $('#aPass').value, name = $('#aName').value.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) return msg('Please enter a valid email.');
  if (password.length < 6) return msg('Your password needs at least 6 characters.');
  if (authMode === 'up' && !name) return msg('Tell your board what to call you.');
  const go = $('#aGo'); go.disabled = true; msg(authMode === 'up' ? 'Creating your board…' : 'Signing you in…');
  try {
    if (authMode === 'up') {
      const { data, error } = await sb.auth.signUp({ email, password, options:{ data:{ name, template:'blush' }, emailRedirectTo: location.origin + location.pathname } });
      if (error) throw error;
      if (!data.session) { setAuthMode('in'); msg('Almost there! Open the confirmation link we emailed you, then sign in.'); }
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch (err) {
    const t = String(err.message || err);
    msg(/invalid login/i.test(t) ? 'That email and password don’t match.' : /not confirmed/i.test(t) ? 'Please confirm your email first (check your inbox).' : /already registered/i.test(t) ? 'That email already has a board. Sign in instead.' : t);
  } finally { go.disabled = false; }
});
$('#aForgot').addEventListener('click', async () => {
  const email = $('#aEmail').value.trim(), msg = t => { $('#aMsg').textContent = t; };
  if (!READY) return msg('Sign-in opens once the site is connected.');
  if (!/^\S+@\S+\.\S+$/.test(email)) return msg('Type your email above first, then tap “Forgot password?” again.');
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  msg(error ? String(error.message) : 'Check your inbox for a link to set a new password.');
});
$('#demoBtn').addEventListener('click', () => {
  state.demo = true; state.user = { id:'demo', email:'' }; state.name = ''; state.tpl = 'blush';
  state.moments = samples(); enterApp();
});
$('#exitDemo').addEventListener('click', exitDemo);
function exitDemo() { state.demo = false; state.user = null; state.moments = []; currentUid = null; location.hash = ''; showAuth(); }

/* ---------- session ---------- */
let currentUid = null;
function handleSession(session) {
  if (state.demo || state.share || shareTokenInUrl()) return;
  const u = session?.user || null;
  if (u && u.id === currentUid) { state.user = u; return; }
  currentUid = u?.id || null;
  if (u) {
    state.user = u; state.name = u.user_metadata?.name || u.email.split('@')[0];
    state.tpl = TPLS[u.user_metadata?.template] ? u.user_metadata.template : 'blush';
    state.moments = []; state.urls = {}; enterApp(); load();
  } else { state.user = null; state.moments = []; state.urls = {}; signedAt = 0; showAuth(); }
}
if (shareTokenInUrl()) setTimeout(() => openSharedLink(shareTokenInUrl()), 0);
window.addEventListener('hashchange', () => { const t = shareTokenInUrl(); if (t && !(state.share && state.share.token === t)) openSharedLink(t); });
if (sb) {
  sb.auth.onAuthStateChange((ev, session) => {
    setTimeout(() => { if (ev === 'PASSWORD_RECOVERY') $('#pw').showModal(); handleSession(session); }, 0);
  });
} else { showAuth(); }
/* ?demo in the link (used by the portfolio) opens the sample board straight away, no account needed. */
if (new URLSearchParams(location.search).has('demo') && !shareTokenInUrl()) setTimeout(() => $('#demoBtn').click(), 0);

$('#pwForm').addEventListener('submit', async e => {
  e.preventDefault();
  const p = $('#pwNew').value; if (p.length < 6) { $('#pwMsg').textContent = 'At least 6 characters, please.'; return; }
  const { error } = await sb.auth.updateUser({ password: p });
  if (error) { $('#pwMsg').textContent = String(error.message); return; }
  $('#pw').close(); toast('Password updated');
});

function enterApp() {
  $('#auth').hidden = true; $('#app').hidden = false;
  $('#demoBar').hidden = !state.demo;
  $('#meBtn').textContent = (firstName()[0] || '♡').toUpperCase();
  route();
}

async function load() {
  state.loading = true; render();
  try {
    const { data, error } = await sb.from('moments').select('*').order('taken_on', { ascending:false }).order('created_at', { ascending:false });
    if (error) throw error;
    state.moments = data || [];
    await signAll(mediaPaths(state.moments), true);
  } catch (err) { console.error(err); toast('Couldn’t load your moments. Check your connection.'); }
  state.loading = false; render();
  setTimeout(repairCovers, 2500);
}
/* Photos live in a private bucket. The page only ever gets short-lived links
   (1 hour), made for the signed-in owner; they're refreshed before they expire. */
const LINK_TTL = 60 * 60; let signedAt = 0;
/* videos saved with a placeholder cover (duration empty) get a real cover the next time the owner opens the board */
let repairing = false; const repairTried = new Set();
async function repairCovers() {
  if (repairing || !sb || state.demo || state.share || !state.user) return;
  const todo = state.moments.filter(m => m.media_type === 'video' && m.video_path && m.duration == null && !repairTried.has(m.id));
  if (!todo.length) return;
  repairing = true; let fixed = 0;
  for (const m of todo) {
    repairTried.add(m.id);
    if (document.hidden || state.share) break;
    try {
      const info = await grabFrame(vsrc(m), true);
      const up = await sb.storage.from(BUCKET).upload(m.image_path, info.poster, { contentType:'image/jpeg', upsert:true, cacheControl:'3600' });
      if (up.error) throw up.error;
      const patch = { width:info.w, height:info.h, duration:Math.round(info.duration * 10) / 10 || 0.1 };
      const { error } = await sb.from('moments').update(patch).eq('id', m.id); if (error) throw error;
      Object.assign(m, patch); state.urls[m.image_path] = URL.createObjectURL(info.poster); fixed++;
    } catch (e) { console.warn('cover repair skipped', e); }
  }
  repairing = false;
  if (fixed) { render(); toast(`Fixed the cover picture on ${plural(fixed, 'video')}`); }
}
async function signAll(paths, fresh) {
  paths = [...new Set(paths)].filter(p => fresh || !state.urls[p]);
  for (let i = 0; i < paths.length; i += 100) {
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(paths.slice(i, i + 100), LINK_TTL);
    if (!error && data) data.forEach(d => { if (d.signedUrl) state.urls[d.path] = d.signedUrl; });
  }
  if (fresh || !signedAt) signedAt = Date.now();
}
async function refreshLinks() {
  if (!sb || state.demo || !state.user || !state.moments.length) return;
  if (Date.now() - signedAt < (LINK_TTL - 600) * 1000) return;
  await signAll(mediaPaths(state.moments), true); render();
}
setInterval(refreshLinks, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshLinks(); });

/* ---------- routing ---------- */
function route() {
  if (state.share) { state.view = 'journey'; render(); return; }
  const h = decodeURIComponent(location.hash.slice(1));
  if (/[=&]/.test(h)) return render();            // Supabase auth tokens in the URL
  if (CATS[h]) { state.view = 'board'; state.mood = h; }
  else if (h === 'journey' || h === 'magazine') state.view = h;
  else { state.view = 'board'; state.mood = 'all'; }
  render(); window.scrollTo({ top:0 });
}
window.addEventListener('hashchange', () => { if (!$('#app').hidden) route(); });

/* ---------- render ---------- */
function render() {
  if ($('#app').hidden) return;
  applyLook();
  for (const v of ['board','journey','magazine']) $('#v-' + v).hidden = state.view !== v;
  document.querySelectorAll('[data-v]').forEach(a => { if (a.dataset.v === state.view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (state.view !== 'journey') stopStory();
  if (state.view === 'board') renderBoard();
  else if (state.view === 'journey') renderJourney();
  else renderMag();
  wireVideos();
}

function visible() {
  let a = state.moments;
  if (state.mood !== 'all') a = a.filter(m => m.category === state.mood);
  const q = state.q.trim().toLowerCase();
  if (q) a = a.filter(m => [m.title, m.note, m.place, CATS[m.category]?.name].join(' ').toLowerCase().includes(q));
  return a;
}

let lastMood = null;
function renderBoard() {
  const list = visible(), all = state.moments, mood = state.mood;
  const places = new Set(all.map(m => m.place.trim().toLowerCase()).filter(Boolean)).size;
  if (mood === 'all') {
    $('#bKick').textContent = state.demo ? 'Sample board' : 'Your board';
    $('#bTitle').textContent = firstName() ? `${firstName()}’s moments` : 'My moments';
    const oldest = all.length ? all[all.length - 1].taken_on : null;
    $('#bSub').textContent = all.length ? `${plural(all.length, 'moment')} kept${places ? ` · ${plural(places, 'place')}` : ''} · since ${monthYear(oldest)}` : 'Your board is waiting for its first moment.';
  } else {
    const c = CATS[mood], n = all.filter(m => m.category === mood).length;
    $('#bKick').textContent = c.name; $('#bTitle').textContent = c.title;
    $('#bSub').textContent = `${c.tag} ${n ? '· ' + plural(n, 'moment') : ''}`;
  }
  renderRemind();
  if (lastMood !== mood) { const v = $('#v-board'); v.classList.remove('swap'); void v.offsetWidth; v.classList.add('swap'); lastMood = mood; }
  const count = k => all.filter(m => m.category === k).length;
  $('#chips').innerHTML = `<button class="chip" role="tab" data-c="board" aria-selected="${mood === 'all'}">All <b>${all.length}</b></button>` +
    Object.entries(CATS).map(([k, c]) => `<button class="chip" role="tab" data-c="${k}" aria-selected="${mood === k}" style="--dot:${c.dot}"><i></i>${c.name} <b>${count(k)}</b></button>`).join('');
  const act = $('#chips [aria-selected=true]'); if (act) act.scrollIntoView({ block:'nearest', inline:'center' });

  const grid = $('#grid'), empty = $('#bEmpty');
  if (state.loading) { empty.hidden = true; return skeleton(grid); }
  if (!list.length) {
    grid.innerHTML = ''; lastList = []; empty.hidden = false;
    const c = CATS[mood];
    empty.innerHTML = `${emptyArt()}<h2>${state.q ? 'Nothing matches that' : mood === 'all' ? 'Your first pin goes here' : `No ${c.name.toLowerCase()} moments yet`}</h2><p>${state.q ? 'Try another word, or clear the search.' : mood === 'all' ? 'Add a photo, give it a little title, and your board starts to grow.' : 'When you add one, pick “' + c.name + '” and it lands here in this section’s style.'}</p>${state.q ? '' : '<button class="btn" type="button" data-add>Add a moment</button>'}`;
    return;
  }
  empty.hidden = true; layout(list);
}

/* masonry: each pin goes into the shortest column */
let lastList = [], lastCols = 0;
const colsFor = w => w < 540 ? 2 : w < 900 ? 3 : w < 1260 ? 4 : 5;
function layout(list) {
  const grid = $('#grid'); lastList = list;
  const n = colsFor(grid.clientWidth || window.innerWidth); lastCols = n;
  const cols = Array.from({ length:n }, () => ({ h:0, html:[] }));
  const showCat = state.mood === 'all';
  list.forEach((m, i) => { const c = cols.reduce((a, b) => b.h < a.h - 0.01 ? b : a); c.html.push(pinHTML(m, i, showCat)); c.h += ratio(m) + 0.28; });
  grid.innerHTML = cols.map(c => `<div class="col">${c.html.join('')}</div>`).join('');
  markLoaded(grid); wireVideos();
}
new ResizeObserver(() => { const g = $('#grid'); if (lastList.length && colsFor(g.clientWidth) !== lastCols && !$('#v-board').hidden) layout(lastList); }).observe($('#grid'));

function pinHTML(m, i, showCat) {
  const c = CATS[m.category] || CATS.everyday;
  const meta = `${m.place ? `<span>${esc(m.place)}</span><span>·</span>` : ''}<span>${fmtD(m.taken_on)}</span>`;
  return `<article class="pin" data-id="${esc(m.id)}" tabindex="0" role="button" aria-label="${esc(m.title || 'Moment')}, ${fmtD(m.taken_on)}" style="--i:${i % 12}">
<div class="ph" style="aspect-ratio:1/${ratio(m).toFixed(3)}">${isVid(m) ? `<video data-auto data-src="${esc(vsrc(m))}" poster="${esc(src(m))}" muted loop playsinline preload="none" aria-label="${esc(m.title || 'Video')}"></video><span class="vbadge"><svg class="ic"><use href="#i-play"/></svg>${m.duration ? clock(m.duration) : ''}</span>` : `<img src="${esc(src(m))}" alt="${esc(m.title)}" loading="lazy" decoding="async">`}${showCat ? `<div class="over"><span class="tag" style="--dot:${c.dot}">${c.name}</span></div>` : ''}</div>
<div class="cap">${m.title ? `<h3>${esc(m.title)}</h3>` : ''}<p>${meta}</p></div></article>`;
}
function skeleton(grid) {
  lastList = []; const n = colsFor(grid.clientWidth || innerWidth), hs = [1.3, .9, 1.1, 1.5, .8, 1.2, 1, 1.4];
  grid.innerHTML = Array.from({ length:n }, (_, c) => `<div class="col">${[0,1,2].map(r => `<div class="ph sk" style="aspect-ratio:1/${hs[(c * 3 + r) % 8]}"></div>`).join('')}</div>`).join('');
}
function emptyArt() {
  return `<svg class="art" viewBox="0 0 320 200" aria-hidden="true"><g transform="rotate(-8 90 110)"><rect x="40" y="40" width="100" height="130" rx="14" fill="var(--card)" stroke="var(--line)" stroke-width="2"/><rect x="50" y="50" width="80" height="84" rx="8" fill="var(--bg2)"/></g><g transform="rotate(7 230 100)"><rect x="180" y="30" width="100" height="130" rx="14" fill="var(--card)" stroke="var(--line)" stroke-width="2"/><rect x="190" y="40" width="80" height="84" rx="8" fill="var(--bg2)"/></g><rect x="110" y="24" width="100" height="140" rx="16" fill="var(--card)" stroke="var(--acc)" stroke-width="2.5" stroke-dasharray="7 7"/><circle cx="160" cy="94" r="22" fill="var(--acc)"/><path d="M160 83v22M149 94h22" stroke="var(--acc-ink)" stroke-width="3.5" stroke-linecap="round"/></svg>`;
}

/* ---------- journey ---------- */
document.querySelector('.jseg').addEventListener('click', e => {
  const b = e.target.closest('[data-j]'); if (!b || b.dataset.j === jMode) return;
  jMode = b.dataset.j; try { localStorage.setItem('mh-journey', jMode); } catch (err) {}
  state.storyMood = null; render();
});
function renderJourney() {
  const asc = [...state.moments].sort((a, b) => sortDesc(b, a)), el = $('#journey');
  document.querySelectorAll('.jseg [data-j]').forEach(b => b.setAttribute('aria-selected', b.dataset.j === jMode));
  const story = (jMode === 'story' || !!state.share) && !state.loading && asc.length > 0;
  $('#shareHero').hidden = !state.share;
  $('#story').hidden = !story; el.hidden = story;
  if (!story) stopStory();
  if (state.loading) { el.innerHTML = '<p class="mut">Gathering your chapters…</p>'; $('#jStats').innerHTML = ''; return; }
  $('#jTitle').textContent = firstName() ? `${firstName()}’s story, chapter by chapter` : 'Every chapter, in order';
  if (!asc.length) { $('#jStats').innerHTML = ''; el.innerHTML = `<div class="empty">${emptyArt()}<h2>The journey starts with one moment</h2><p>Every photo you add becomes part of a chapter, month by month.</p><button class="btn" type="button" data-add>Add a moment</button></div>`; return; }
  const groups = []; asc.forEach(m => { const k = m.taken_on.slice(0, 7); const g = groups[groups.length - 1]; if (g && g.k === k) g.items.push(m); else groups.push({ k, items:[m] }); });
  const places = new Set(asc.map(m => m.place.trim().toLowerCase()).filter(Boolean)).size;
  $('#jStats').innerHTML = [[asc.length, 'moments'], [groups.length, groups.length === 1 ? 'chapter' : 'chapters'], [places, places === 1 ? 'place' : 'places'], [monthYear(asc[0].taken_on).replace(' ', ' ’').replace(/ ’(\d\d)(\d\d)$/, ' ’$2'), 'where it began']]
    .map(([v, l]) => `<div class="stat"><b>${esc(v)}</b><span>${l}</span></div>`).join('');
  if (story) return renderStory(groups);
  el.innerHTML = groups.map((g, gi) => {
    const d = parseD(g.k + '-01'), pl = [...new Set(g.items.map(m => m.place).filter(Boolean))].slice(0, 3);
    return `<section class="ch${gi === groups.length - 1 ? ' now' : ''}"><div class="ch-head"><p class="kick">Chapter ${gi + 1}${gi === groups.length - 1 ? ' · latest' : ''}</p><h2>${MONTHS[d.getMonth()]} <em>${d.getFullYear()}</em></h2><p>${plural(g.items.length, 'moment')}${pl.length ? ' · ' + esc(pl.join(', ')) : ''}</p></div>
<div class="ch-grid">${g.items.map((m, i) => pinHTML(m, i, true)).join('')}</div></section>`;
  }).join('');
  markLoaded(el);
}

/* story: the picture or video holds still while the writing scrolls past it */
let stIO = null, stLayers = new Map(), stActive = null, stList = [];
function stopStory() {
  stIO = null;
  $('#stWin').querySelectorAll('video').forEach(v => v.pause());
}
function renderStory(groups) {
  stopStory(); stList = []; stLayers.clear(); stActive = null; $('#stWin').innerHTML = '';
  const html = [];
  groups.forEach((g, gi) => {
    const d = parseD(g.k + '-01'), pl = [...new Set(g.items.map(m => m.place).filter(Boolean))].slice(0, 3);
    html.push(`<div class="step chap" data-mid="${esc(g.items[0].id)}"><div class="card"><p class="kick">Chapter ${gi + 1}</p><h2>${MONTHS[d.getMonth()]} <em>${d.getFullYear()}</em></h2><p class="mut">${plural(g.items.length, 'moment')}${pl.length ? ' · ' + esc(pl.join(', ')) : ''}</p></div></div>`);
    g.items.forEach(m => {
      stList.push(m); const c = CATS[m.category] || CATS.everyday;
      html.push(`<div class="step" data-mid="${esc(m.id)}"><article class="card">${state.share ? `<p class="kick sk">${esc(kicker(m, state.share.token))}</p>` : ''}<p class="stamp"><span class="tag" style="--dot:${c.dot}">${c.name}</span><span>${fmtD(m.taken_on)}${m.place ? ' · ' + esc(m.place) : ''}</span></p>${m.title ? `<h3>${esc(m.title)}</h3>` : ''}${m.note ? `<p class="words">${esc(m.note)}</p>` : ''}${isVid(m) ? '<p class="vnote">Tap the video to watch it with sound.</p>' : ''}</article></div>`);
    });
  });
  html.push(state.share
    ? `<div class="step end"><div class="card"><p class="kick">The end, for now</p><h2>${esc(state.share.outro || 'To be continued…')}</h2>${state.share.from ? `<p class="words">With love, ${esc(state.share.from)}</p>` : ''}${state.share.preview ? '<button class="btn" type="button" id="endBack">Back to my board</button>' : '<a class="btn" href="./">Make your own Memory Hub</a>'}</div></div>`
    : `<div class="step end"><div class="card"><p class="kick">To be continued</p><h2>…and the journey goes on.</h2><button class="btn" type="button" data-add>Add the next moment</button></div></div>`);
  $('#steps').innerHTML = html.join('');
  stCards = [...document.querySelectorAll('#steps .card')];
  stIO = true; pickStep();
}
/* the card closest to the reading line (middle on wide screens, lower part on phones,
   where cards sit at the bottom) decides which picture is on the stage */
let stCards = [], stRaf = 0;
function pickStep() {
  stRaf = 0; if (!stIO || !stCards.length) return;
  const vh = innerHeight, line = vh * (matchMedia('(max-width: 899px)').matches ? .66 : .5);
  let best = null, bestD = Infinity;
  for (const c of stCards) {
    const r = c.getBoundingClientRect(); if (r.bottom < 40 || r.top > vh - 40) continue;
    const d = r.top > line ? r.top - line : r.bottom < line ? line - r.bottom : 0;
    if (d < bestD) { bestD = d; best = c; }
  }
  if (!best) best = stCards.find(c => c.getBoundingClientRect().top > 0) || stCards[stCards.length - 1];
  activateStep(best.closest('.step'));
}
const onStoryScroll = () => { if (stIO && !stRaf) stRaf = requestAnimationFrame(pickStep); };
addEventListener('scroll', onStoryScroll, { passive:true });
addEventListener('resize', onStoryScroll);
function activateStep(stepEl) {
  document.querySelectorAll('#steps .step.on').forEach(s => s.classList.remove('on'));
  stepEl.classList.add('on');
  const id = stepEl.dataset.mid; if (!id) return;
  const m = state.moments.find(x => x.id === id); if (!m) return;
  const idx = stList.indexOf(m);
  $('#stProg').style.setProperty('--p', ((idx + 1) / Math.max(1, stList.length) * 100).toFixed(1) + '%');
  if (state.storyMood !== m.category) { state.storyMood = m.category; applyLook(); }
  if (stActive === id) return; stActive = id;
  const win = $('#stWin'); let L = stLayers.get(id);
  if (!L) {
    L = document.createElement('figure'); L.className = 'layer';
    L.innerHTML = `<img class="bgblur" src="${esc(src(m))}" alt="">` + (isVid(m)
      ? `<img class="fg" src="${esc(src(m))}" alt=""><video src="${esc(vsrc(m))}" poster="${esc(src(m))}" muted loop playsinline preload="auto"></video>`
      : `<img class="fg" src="${esc(src(m))}" alt="${esc(m.title)}">`);
    win.appendChild(L); stLayers.set(id, L); void L.offsetWidth;
  }
  stLayers.forEach((l, k) => {
    const on = k === id; l.classList.toggle('on', on);
    const v = l.querySelector('video');
    if (v) { if (on && !document.querySelector('dialog[open]')) { v.muted = true; const p = v.play(); if (p) p.catch(() => {}); } else v.pause(); }
  });
  $('#stFrame').dataset.id = id;
  const nx = stList[idx + 1]; if (nx && !isVid(nx)) { const im = new Image(); im.src = src(nx); }
  if (stLayers.size > 8) for (const [k, l] of stLayers) { if (k !== id && stLayers.size > 8) { l.remove(); stLayers.delete(k); } }
}
const openStory = () => { const id = $('#stFrame').dataset.id; if (id) openViewer(id, stList); };
$('#stFrame').addEventListener('click', openStory);
$('#stFrame').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openStory(); } });

/* ---------- magazine ---------- */
(() => { $('#mCat').innerHTML = `<option value="all">All moments</option>` + Object.entries(CATS).map(([k, c]) => `<option value="${k}">${c.name}</option>`).join(''); })();
let magTimer;
['#mTitle','#mIssue','#mCat','#mFrom','#mTo'].forEach(s => $(s).addEventListener('input', () => { clearTimeout(magTimer); magTimer = setTimeout(renderMag, 250); }));
function renderMag() {
  const pagesEl = $('#pages');
  if (state.loading) { pagesEl.innerHTML = ''; $('#mInfo').textContent = 'Loading your moments…'; return; }
  const all = [...state.moments].sort((a, b) => sortDesc(b, a));
  if (all.length && !$('#mFrom').value) { $('#mFrom').value = all[0].taken_on; $('#mTo').value = all[all.length - 1].taken_on; }
  if (!$('#mIssue').value) $('#mIssue').placeholder = `Issue 01 · ${MONTHS[new Date().getMonth()]} ${new Date().getFullYear()}`;
  const cat = $('#mCat').value, from = $('#mFrom').value || '0000', to = $('#mTo').value || '9999';
  let list = all.filter(m => (cat === 'all' || m.category === cat) && m.taken_on >= from && m.taken_on <= to);
  const cap = 60, cut = list.length > cap; if (cut) list = list.slice(-cap);
  if (!list.length) { pagesEl.innerHTML = ''; $('#mInfo').textContent = 'No moments match. Widen the dates or pick another section.'; return; }
  const title = esc($('#mTitle').value.trim() || 'Memory Hub'), issue = esc($('#mIssue').value.trim() || $('#mIssue').placeholder);
  const spanTxt = monthYear(list[0].taken_on) === monthYear(list[list.length - 1].taken_on) ? monthYear(list[0].taken_on) : `${monthYear(list[0].taken_on)} to ${monthYear(list[list.length - 1].taken_on)}`;
  const im = m => `<div class="im"><img src="${esc(src(m))}" alt="${esc(m.title)}"></div>`;
  const cp = m => `<p class="cp">${m.title ? `<b>${esc(m.title)}</b> · ` : ''}${m.place ? esc(m.place) + ' · ' : ''}${fmtD(m.taken_on)}</p>`;
  const groups = []; list.forEach(m => { const k = m.taken_on.slice(0, 7); const g = groups[groups.length - 1]; if (g && g.k === k) g.items.push(m); else groups.push({ k, items:[m] }); });

  const chapterPages = [], toc = []; let pageNo = 3;
  groups.forEach((g, gi) => {
    const d = parseD(g.k + '-01'), name = `${MONTHS[d.getMonth()]} ${d.getFullYear()}`, first = g.items[0];
    toc.push({ name, page:pageNo });
    const pl = [...new Set(g.items.map(m => m.place).filter(Boolean))].slice(0, 3);
    chapterPages.push(`<div class="page opener">${im(first)}<div class="tx"><span class="k">Chapter ${gi + 1}</span><h2 class="d">${name}</h2><p>${esc(first.note || `${plural(g.items.length, 'moment')}${pl.length ? ' from ' + pl.join(', ') : ''}.`)}</p>${cp(first)}</div>`); pageNo++;
    const rest = g.items.slice(1), PAT = ['trio','quote','duo','solo']; let k = 0;
    while (rest.length) {
      const t = PAT[k++ % PAT.length];
      if (t === 'trio' && rest.length >= 3) { const s = rest.splice(0, 3); chapterPages.push(`<div class="page trio">${s.map(m => `<figure>${im(m)}${cp(m)}</figure>`).join('')}`); }
      else if (t === 'duo' && rest.length >= 2) { const s = rest.splice(0, 2); chapterPages.push(`<div class="page duo">${s.map(m => `<figure>${im(m)}${cp(m)}</figure>`).join('')}`); }
      else if (t === 'quote' && rest[0].note && rest[0].note.length >= 24) { const m = rest.shift(); const n = m.note.length > 220 ? m.note.slice(0, 217) + '…' : m.note; chapterPages.push(`<div class="page quote"><figure>${im(m)}<blockquote><span class="d">${esc(n)}</span></blockquote><figcaption>${esc(m.title || 'A moment')} · ${fmtD(m.taken_on)}</figcaption></figure>`); }
      else if (t === 'trio' || t === 'duo' || t === 'quote') continue;
      else { const m = rest.shift(); chapterPages.push(`<div class="page solo">${im(m)}<div class="tx"><span class="k">${esc(CATS[m.category]?.name || '')}</span><h3 class="d">${esc(m.title || fmtD(m.taken_on))}</h3><p>${esc(m.note || '')}</p>${m.title ? cp(m) : ''}</div>`); }
      pageNo++;
    }
  });

  const hero = [...list].reverse().find(m => m.height >= m.width) || list[list.length - 1];
  const lines = [...list].reverse().filter(m => m.title && m !== hero).slice(0, 3);
  const cover = `<div class="page cover"><div class="bg">${im(hero)}</div><div class="mast"><span class="d">${title}</span><span class="issue">${issue}</span></div><div class="lines"><span class="k" style="color:#fff">Inside</span>${lines.map(m => `<span class="d">${esc(m.title)}</span>`).join('')}<span>${plural(list.length, 'moment')} · ${spanTxt}</span></div></div>`;
  const introImg = list[Math.floor(list.length / 2)];
  const contents = `<div class="page contents"><h2 class="d">Contents</h2><div class="toc">${toc.map((t, i) => `<div><span class="d">${t.name}</span><i></i><b>${pad(t.page)}</b></div>`).slice(0, 14).join('')}${toc.length > 14 ? `<div><span>and ${toc.length - 14} more chapters</span></div>` : ''}</div><div class="intro">${im(introImg)}<p>These are the moments worth keeping: ${plural(list.length, 'photo')} across ${groups.length === 1 ? 'one chapter' : plural(groups.length, 'chapter')}, ${groups.length === 1 ? 'all from ' + spanTxt : 'from ' + spanTxt}.</p></div>`;
  const back = `<div class="page back"><div><span class="k">The end, for now</span><p class="d">To be continued.</p><p>${title} · ${issue}</p></div>`;
  const all_ = [contents, ...chapterPages, back];
  pagesEl.innerHTML = cover + all_.map((p, i) => `${p}<div class="folio"><span>${title}</span><span>${pad(i + 2)}</span></div></div>`).join('');
  $('#mInfo').textContent = `${plural(all_.length + 1, 'page')} · ${plural(list.length, 'moment')}${cut ? ` (the latest ${cap}; narrow the dates to choose others)` : ''}. Tip: in the print dialog choose “Save as PDF”, A4, and turn on background graphics.`;
  markLoaded(pagesEl);
}
$('#mPrint').addEventListener('click', async () => {
  const imgs = [...document.querySelectorAll('#pages img')];
  if (!imgs.length) return toast('Add some moments first');
  toast('Preparing pages…');
  await Promise.race([Promise.all(imgs.map(i => i.decode ? i.decode().catch(() => {}) : null)), new Promise(r => setTimeout(r, 6000))]);
  window.print();
});

/* ---------- interactions ---------- */
document.addEventListener('click', e => {
  if (e.target.closest('[data-add]')) return openEditor();
  const chip = e.target.closest('#chips .chip');
  if (chip) { location.hash = chip.dataset.c; return; }
  const pin = e.target.closest('.pin[data-id]');
  if (pin) {
    const ctx = state.view === 'journey' ? [...state.moments].sort((a, b) => sortDesc(b, a)) : visible();
    openViewer(pin.dataset.id, ctx);
  }
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.pin[data-id]')) { e.preventDefault(); e.target.click(); } });
$('#q').addEventListener('input', e => { state.q = e.target.value; renderBoard(); });
$('#addTop').addEventListener('click', () => openEditor());
$('#addBottom').addEventListener('click', () => openEditor());

/* ---------- viewer ---------- */
const viewer = $('#viewer'); let vList = [], vIdx = 0;
function openViewer(id, list) { vList = list; vIdx = Math.max(0, list.findIndex(m => m.id === id)); pauseAll(); if (!viewer.open) viewer.showModal(); showV(); }
function showV() {
  const m = vList[vIdx]; if (!m) return viewer.close();
  const c = CATS[m.category] || CATS.everyday;
  const img = $('#vImg'), vid = $('#vVid'); $('#vErr').hidden = true;
  if (isVid(m)) {
    img.hidden = true; vid.hidden = false; vid.poster = src(m); vid.src = vsrc(m); vid.muted = false;
    const p = vid.play(); if (p) p.catch(() => { vid.muted = true; vid.play().catch(() => {}); });
  } else {
    vid.pause(); vid.removeAttribute('src'); vid.load(); vid.hidden = true;
    img.hidden = false; img.src = src(m); img.alt = m.title || '';
  }
  $('#vTitle').textContent = m.title || 'Untitled moment';
  $('#vMeta').textContent = [fmtD(m.taken_on), m.place].filter(Boolean).join(' · ');
  $('#vNote').textContent = m.note || '';
  $('#vCat').textContent = c.name; $('#vCat').style.setProperty('--dot', c.dot);
  $('#vPrev').disabled = vIdx <= 0; $('#vNext').disabled = vIdx >= vList.length - 1;
  $('#vConfirm').hidden = true; $('#vActions').hidden = false;
}
const step = d => { const n = vIdx + d; if (n >= 0 && n < vList.length) { vIdx = n; showV(); } };
$('#vPrev').addEventListener('click', () => step(-1));
$('#vNext').addEventListener('click', () => step(1));
$('#vClose').addEventListener('click', () => viewer.close());
$('#vVid').addEventListener('error', () => { if ($('#vVid').getAttribute('src')) $('#vErr').hidden = false; });
viewer.addEventListener('close', () => {
  const v = $('#vVid'); v.pause(); v.removeAttribute('src'); v.load();
  wireVideos();
  if (state.view === 'journey' && stActive) { const l = stLayers.get(stActive); const sv = l && l.querySelector('video'); if (sv) sv.play().catch(() => {}); }
});
viewer.addEventListener('click', e => { if (e.target === viewer) viewer.close(); });
viewer.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });
let sx = null;
$('#vImgWrap').addEventListener('pointerdown', e => { sx = e.clientX; });
$('#vImgWrap').addEventListener('pointerup', e => { if (sx === null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); });
$('#vEdit').addEventListener('click', () => { const m = vList[vIdx]; viewer.close(); openEditor(m); });
$('#vDel').addEventListener('click', () => { $('#vActions').hidden = true; $('#vConfirm').hidden = false; });
$('#vNo').addEventListener('click', () => { $('#vActions').hidden = false; $('#vConfirm').hidden = true; });
$('#vYes').addEventListener('click', async () => {
  const m = vList[vIdx]; const b = $('#vYes'); b.disabled = true;
  try {
    if (!state.demo) {
      const { error } = await sb.from('moments').delete().eq('id', m.id); if (error) throw error;
      sb.storage.from(BUCKET).remove(mediaPaths([m])).catch(() => {});
    }
    state.moments = state.moments.filter(x => x.id !== m.id); viewer.close(); render(); toast('Moment deleted');
  } catch (err) { console.error(err); toast('Couldn’t delete it. Try again.'); }
  b.disabled = false;
});

/* ---------- add / edit ---------- */
const editor = $('#editor'); let edMode = 'add', edItems = [], edCat = 'everyday', edEditing = null;
function openEditor(m) {
  edItems.forEach(it => it.file && URL.revokeObjectURL(it.url)); edItems = [];
  if (m) {
    edMode = 'edit'; edEditing = m; edCat = m.category; $('#edPlace').value = m.place || '';
    edItems = [{ url:src(m), title:m.title, note:m.note, date:m.taken_on }];
    $('#edTitle').textContent = 'Edit moment'; $('#edSave').textContent = 'Save changes'; $('#drop').hidden = true;
  } else {
    edMode = 'add'; edEditing = null; edCat = state.view === 'board' && state.mood !== 'all' ? state.mood : 'everyday'; $('#edPlace').value = '';
    $('#edTitle').textContent = 'Add moments'; $('#edSave').textContent = 'Save to board'; $('#drop').hidden = false;
  }
  $('#edMsg').textContent = ''; renderItems(); renderEdCats(); editor.showModal();
}
let prepping = false;
async function prepCovers() {
  if (prepping) return; prepping = true;
  for (const it of edItems) {
    if (!it.video || it.ready) continue;
    it.ready = videoInfo(it.file);
    const info = await it.ready;
    if (!edItems.includes(it)) continue;
    it.url = URL.createObjectURL(info.poster); renderItems();
  }
  prepping = false;
  if (edItems.some(it => it.video && !it.ready)) prepCovers();
}
function renderEdCats() {
  $('#edCats').innerHTML = Object.entries(CATS).map(([k, c]) => `<button type="button" class="chip" role="radio" data-k="${k}" aria-checked="${k === edCat}" style="--dot:${c.dot}"><i></i>${c.name}</button>`).join('');
}
$('#edCats').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { edCat = b.dataset.k; renderEdCats(); } });
function renderItems() {
  $('#items').innerHTML = edItems.map((it, i) => `<div class="item"><div class="th">${it.video ? `${it.url ? `<img src="${esc(it.url)}" alt="">` : '<span class="prep">Getting cover…</span>'}<span class="vbadge"><svg class="ic"><use href="#i-play"/></svg>${it.file ? (it.file.size / 1048576).toFixed(0) + ' MB' : ''}</span>` : `<img src="${esc(it.url)}" alt="">`}${edMode === 'add' ? `<button type="button" data-rm="${i}" aria-label="Remove"><svg class="ic"><use href="#i-x"/></svg></button>` : ''}</div>
<div class="fs"><div class="two"><input data-i="${i}" data-k="title" maxlength="80" placeholder="A little title" value="${esc(it.title)}" aria-label="Title"><input data-i="${i}" data-k="date" type="date" value="${esc(it.date)}" aria-label="Date"></div>
<textarea data-i="${i}" data-k="note" maxlength="2000" placeholder="Write a few lines about it: what you saw, felt, laughed at (optional)" aria-label="Note">${esc(it.note)}</textarea></div></div>`).join('');
}
$('#items').addEventListener('input', e => { const t = e.target; if (t.dataset.k) edItems[+t.dataset.i][t.dataset.k] = t.value; });
$('#items').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (!b) return; const it = edItems.splice(+b.dataset.rm, 1)[0]; if (it?.file) URL.revokeObjectURL(it.url); renderItems(); });
const MAX_VIDEO = 50 * 1024 * 1024;
const VID_RE = /\.(mp4|mov|m4v|webm)$/i;
function addFiles(fl) {
  const media = [...fl].filter(f => f.type.startsWith('image/') || f.type.startsWith('video/') || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name) || VID_RE.test(f.name));
  const room = 20 - edItems.length; let big = 0;
  media.slice(0, room).forEach(f => {
    const video = f.type.startsWith('video/') || VID_RE.test(f.name);
    if (video && f.size > MAX_VIDEO) { big++; return; }
    edItems.push({ file:f, video, url:video ? '' : URL.createObjectURL(f), title:'', note:'', date:ymd(new Date(f.lastModified || Date.now())) });
  });
  prepCovers();
  $('#edMsg').textContent = big ? `${big === 1 ? 'One video is' : big + ' videos are'} over 50 MB, the free storage limit per file. Trim it shorter in your phone’s Photos app and add it again.` : media.length > room ? 'Only 20 at a time; the rest were left out.' : '';
  renderItems(); $('#files').value = '';
}
$('#files').addEventListener('change', e => addFiles(e.target.files));
const drop = $('#drop');
['dragenter','dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave','drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => addFiles(e.dataTransfer.files));
editor.addEventListener('close', () => { edItems.forEach(it => it.file && URL.revokeObjectURL(it.url)); });

async function shrink(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation:'from-image' }); }
  catch (e) {
    bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('unreadable')); i.src = URL.createObjectURL(file); });
  }
  const W = bmp.width || bmp.naturalWidth, H = bmp.height || bmp.naturalHeight, k = Math.min(1, 1800 / Math.max(W, H));
  const w = Math.round(W * k), h = Math.round(H * k), c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.86));
  if (!blob) throw new Error('unreadable');
  return { blob, w, h };
}
/* first frame of a video becomes its picture on the board and in the magazine.
   iPhone Safari is picky: the video must be muted, inline, in the page, and sometimes
   has to start playing before it will hand over a frame. */
function grabFrame(source, remote) {
  return new Promise((res, rej) => {
    const v = document.createElement('video'), url = remote ? source : URL.createObjectURL(source);
    let done = false, meta = null;
    const cleanup = () => { try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} v.remove(); if (!remote) URL.revokeObjectURL(url); };
    const end = (ok, val) => { if (done) return; done = true; clearTimeout(t); clearTimeout(nudge); cleanup(); if (ok) res(val); else { const e = val || new Error('frame'); e.meta = meta; rej(e); } };
    const t = setTimeout(() => end(false, new Error('timeout')), 20000);
    if (remote) v.crossOrigin = 'anonymous';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.style.cssText = 'position:fixed;left:0;top:0;width:4px;height:4px;opacity:.01;pointer-events:none;z-index:-1';
    document.body.appendChild(v);
    const draw = () => {
      if (done) return;
      try {
        const W = v.videoWidth, H = v.videoHeight; if (!W || !H) return;
        const k = Math.min(1, 1280 / Math.max(W, H)), c = document.createElement('canvas');
        c.width = Math.round(W * k); c.height = Math.round(H * k); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        const dur = isFinite(v.duration) ? v.duration : 0;
        c.toBlob(b => b ? end(true, { poster:b, w:W, h:H, duration:dur }) : end(false, new Error('blob')), 'image/jpeg', 0.84);
      } catch (e) { end(false, e); }
    };
    v.onerror = () => end(false, new Error('video'));
    v.onloadedmetadata = () => { meta = { w:v.videoWidth, h:v.videoHeight, duration:isFinite(v.duration) ? v.duration : 0 }; };
    v.onloadeddata = () => { const target = Math.min(0.5, (v.duration || 1) / 3); if (Math.abs(v.currentTime - target) < 0.05) draw(); else v.currentTime = target; };
    v.onseeked = draw;
    const nudge = setTimeout(() => {   // Safari sometimes waits for play() before decoding anything
      if (done || v.readyState >= 2) return;
      v.ontimeupdate = () => { if (v.currentTime > 0.05) { v.pause(); draw(); } };
      const p = v.play(); if (p) p.catch(() => {});
    }, 2500);
    v.src = url; v.load();
  });
}
async function fallbackPoster(meta) {
  const portrait = !meta || !meta.w || meta.h >= meta.w;
  const W = meta && meta.w ? Math.min(1280, meta.w) : 720, H = meta && meta.w ? Math.round(W * meta.h / meta.w) : 1280;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, portrait ? 0 : W, portrait ? H : 0); gr.addColorStop(0, '#3a2f3a'); gr.addColorStop(1, '#c85a74');
  g.fillStyle = gr; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(255,255,255,.9)';
  const r = Math.min(W, H) * .12, cx = W / 2, cy = H / 2;
  g.beginPath(); g.moveTo(cx - r * .6, cy - r); g.lineTo(cx - r * .6, cy + r); g.lineTo(cx + r, cy); g.closePath(); g.fill();
  const poster = await new Promise(rs => c.toBlob(rs, 'image/jpeg', 0.85));
  return { poster, w:meta && meta.w || 720, h:meta && meta.h || 1280, duration:meta && meta.duration || 0, fallback:true };
}
async function videoInfo(file) {
  try { return await grabFrame(file); }
  catch (e) { return fallbackPoster(e.meta); }
}
const VTYPES = { mov:'video/quicktime', webm:'video/webm', mp4:'video/mp4', m4v:'video/mp4' };
async function saveVideo(it, base) {
  const info = it.ready ? await it.ready : await videoInfo(it.file);
  const meta = { ...base, media_type:'video', width:info.w, height:info.h, duration:info.fallback ? null : (Math.round(info.duration * 10) / 10 || 0.1) };
  if (state.demo) return { ...meta, id:uid(), image_path:'demo/' + uid(), video_path:'demo/' + uid(), created_at:new Date().toISOString(), _url:URL.createObjectURL(info.poster), _vurl:URL.createObjectURL(it.file) };
  const id = uid(), ext = (it.file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '');
  const type = Object.values(VTYPES).includes(it.file.type) ? it.file.type : (VTYPES[ext] || 'video/mp4');
  const vpath = `${state.user.id}/${id}.${VTYPES[ext] ? ext : 'mp4'}`, ppath = `${state.user.id}/${id}.jpg`;
  let r = await sb.storage.from(BUCKET).upload(vpath, it.file, { contentType:type, cacheControl:'31536000', upsert:false });
  if (r.error) throw r.error;
  r = await sb.storage.from(BUCKET).upload(ppath, info.poster, { contentType:'image/jpeg', cacheControl:'31536000', upsert:false });
  if (r.error) { sb.storage.from(BUCKET).remove([vpath]).catch(() => {}); throw r.error; }
  const { data, error } = await sb.from('moments').insert({ ...meta, image_path:ppath, video_path:vpath }).select().single();
  if (error) { sb.storage.from(BUCKET).remove([vpath, ppath]).catch(() => {}); throw error; }
  state.urls[ppath] = URL.createObjectURL(info.poster); state.urls[vpath] = URL.createObjectURL(it.file);
  return data;
}
async function saveNew(it) {
  if (it.video) return saveVideo(it, { title:it.title.trim(), note:it.note.trim(), category:edCat, place:$('#edPlace').value.trim(), taken_on:it.date || today() });
  const { blob, w, h } = await shrink(it.file);
  const meta = { title:it.title.trim(), note:it.note.trim(), category:edCat, place:$('#edPlace').value.trim(), taken_on:it.date || today(), width:w, height:h };
  if (state.demo) return { ...meta, id:uid(), image_path:'demo/' + uid(), created_at:new Date().toISOString(), _url:URL.createObjectURL(blob) };
  const path = `${state.user.id}/${uid()}.jpg`;
  const up = await sb.storage.from(BUCKET).upload(path, blob, { contentType:'image/jpeg', cacheControl:'31536000', upsert:false });
  if (up.error) throw up.error;
  const { data, error } = await sb.from('moments').insert({ ...meta, image_path:path }).select().single();
  if (error) { sb.storage.from(BUCKET).remove([path]).catch(() => {}); throw error; }
  state.urls[path] = URL.createObjectURL(blob);
  return data;
}
$('#edForm').addEventListener('submit', async e => {
  if (e.submitter?.value !== 'save') return;
  e.preventDefault();
  const btn = $('#edSave'), msg = t => { $('#edMsg').textContent = t; };
  if (edMode === 'add') {
    if (!edItems.length) return msg('Choose at least one photo.');
    btn.disabled = true; let ok = 0, bad = 0;
    for (let i = 0; i < edItems.length; i++) {
      msg(edItems[i].video ? `Uploading video ${i + 1} of ${edItems.length} (${(edItems[i].file.size / 1048576).toFixed(0)} MB). Keep this open…` : `Saving ${i + 1} of ${edItems.length}…`);
      try { state.moments.push(await saveNew(edItems[i])); ok++; }
      catch (err) { console.error(err); bad++; }
    }
    btn.disabled = false; state.moments.sort(sortDesc);
    if (!ok) return msg(bad ? 'Those couldn’t be saved. Use JPG/PNG photos or MP4/MOV videos under 50 MB, and check your connection.' : '');
    edItems.forEach(it => it.file && URL.revokeObjectURL(it.url)); edItems = [];
    editor.close();
    if (state.view === 'board' && state.mood !== 'all' && state.mood !== edCat) location.hash = edCat; else render();
    toast(`${plural(ok, 'moment')} added${bad ? ` · ${bad} couldn’t be read` : ''}`);
  } else {
    const it = edItems[0], m = edEditing;
    const patch = { title:it.title.trim(), note:it.note.trim(), taken_on:it.date || m.taken_on, category:edCat, place:$('#edPlace').value.trim() };
    btn.disabled = true; msg('Saving…');
    try {
      if (!state.demo) { const { error } = await sb.from('moments').update(patch).eq('id', m.id); if (error) throw error; }
      Object.assign(m, patch); state.moments.sort(sortDesc); editor.close(); render(); toast('Moment updated');
    } catch (err) { console.error(err); msg('Couldn’t save changes. Try again.'); }
    btn.disabled = false;
  }
});

/* ---------- sharing: a link to a scrolling story of chosen moments ---------- */
const PH = {
  titles:['A little journey, just for you','Tiny moments, big smiles','Pages I saved for you','A pocketful of sunshine','Snapshots of happy','Little things that made me smile','The good stuff, in order','Our favourite kind of ordinary','Proof that life is sweet','Moments worth keeping','Here’s to the happy bits','Small joys, saved forever'],
  titlesFor:['For {to}, with a happy heart','{to}, this one’s for you','A little journey for {to}','{to}, look what I kept','Hey {to}, remember these?','Made with love, for {to}'],
  byCat:{
    travel:['Miles of memories','Wanderlust & warm hearts','Postcards from the road','Sunsets, roads & us'],
    friends:['My people, my peace','Chaos, cake & company','Best kind of trouble','Laughs I’ll never forget'],
    cute:['Soft little joys','Cuteness, collected','Tiny, silly, perfect'],
    family:['Home is these moments','Roots, hugs & happy days'],
    food:['Good food, better company','Bites worth remembering'],
    everyday:['Ordinary, but golden','Quiet days, full hearts']
  },
  intros:['Grab a chai, scroll slowly, and come along for the ride.','Some moments are too good to keep to myself.','Scroll gently. Every picture has a story waiting.','I made you a little journey. I hope it makes you smile.','A few of my favourite moments, all in one place.','Press pause on the day for a minute. This is for you.'],
  introsFor:['{to}, I made you a little journey. I hope it makes you smile.','For you, {to}: a few moments I keep coming back to.','Grab a chai, {to}. Scroll slowly and come along.'],
  outros:['To be continued… with you in it.','More moments loading. Stay tuned.','Thank you for being part of the story.','And this is only the beginning.','Here’s to the next chapter.','Same time next adventure?'],
  kick:{
    cute:['Pocket-sized happiness','Soft spot alert','Cuteness overload','Tiny joy, big smile'],
    travel:['Postcard from {place}','Wander mode: on','Miles & smiles','Somewhere worth remembering','Greetings from {place}'],
    friends:['My people','Chaos, but make it cute','Best kind of trouble','Laughing till it hurt'],
    family:['Home, sweet home','Where the heart lives','Roots & warm hugs','Always my favourite place'],
    food:['Calories don’t count here','Made with love (and butter)','Good food, good mood','Second helping, please'],
    everyday:['Ordinary, but golden','Just a day, perfectly','Small moment, big feeling','Quietly beautiful']
  }
};
function rng(seed) { let h = 2166136261; for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];
function kicker(m, seed) {
  const list = (PH.kick[m.category] || PH.kick.everyday).filter(k => m.place || !k.includes('{place}'));
  return pick(list, rng(seed + m.id)).replace('{place}', m.place);
}
function makePhrases(list, to) {
  const counts = {}; list.forEach(m => { counts[m.category] = (counts[m.category] || 0) + 1; });
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
  const t = to.trim().split(/\s+/)[0];
  const title = t && Math.random() < .55 ? pick(PH.titlesFor).replace('{to}', t) : pick([...PH.titles, ...(PH.byCat[top] || []), ...(PH.byCat[top] || [])]);
  const intro = t && Math.random() < .5 ? pick(PH.introsFor).replace('{to}', t) : pick(PH.intros);
  return { title, intro, outro:pick(PH.outros) };
}
const slugify = t => String(t || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '') || 'a-little-journey';
function newToken() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789', b = new Uint32Array(16); crypto.getRandomValues(b); return [...b].map(x => a[x % a.length]).join(''); }
const shareUrl = (slug, token) => `${location.origin}${location.pathname}#share/${slug}-${token}`;
function shareTokenInUrl() { const m = decodeURIComponent(location.hash).match(/^#share\/(?:[a-z0-9-]*-)?([A-Za-z0-9]{14,40})$/); return m ? m[1] : null; }

const shDlg = $('#shareDlg'); let shOne = null, shLast = null;
function scopeList(v) {
  const asc = [...state.moments].sort((a, b) => sortDesc(b, a));
  if (v === 'all') return asc;
  if (v.startsWith('one:')) return asc.filter(m => m.id === v.slice(4));
  return asc.filter(m => m.category === v);
}
function openShare(scope, one) {
  if (!state.moments.length) return toast('Add a moment first, then share it');
  shOne = one || null;
  const counts = k => state.moments.filter(m => m.category === k).length;
  $('#shScope').innerHTML = (one ? `<option value="one:${esc(one.id)}">Just this moment${one.title ? ': ' + esc(one.title.slice(0, 30)) : ''}</option>` : '') +
    `<option value="all">Everything (${state.moments.length})</option>` +
    Object.entries(CATS).filter(([k]) => counts(k)).map(([k, c]) => `<option value="${k}">${c.name} (${counts(k)})</option>`).join('');
  $('#shScope').value = one ? 'one:' + one.id : (scope && CATS[scope] && counts(scope) ? scope : 'all');
  $('#shSetup').hidden = false; $('#shDone').hidden = true; $('#shGo').hidden = false; $('#shMsg').textContent = '';
  $('#shHead').textContent = one ? 'Share this moment' : 'Share a journey';
  shuffleWords(); shDlg.showModal();
}
function shuffleWords() {
  const p = makePhrases(scopeList($('#shScope').value), $('#shTo').value);
  $('#shTitle').value = p.title; $('#shIntro').value = p.intro; $('#shOutro').value = p.outro; updateSlug();
}
function updateSlug() { $('#shSlug').textContent = `…/memory-hub/#share/${slugify($('#shTitle').value)}-••••`; }
$('#shShuffle').addEventListener('click', shuffleWords);
$('#shTitle').addEventListener('input', updateSlug);
let toTimer; $('#shTo').addEventListener('input', () => { clearTimeout(toTimer); toTimer = setTimeout(shuffleWords, 500); });
$('#shScope').addEventListener('change', shuffleWords);
shDlg.addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === shDlg) shDlg.close(); });
$('#shareJourney').addEventListener('click', () => openShare('all'));
$('#shareBoard').addEventListener('click', () => openShare(state.mood));
$('#vShare').addEventListener('click', () => { const m = vList[vIdx]; viewer.close(); openShare(null, m); });

function shareMessage(title, intro, link) { return `${title}\n${intro}\n\n${link}`; }
$('#shForm').addEventListener('submit', async e => {
  e.preventDefault();
  const list = scopeList($('#shScope').value), msg = t => { $('#shMsg').textContent = t; };
  if (!list.length) return msg('Nothing to share in that choice yet.');
  const title = $('#shTitle').value.trim() || 'A little journey, just for you';
  const intro = $('#shIntro').value.trim(), outro = $('#shOutro').value.trim(), to = $('#shTo').value.trim();
  const slug = slugify(title), token = newToken(), days = +$('#shExp').value;
  const data = { title, intro, outro, to, from:firstName(), template:state.tpl, token };
  if (state.demo) {
    shLast = { ...data, preview:true, moments:list };
    showDone(title, shareUrl(slug, token), 'This is the sample board, so the link is only a preview. With your own account, it works for anyone.');
    return;
  }
  const btn = $('#shGo'); btn.disabled = true; msg('Making your link…');
  const row = { token, slug, title, intro, outro, to_name:to, template:state.tpl, moment_ids:list.map(m => m.id), expires_at: days ? new Date(Date.now() + days * 864e5).toISOString() : null };
  const { error } = await sb.from('shares').insert(row);
  btn.disabled = false;
  if (error) { console.error(error); return msg('Couldn’t make the link. Check your connection and try again.'); }
  msg(''); shLast = { ...data, preview:true, moments:list };
  showDone(title, shareUrl(slug, token), days ? `This link stops working in ${plural(days, 'day')}.` : 'Turn it off any time from the “You” menu.');
});
function showDone(title, link, note) {
  $('#shSetup').hidden = true; $('#shDone').hidden = false; $('#shGo').hidden = true;
  $('#shDoneTitle').textContent = title; $('#shLink').value = link; $('#shNote').textContent = note;
  const text = shareMessage(title, $('#shIntro').value.trim(), link);
  $('#shWa').href = 'https://wa.me/?text=' + encodeURIComponent(text);
  $('#shNative').hidden = !navigator.share;
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; }
  catch (e) { const i = $('#shLink'); i.focus(); i.select(); try { return document.execCommand('copy'); } catch (err) { return false; } }
}
$('#shCopy').addEventListener('click', async () => { toast(await copyText($('#shLink').value) ? 'Link copied' : 'Select the link and copy it'); });
$('#shNative').addEventListener('click', async () => { try { await navigator.share({ title:$('#shDoneTitle').textContent, text:$('#shIntro').value.trim(), url:$('#shLink').value }); } catch (e) {} });
$('#shOpen').addEventListener('click', () => { if (!shLast) return; shDlg.close(); enterShare(shLast); });

/* the shared page */
function enterShare(data) {
  state.share = data; state.storyMood = null;
  state.ownerSnapshot = data.preview ? { moments:state.moments, tpl:state.tpl, hash:location.hash, demo:state.demo } : null;
  if (!data.preview) state.demo = false;
  state.tpl = TPLS[data.template] ? data.template : 'blush';
  state.moments = data.moments.map(m => ({ ...m })).sort(sortDesc);
  document.body.classList.add('share-mode'); document.body.classList.toggle('previewing', !!data.preview);
  $('#auth').hidden = true; $('#app').hidden = false; $('#demoBar').hidden = true;
  const n = state.moments.length, places = new Set(state.moments.map(m => (m.place || '').trim().toLowerCase()).filter(Boolean)).size;
  const asc = [...state.moments].sort((a, b) => sortDesc(b, a));
  const span = n ? (monthYear(asc[0].taken_on) === monthYear(asc[n - 1].taken_on) ? monthYear(asc[0].taken_on) : `${monthYear(asc[0].taken_on)} to ${monthYear(asc[n - 1].taken_on)}`) : '';
  $('#sxKick').textContent = data.to ? `For ${data.to}${data.from ? ', from ' + data.from : ''}` : data.from ? `From ${data.from}` : 'A little journey';
  $('#sxTitle').textContent = data.title || 'A little journey, just for you';
  $('#sxIntro').textContent = data.intro || '';
  $('#sxMeta').textContent = [plural(n, 'moment'), places ? plural(places, 'place') : '', span].filter(Boolean).join(' · ');
  document.title = `${data.title} · Memory Hub`;
  state.view = 'journey'; render(); window.scrollTo({ top:0 });
}
function leavePreview() {
  const snap = state.ownerSnapshot; if (!snap) return;
  state.share = null; state.ownerSnapshot = null; state.moments = snap.moments; state.tpl = snap.tpl; state.demo = snap.demo;
  document.body.classList.remove('share-mode', 'previewing'); document.title = 'Memory Hub';
  $('#demoBar').hidden = !state.demo; state.storyMood = null;
  if (location.hash !== '#journey') location.hash = 'journey'; else route();
}
$('#previewBack').addEventListener('click', leavePreview);
document.addEventListener('click', e => { if (e.target.closest('#endBack')) leavePreview(); });
async function openSharedLink(token) {
  $('#auth').hidden = true;
  document.body.classList.add('share-mode');
  const fail = (h, p) => {
    $('#app').hidden = true; $('#auth').hidden = true;
    let el = $('#shareErr'); if (!el) { el = document.createElement('section'); el.id = 'shareErr'; el.className = 'share-err'; document.body.insertBefore(el, $('#app')); }
    el.innerHTML = `<p class="brand">Memory <em>Hub</em></p><h1>${h}</h1><p class="mut">${p}</p><a class="btn" href="./">Open Memory Hub</a>`;
  };
  if (!READY) return fail('This link can’t open yet', 'Memory Hub isn’t connected right now.');
  try {
    const r = await fetch(`${CFG.supabaseUrl.trim().replace(/\/$/, '')}/functions/v1/share?t=${encodeURIComponent(token)}`, { headers:{ apikey:CFG.supabaseAnonKey.trim() } });
    if (r.status === 404) return fail('This little journey has ended', 'The link has expired or was turned off. Ask for a fresh one.');
    if (!r.ok) throw new Error('status ' + r.status);
    const d = await r.json();
    if (!d.moments || !d.moments.length) return fail('Nothing here yet', 'The moments in this link were removed.');
    d.moments = d.moments.map(m => ({ ...m, place:m.place || '', note:m.note || '', title:m.title || '', _url:m.image_url, _vurl:m.video_url || '', video_path:m.video_url ? 'shared' : null, image_path:'shared/' + m.id }));
    enterShare(d);
  } catch (e) { console.error(e); fail('Couldn’t open this link', 'Check your connection and try again.'); }
}

/* your links, in the You menu */
async function loadLinks() {
  const box = $('#myLinks');
  if (state.demo || !sb || !state.user) { box.hidden = true; return; }
  const { data, error } = await sb.from('shares').select('id,token,slug,title,to_name,moment_ids,views,revoked,expires_at,created_at').order('created_at', { ascending:false }).limit(30);
  if (error || !data || !data.length) { box.hidden = true; return; }
  box.hidden = false;
  const now = Date.now();
  $('#linkList').innerHTML = data.map(l => {
    const expired = l.expires_at && new Date(l.expires_at).getTime() < now, off = l.revoked || expired;
    const status = l.revoked ? 'Turned off' : expired ? 'Expired' : l.views ? `Opened ${l.views} time${l.views > 1 ? 's' : ''}` : 'Not opened yet';
    return `<div class="lk${off ? ' off' : ''}"><b>${esc(l.title)}</b><span>${plural(l.moment_ids.length, 'moment')}${l.to_name ? ' · for ' + esc(l.to_name) : ''} · ${status}</span><div class="acts">${off ? '' : `<button type="button" data-lcopy="${esc(l.slug)}-${esc(l.token)}">Copy</button>`}${expired ? '' : `<button type="button" data-ltoggle="${esc(l.id)}" data-on="${l.revoked ? 1 : 0}">${l.revoked ? 'Turn on' : 'Turn off'}</button>`}</div></div>`;
  }).join('');
}
$('#linkList').addEventListener('click', async e => {
  const c = e.target.closest('[data-lcopy]');
  if (c) { const [slug, token] = [c.dataset.lcopy.replace(/-[A-Za-z0-9]+$/, ''), c.dataset.lcopy.match(/([A-Za-z0-9]+)$/)[1]]; toast(await copyText(shareUrl(slug, token)) ? 'Link copied' : 'Couldn’t copy'); return; }
  const t = e.target.closest('[data-ltoggle]');
  if (t) { t.disabled = true; const { error } = await sb.from('shares').update({ revoked: t.dataset.on !== '1' }).eq('id', t.dataset.ltoggle); toast(error ? 'Couldn’t change it' : t.dataset.on === '1' ? 'Link is on again' : 'Link turned off'); loadLinks(); }
});

/* ---------- backup: every photo + its details in one zip ---------- */
const lastBackup = () => state.demo ? state.demoBackup : state.user?.user_metadata?.last_backup;
const daysSince = d => d ? Math.floor((Date.now() - parseD(d).getTime()) / 864e5) : Infinity;
let remindHidden = false;
function renderRemind() {
  const el = $('#remind'), n = state.moments.length, d = daysSince(lastBackup());
  const show = !state.demo && !remindHidden && !state.loading && state.mood === 'all' && n >= 5 && d > 45;
  el.hidden = !show; if (!show) return;
  el.innerHTML = `<div><p><b>Keep a copy safe.</b> ${d === Infinity ? 'You haven’t downloaded a backup yet.' : `Your last backup was ${d} days ago.`} One tap saves all ${n} photos and their notes to this device.</p><button class="btn" type="button" data-backup>Download backup</button><button class="link" type="button" data-later>Later</button></div>`;
}
const slug = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
let backingUp = false;
async function backupAll(btn) {
  if (backingUp) return;
  if (!state.moments.length) return toast('Nothing to back up yet');
  if (!window.JSZip) return toast('Backup tool didn’t load. Refresh and try again.');
  backingUp = true; const label = btn ? btn.textContent : ''; if (btn) btn.disabled = true;
  try {
    const zip = new JSZip(), list = [...state.moments].sort((a, b) => sortDesc(b, a)), meta = []; let miss = 0;
    for (let i = 0; i < list.length; i++) {
      const m = list[i]; if (btn) btn.textContent = `Packing ${i + 1} of ${list.length}…`;
      let blob = null;
      try {
        if (state.demo || m._url) blob = await (await fetch(src(m))).blob();
        else { const { data, error } = await sb.storage.from(BUCKET).download(m.image_path); if (error) throw error; blob = data; }
      } catch (e) { console.error(e); miss++; continue; }
      const ext = /svg/.test(blob.type) ? 'svg' : /png/.test(blob.type) ? 'png' : 'jpg';
      const folder = (CATS[m.category] || CATS.everyday).name;
      const file = `${folder}/${m.taken_on}_${slug(m.title) || 'moment'}_${String(m.id).slice(0, 6)}.${ext}`;
      zip.file(file, blob);
      let video = null;
      if (isVid(m)) {
        try {
          let vb;
          if (state.demo || m._vurl) vb = await (await fetch(vsrc(m))).blob();
          else { const { data, error } = await sb.storage.from(BUCKET).download(m.video_path); if (error) throw error; vb = data; }
          const vext = (m.video_path || m._vurl || '').split('.').pop().replace(/[^a-z0-9]/gi, '').toLowerCase() || 'mp4';
          video = file.replace(/\.[a-z]+$/, '') + '.' + (vext.length <= 4 ? vext : 'mp4'); zip.file(video, vb);
        } catch (e) { console.error(e); miss++; }
      }
      meta.push({ title:m.title, note:m.note, section:folder, place:m.place, date:m.taken_on, file, video });
    }
    zip.file('moments.json', JSON.stringify({ board:'Memory Hub', exported:new Date().toISOString(), count:meta.length, moments:meta }, null, 2));
    zip.file('README.txt', `Backup of Memory Hub, made ${fmtD(today())}.\n\nPhotos are in one folder per section, named date_title.\nmoments.json lists every photo with its title, note, place and date.\n`);
    if (btn) btn.textContent = 'Zipping…';
    const out = await zip.generateAsync({ type:'blob' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(out); a.download = `memory-hub-backup-${today()}.zip`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    if (state.demo) state.demoBackup = today();
    else { const { data } = await sb.auth.updateUser({ data:{ last_backup:today() } }); if (data?.user) state.user = data.user; }
    remindHidden = true; renderRemind(); setBkInfo();
    toast(miss ? `Backup saved · ${miss} photo${miss > 1 ? 's' : ''} couldn’t be fetched` : `Backup saved · ${plural(meta.length, 'photo')}`);
  } catch (err) { console.error(err); toast('Backup didn’t finish. Check your connection and try again.'); }
  backingUp = false; if (btn) { btn.disabled = false; btn.textContent = label; }
}
function setBkInfo() {
  const d = lastBackup();
  $('#bkInfo').textContent = `Saves every photo with its title, note, place and date into one zip file on this device. ${d ? `Last backup: ${fmtD(d)}.` : 'No backup yet.'} A copy every month or two keeps your memories safe whatever happens to the site.`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-backup]'); if (b) return backupAll(b);
  if (e.target.closest('[data-later]')) { remindHidden = true; renderRemind(); }
});
$('#bkAll').addEventListener('click', e => backupAll(e.currentTarget));

/* ---------- you & templates ---------- */
const me = $('#me'); let tplSel = 'blush';
function openMe() {
  $('#meName').value = state.name; tplSel = state.tpl; renderTpls();
  $('#meEmail').textContent = state.demo ? 'You’re on the sample board. Changes here aren’t saved.' : `Signed in as ${state.user?.email || ''}`;
  $('#signOut').textContent = state.demo ? 'Leave sample board' : 'Sign out';
  setBkInfo(); loadLinks();
  me.showModal();
}
function renderTpls() {
  $('#tpls').innerHTML = Object.entries(TPLS).map(([k, t]) => `<button type="button" class="tpl" role="radio" data-t="${k}" aria-checked="${k === tplSel}"><span class="sw" style="background:${t.sw[0]}"><i style="background:${t.sw[1]};height:70%;box-shadow:0 0 0 1px rgba(0,0,0,.06)"></i><i style="background:${t.sw[2]};height:45%"></i><i style="background:${t.sw[1]};height:85%;box-shadow:0 0 0 1px rgba(0,0,0,.06)"></i></span><b>${t.name}</b><span>${t.desc}</span></button>`).join('');
}
$('#tpls').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; tplSel = b.dataset.t; renderTpls(); applyLook(tplSel); });
me.addEventListener('close', () => applyLook());
$('#meBtn').addEventListener('click', openMe);
$('#meBottom').addEventListener('click', openMe);
$('#meForm').addEventListener('submit', async e => {
  if (e.submitter?.value !== 'save') return;
  e.preventDefault();
  const name = $('#meName').value.trim() || state.name;
  if (!state.demo) {
    const { error } = await sb.auth.updateUser({ data:{ name, template:tplSel } });
    if (error) { toast('Couldn’t save. Try again.'); return; }
  }
  state.name = name; state.tpl = tplSel; $('#meBtn').textContent = (firstName()[0] || '♡').toUpperCase();
  me.close(); render(); toast(`${TPLS[tplSel].name} template on`);
});
$('#signOut').addEventListener('click', async () => {
  me.close();
  if (state.demo) return exitDemo();
  await sb.auth.signOut(); location.hash = '';
});
})();
