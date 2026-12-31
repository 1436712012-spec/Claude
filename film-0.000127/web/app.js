// The screening: the ring on this page is the first picture of the film, and the sky behind it is the last.
import { Stream, Words, Grain, clamp } from './film.js';
import { Sky } from './sky.js';
import { Note, NAMES } from './note.js';
import { THREADS } from './threads.js';

const $ = id => document.getElementById(id), cinema = $('cinema'), video = $('film');
// Two films in one place: the one of ninety seconds, and the full one. ring: from this second on the film's own ring is identical to the picture of it on the page; veil: how long the sky takes to go
const FILMS = { short: { base: 'short/', data: 'data/short.json', ring: .60, veil: .9 }, full: { base: 'film/', data: 'data/film.json', ring: 1.30, veil: 1.15 } };
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const keep = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* only a convenience */ } } };
let which = 'short', lang = 'zh', state = 'idle', up = false, chosen = null, film = null, words = null, grain = null, D = 90, drag = null, hideT = 0; const said = {};

// ---- the threads
$('list').innerHTML = THREADS.map(q => `<article><button class="still"><img src="img/${q.img}.webp" width="1152" height="482" alt="${q.alt}" loading="lazy"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg><b></b></span></button><div class="say"><h3>${q.title}</h3><p class="sure">${q.sure}</p>${q.text.map(p => `<p>${p}</p>`).join('')}${q.src.length ? `<p class="src">${q.src.map(([n, u]) => u ? `<a href="${u}">${n}</a>` : n).join('　')}</p>` : ''}</div></article>`).join('');
$('list').addEventListener('click', e => { const b = e.target.closest('.still'); if (b) go(...b.at); });
function stamp() { [...$('list').children].forEach((a, i) => { const q = THREADS[i], b = a.firstElementChild, here = which === 'full' || q.s !== undefined; b.at = here && which === 'short' ? [q.s, 'short'] : [q.t, 'full']; const s = (here ? '' : '完整版 ') + clock(b.at[0]); b.querySelector('b').textContent = s; b.setAttribute('aria-label', `回到 ${s}：${q.title}`); }); }   // the moment in the film that is on; what only the full one tells leads there

// ---- the last note
$('keys').innerHTML = NAMES.map((n, i) => `<button data-n="${i}" aria-label="${i ? '弹 ' + n : '休止，不出声'}"><b>${i}</b><i>${n}</i></button>`).join('');
const sky = new Sky($('sky')), note = new Note({ root: $('note'), wing: $('wing'), line: $('line'), num: $('base'), mine: $('mine'), keys: [...$('keys').children], again: $('again') }, sky, () => lang);
note.onpress = num => keep.set('0.000127', num);
const stream = new Stream(video, { short: FILMS.short.base, full: FILMS.full.base });

// ---- which film
function use(name, t = 0) { which = name; stream.open(name, t); dress(); }
function dress() {                                              // everything on the page that belongs to one film: its words, its length, the marks on the bar
  const f = said[which]; cinema.classList.toggle('short', which === 'short'); for (const b of $('cuts').children) b.setAttribute('aria-pressed', b.dataset.cut === which); $('other').textContent = which === 'short' ? '看完整版，6 分 34 秒' : '看 90 秒版'; stamp(); if (!f) return;
  film = f; D = f.duration; $('seek').setAttribute('aria-valuemax', Math.round(D)); $('marks').innerHTML = f.chapters.map(([n, t], i) => `<span style="left:${100 * t / D}%">${f.digits[i][0]}<i>${n}</i></span>`).join('');
  words = new Words(f, { sub: $('sub'), cap: [$('cap0'), $('cap1')], digits: $('digits'), last: $('last'), credits: $('credits'), colophon: $('colophon') }); words.lang = lang; words.face(up); if (grain) { grain.table = f.grain; grain.f = -1; } else grain = new Grain($('grain'), f.grain);
}

// ---- states
function set(s) { state = s; cinema.className = [s, ...['awake', 'waiting', 'stuck', 'shift', 'up', 'short'].filter(c => cinema.classList.contains(c))].join(' '); const on = s === 'playing' || s === 'starting'; $('play').setAttribute('aria-label', on ? '暂停' : '播放'); $('playicon').setAttribute('d', on ? 'M7 4.5v15M17 4.5v15' : 'M7 4.5v15l12-7.5z'); $('playicon').style.strokeWidth = on ? 4 : ''; shape(); }
// The page has the shape of the picture that is really on the screen, not that of the window: after a turn the old picture stays, small, until the new one is here.
function shape() {
  const is = state === 'idle' || state === 'after' || !video.videoWidth ? stream.up : video.videoHeight > video.videoWidth; $('face').setAttribute('aria-label', stream.up ? '换成宽银幕' : '换成竖屏构图'); $('face').classList.toggle('tall', stream.up); if (is === up) return;
  up = is; cinema.classList.toggle('up', up); if (words) { words.face(up); words.at(video.currentTime); } if (grain) grain.f = -1; shift();
}
function turn() { const tall = cinema.clientHeight > cinema.clientWidth * 1.1; if (chosen && chosen.tall !== tall) chosen = null; stream.face(chosen ? chosen.up : tall); shape(); rest(); }   // a choice made by hand holds until the phone is turned
function rest() {                                              // upright, before the start: the ring takes the room above the title, as large as it can be there, then glides to the place it has in the film
  const H = cinema.clientHeight, r0 = $('frame').clientWidth * .391, room = $('bill').offsetTop - 22, r = Math.min(r0, room / 2 - 8), y = Math.min(H / 2, room - r); $('ring').style.setProperty('--rest', `translateY(${(y - H / 2).toFixed(1)}px) scale(${(r / r0).toFixed(3)})`);
}
function begin(t = 0) {                                         // from the ring, or from a given moment
  note.wake(); if (note.state !== 'closed') note.close(); stream.ahead = 42; if (stream.from === null && Math.abs(video.currentTime - t) > .05) video.currentTime = t; set(t ? 'playing' : 'starting'); sky.show(0, t ? 3 : FILMS[which].veil); awake(); cinema.classList.toggle('waiting', stream.ready < 1 && !t);
  const p = video.play(); if (p) p.catch(e => { if (e.name === 'NotAllowedError') set('idle'), sky.show(1); }); follow();
}
function toggle() { if (state === 'idle') begin(); else if (state === 'starting') { video.pause(); set('paused'); } else if (state === 'playing') { video.pause(); set('paused'); } else if (state === 'paused') { note.wake(); video.play().catch(() => {}); set('playing'); follow(); } awake(); }
function go(t, name = which) { cinema.scrollIntoView({ block: 'start' }); if (name !== which) { use(name, t); begin(t); } else if (state === 'idle' || state === 'after') begin(t); else { video.currentTime = t; if (state === 'paused' || state === 'starting') { video.play().catch(() => {}); set('playing'); } follow(); } awake(); }
function finish() { if (state === 'after') return; set('after'); awake(); note.open(); }
function awake() { cinema.classList.add('awake'); shift(); clearTimeout(hideT); hideT = setTimeout(() => { if (state === 'playing' && !drag) { cinema.classList.remove('awake'); shift(); } }, 2600); }
function shift() { const low = $('frame').getBoundingClientRect().bottom > cinema.getBoundingClientRect().bottom - 96; cinema.classList.toggle('shift', low && (state === 'paused' || (state === 'playing' && cinema.classList.contains('awake')))); }

// ---- every picture
let running = false; function follow() { if (!running) { running = true; requestAnimationFrame(frame); } }
function frame() {
  const t = video.currentTime; running = false; if (state === 'starting' && t >= FILMS[which].ring && sky.fade === 0) set('playing');
  if (words) words.at(t); if (grain && (state === 'playing' || state === 'paused')) grain.at(t); if (!drag) place(t); if (t > D * .62 && (stream.all || t > D * .9)) note.load(); if (state === 'playing' || state === 'starting') follow();
}
function place(t) { const p = 100 * clamp(t / D); $('done').style.width = p.toFixed(3) + '%'; const s = `${clock(t)} / ${clock(D)}`; if ($('time').textContent !== s) { $('time').textContent = s; $('seek').setAttribute('aria-valuenow', Math.round(t)); $('seek').setAttribute('aria-valuetext', clock(t)); const b = video.buffered; let e = 0; for (let i = 0; i < b.length; i++) if (b.start(i) <= t + .5) e = b.end(i); $('buffer').style.width = 100 * clamp(e / D) + '%'; film && film.chapters.forEach((c, i) => $('marks').children[i].classList.toggle('past', t >= c[1] - .01)); } }
stream.lost = () => { $('face').hidden = $('turn').hidden = true; shape(); rest(); };
stream.tick = () => { const r = stream.ready; $('ring').style.setProperty('--here', r.toFixed(3)); if (r >= 1) cinema.classList.remove('waiting'); };
for (const e of ['seeked', 'timeupdate']) video.addEventListener(e, () => { if (state !== 'idle') follow(); });
video.addEventListener('waiting', () => { if (state === 'starting') cinema.classList.add('waiting'); else if (state === 'playing') cinema.classList.add('stuck'); }); video.addEventListener('playing', () => cinema.classList.remove('waiting', 'stuck')); video.addEventListener('ended', finish);
video.addEventListener('loadedmetadata', () => { if ((state === 'playing' || state === 'starting') && video.paused) video.play().catch(() => {}); });   // another film was put on
video.addEventListener('pause', () => { if (state === 'playing' && !video.ended && !stream.moving && stream.from === null) { set('paused'); awake(); } }); video.addEventListener('play', () => { if (state === 'paused') { set('playing'); follow(); awake(); } });   // a call, the lock screen, the key on the headphones

// ---- hands
$('ring').addEventListener('click', () => begin()); $('play').addEventListener('click', toggle); $('replay').addEventListener('click', () => begin(0)); $('other').addEventListener('click', () => { use(which === 'short' ? 'full' : 'short'); begin(0); }); let touch = false;
$('cuts').addEventListener('click', e => { const b = e.target.closest('button'); if (b && b.dataset.cut !== which) use(b.dataset.cut); });
$('frame').addEventListener('pointerdown', e => { touch = e.pointerType === 'touch' && !cinema.classList.contains('awake'); }); $('frame').addEventListener('click', e => { if (e.target.closest('#ring')) return; if (touch) awake(); else if (state === 'playing' || state === 'paused') toggle(); });
cinema.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') awake(); }); $('bar').addEventListener('pointerdown', awake);
const at = e => { const r = $('seek').getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width); let t = x * D; if (film) for (const c of film.chapters) if (Math.abs(c[1] / D - x) * r.width < 9 && e.clientY < r.top + 26) t = c[1]; return Math.min(t, D - .3); };
const near = t => film && film.chapters.forEach((c, i) => $('marks').children[i].classList.toggle('near', t !== null && t >= c[1] - .5 && (i + 1 === film.chapters.length || t < film.chapters[i + 1][1] - .5)));
$('seek').addEventListener('pointerdown', e => { drag = at(e); $('seek').setPointerCapture(e.pointerId); place(drag); near(drag); }); $('seek').addEventListener('pointermove', e => { near(at(e)); if (drag !== null) { drag = at(e); place(drag); } awake(); });
$('seek').addEventListener('pointerup', () => { if (drag !== null) { video.currentTime = drag; drag = null; near(null); awake(); } }); $('seek').addEventListener('pointercancel', () => { drag = null; near(null); }); $('seek').addEventListener('pointerleave', () => { if (drag === null) near(null); });
$('face').addEventListener('click', () => { chosen = { up: !stream.up, tall: cinema.clientHeight > cinema.clientWidth * 1.1 }; turn(); awake(); }); video.addEventListener('resize', shape);
const speak = l => { lang = l; for (const b of $('langs').children) b.setAttribute('aria-pressed', b.dataset.lang === l); $('sub').className = l === 'en' ? 'en' : ''; if (words) { words.lang = l; words.at(video.currentTime); } keep.set('lang', l); };
$('langs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) speak([...$('langs').children].some(x => x !== b && x.offsetWidth) ? b.dataset.lang : { zh: 'en', en: 'off', off: 'zh' }[lang]); });   // on a phone only the present one is shown: a tap goes on to the next
const quiet = () => { video.muted = !video.muted; $('mute').setAttribute('aria-pressed', video.muted); $('mute').setAttribute('aria-label', video.muted ? '打开声音' : '静音'); }; $('mute').addEventListener('click', quiet);
const F = cinema.requestFullscreen || cinema.webkitRequestFullscreen, wide = () => { const on = document.fullscreenElement || document.webkitFullscreenElement; try { const p = on ? (document.exitFullscreen || document.webkitExitFullscreen).call(document) : F.call(cinema); if (p && p.catch) p.catch(() => {}); } catch { /* the viewer said no */ } };
if (F && (document.fullscreenEnabled || document.webkitFullscreenEnabled)) $('full').addEventListener('click', wide); else $('full').remove();
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || $('card').open) return; const k = e.key, seen = cinema.getBoundingClientRect().bottom > innerHeight * .4; if (!seen) return;
  if (state === 'after' && /^[0-7]$/.test(k) && !e.repeat) { note.press(+k); return; } const inButton = e.target.closest && e.target.closest('button, a');
  if ((k === ' ' && !inButton) || k === 'k') { if (state !== 'after') { e.preventDefault(); toggle(); } } else if ((k === 'ArrowLeft' || k === 'ArrowRight') && (state === 'playing' || state === 'paused')) { e.preventDefault(); video.currentTime = clamp(video.currentTime + (k === 'ArrowLeft' ? -5 : 5), 0, D - .3); awake(); } else if (k === 'm') quiet(); else if (k === 'f' && $('full')) wide(); else if (k === 'c') speak({ zh: 'en', en: 'off', off: 'zh' }[lang]);
});
addEventListener('resize', () => { turn(); shift(); }); new ResizeObserver(rest).observe($('bill'));

// ---- a butterfly to keep
let sheet = null; const dl = self.claude && self.claude.use ? self.claude.use('downloads').catch(() => null) : Promise.resolve(null);
$('keep').addEventListener('click', async () => { sheet = await note.picture(); const u = URL.createObjectURL(sheet); $('cardimg').onload = () => URL.revokeObjectURL(u); $('cardimg').src = u; $('cardtip').textContent = '长按或用右键，就能存下这张图。'; $('card').showModal(); const d = await Promise.race([dl, new Promise(r => setTimeout(r, 1500, null))]); $('save').hidden = !d; });
$('save').addEventListener('click', async () => { try { await (await dl).save({ filename: `${$('base').textContent}${$('mine').textContent}.png`, data: sheet }); $('cardtip').textContent = '存好了。'; } catch (e) { $('cardtip').textContent = '没有存成。长按或用右键，也能存下这张图。'; } }); $('shut').addEventListener('click', () => $('card').close());

// ---- light
sky.show(1, .7); sky.load().catch(e => console.info('sky:', String(e))); if (stream.both) { $('face').hidden = false; $('turn').hidden = !matchMedia('(pointer: coarse)').matches; turn(); } use('short');
const old = keep.get('0.000127'); if (old && /^0\.000127\d+$/.test(old)) $('before').textContent = `上一次，你写到 ${old.length > 22 ? old.slice(0, 21) + '……' : old}`; const l = keep.get('lang'); if (l === 'en' || l === 'off') speak(l);
for (const [name, f] of Object.entries(FILMS)) { fetch(f.data).then(r => r.json()).then(d => { said[name] = d; if (name === which) dress(); }); stream.table(name).catch(() => {}); }   // the other film's table comes along early, so that a tap can change the film at once
