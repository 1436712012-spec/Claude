{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const hot = self.claude?.hot, S = { q: 0, got: [], phase: 'read', pick: -1, tank: [0, 0, 0, 0], at: 0, w: 0 };
const keep = () => hot?.snapshot?.(() => ({ ...S, at: $('#v').currentTime || 0 }));
const mark = (n = 3, c = 'mark') => `<svg class="${c}" data-n="${n}" viewBox="0 0 150 84" aria-hidden="true"><path d="M14 4l120 1.4"/><path d="M36 43h82"/><path d="M0 81l149 2"/><path d="M8 120h134"/></svg>`;

/* ---------------------------------------------------------------- the theatre */
const LENGTH = 341.0417, CH = [['开场', 0], ['三秒', 39.17], ['三分钟', 70.88], ['三小时', 102.04], ['三天', 128.12], ['附加题', 163.88], ['三周', 184.21], ['三个月', 218.21], ['最后一题', 268.12]];      // from kino/film.py
const v = $('#v'), note = $('#note'), body = document.body;
const reel = new Reel(v, LENGTH, (s, again) => { note.textContent = s; if (again) { const b = document.createElement('button'); b.textContent = '再试一次'; b.type = 'button'; b.onclick = again; note.append(b); } });
$('#reel').innerHTML = CH.map(([n, t], i) => `<li style="--w:${((CH[i + 1]?.[1] ?? LENGTH) - t).toFixed(1)}"><button type="button" data-t="${t}"><i></i>${n}</button></li>`).join('');
const show = t => { $('#go').hidden = true; $('#after').hidden = true; v.controls = true; reel.play(t); };
const watch = t => { show(t); $('#screen').scrollIntoView({ block: 'center' }); };
reel.set.then(s => { if (s.list.draft) $('#draft').hidden = false; }, () => {});
$('#go').onclick = () => show(S.at || undefined);
$('#reel').onclick = e => { const b = e.target.closest('button'); if (b) show(+b.dataset.t); };
for (const e of ['play', 'pause', 'ended']) v.addEventListener(e, () => body.classList.toggle('playing', !v.paused && !v.ended));
v.addEventListener('ended', () => { $('#after').hidden = false; });
v.addEventListener('seeking', () => { $('#after').hidden = true; });
v.addEventListener('timeupdate', () => {
  const t = v.currentTime; keep();
  $$('#reel li').forEach((l, i) => { const a = CH[i][1], b = CH[i + 1]?.[1] ?? LENGTH; l.style.setProperty('--p', Math.max(0, Math.min(1, (t - a) / (b - a))).toFixed(4)); l.classList.toggle('on', t >= a && t < b); });
});

/* ---------------------------------------------------------------- three knocks, or four */
let ear;
function knocks(n, gap = .30) {
  if (!$('#knock').checked) return; ear ??= new (self.AudioContext || self.webkitAudioContext)(); ear.resume();
  for (let i = 0; i < n; i++) {
    const t = ear.currentTime + .03 + i * gap, o = ear.createOscillator(), g = ear.createGain(), z = ear.createBufferSource(), b = ear.createBuffer(1, 2400, ear.sampleRate), f = ear.createBiquadFilter(), h = ear.createGain(), d = b.getChannelData(0);
    for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * Math.exp(-k / 260);
    o.frequency.setValueAtTime(168, t); o.frequency.exponentialRampToValueAtTime(74, t + .09); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.5, t + .003); g.gain.exponentialRampToValueAtTime(.001, t + .17);
    z.buffer = b; f.type = 'bandpass'; f.frequency.value = 720; f.Q.value = .9; h.gain.value = .8; o.connect(g).connect(ear.destination); z.connect(f).connect(h).connect(ear.destination); o.start(t); o.stop(t + .2); z.start(t);
  }
}

/* ---------------------------------------------------------------- the retest */
const Q = [
  { u: '三秒', t: 39.17, say: '演唱会散场，人群突然往同一个出口涌。你被夹在中间。', ask: '往哪儿走？', opt: ['跟着往前冲', '转身往回挤', '斜着挪到边上'], yes: 2, key: '斜着走',
    sit: '人群挤过来了', at: 49.79, way: [['双手抬到胸前，别喊叫', '给呼吸撑出一点空间'], ['等人浪停下的那一刻，斜着挪', '人浪总是推一阵，停一阵'], ['停一停，再挪几步', '直到退到人群边上']], no: '别跟着冲，后面的人会把你推倒。别逆着挤，谁也顶不过一群人。' },
  { u: '三分钟', t: 70.88, say: '办公楼着火了，你在十二楼。电梯就停在你面前，门开着。', ask: '怎么走？', opt: ['进电梯', '走楼梯往下', '往楼顶跑'], yes: 1, key: '走楼梯',
    sit: '楼里着火了', at: 87.46, way: [['走楼梯，往下', '电梯随时会断电，把你停在半空'], ['楼道里全是烟，就退回屋里', '关上门，用湿毛巾堵住门缝'], ['打 119，到窗口求救', '说清楚你在几楼、哪一间']], no: '别坐电梯。别往楼顶跑，人跑不过烟。' },
  { u: '三小时', t: 102.04, say: '有人拿着刀闯进了楼里。你躲进一间屋，门已经反锁。', ask: '接下来呢？', opt: ['大声呼救', '关灯，手机静音', '贴着门听动静'], yes: 1, key: '关灯',
    sit: '有人拿刀闯进来', at: 93.71, act: '躲好', lead: '跑得掉，先跑。跑不掉，就躲进一间能反锁的屋子：', way: [['先反锁，再顶住', '把柜子推过去，抵在门后'], ['关灯，手机静音', '离开门和窗，别出声'], ['打 110', '不方便说话，就发短信到 12110，末尾加上区号后三位，写清楚地点']], no: '别大声呼救，也别贴着门听。' },
  { u: '三天', t: 128.12, say: '通知说，今晚起停水三天。家里三口人。', ask: '至少存多少水？', opt: ['12 升', '24 升', '36 升'], yes: 2, key: '存 36 升',
    sit: '要停水了', at: 128.12, act: '先存水', way: [['每人每天，算 4 升', '喝的、做饭的、刷牙的，都在里面'], ['至少存够三天', '3 个人 × 3 天 × 4 升 = 36 升，装满八个 5 升的桶'], ['水已经停了？放热水器里的水', '一台就有六十升，<a href="#water">在下面练一遍</a>', '断电，关进水阀，开热水龙头，再开泄水阀']], no: '别只存喝的。天热，或者家里有病人、孕妇，还要再多存。' },
  { u: '附加题', t: 163.88, say: '小区里的流浪猫抓了你一下，破了点皮。', ask: '先做什么？', opt: ['贴创可贴', '肥皂水冲洗', '没流血，不管'], yes: 1, key: '冲水',
    sit: '被猫狗咬了、抓了', at: 163.88, way: [['肥皂加流动的水，冲 15 分钟', '看着表，冲满'], ['别包扎', '让伤口敞着'], ['马上去打狂犬疫苗', '狂犬病一旦发病，几乎百分之百致命；冲洗加疫苗，能防住它']], no: '破一点皮也算。没流血，也要冲，也要打针。' },
  { u: '三周', t: 184.21, say: '停电六小时了。冰箱冷藏室里，有昨晚的剩菜。', ask: '还能吃吗？', opt: ['闻着没坏就吃', '热透了再吃', '扔掉'], yes: 2, key: '扔掉',
    sit: '停电了', at: 211.04, act: '少开冰箱', way: [['冷藏室，4 小时内吃完', '超过 4 小时，剩菜和肉就扔掉'], ['冷冻室，先别开门', '满满一箱，能撑大约 48 小时'], ['罐头和干粮，留到最后', '它们不怕停电']], no: '别靠闻：让人生病的细菌闻不出来，有些毒素热透了也去不掉。' },
  { u: '三个月', t: 218.21, say: '地震以后，你被困在屋里。手机没电，外面很静。', ask: '怎么让人找到你？', opt: ['一直大声喊', '隔一会儿敲几下', '不动，等着'], yes: 1, key: '敲三下',
    sit: '被困住了', at: 225.46, way: [['敲管子，或者敲墙', '三下一组；有哨子就吹哨子'], ['停一分钟，再来三下', '省下力气，也听听外面'], ['天黑了，用光闪三下', '听见有人来了，再喊']], no: '别一直喊，会吸进灰尘，很快就没力气。' }];
const way = q => `<ol class="way">${q.way.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ol><p class="dont"><span>${q.no}</span></p>`;
const LIFE = ['', '三秒', '三分钟', '三小时', '三天', '三周', '三个月'], stage = $('#stage'); let timer = [], since = 0;
const rungs = () => `<ol class="rungs">${Q.map((q, i) => `<li class="${i < S.got.length ? (S.got[i] ? 'yes' : 'no') : ''}${i === S.q && S.phase !== 'end' ? ' now' : ''}"><span>${q.u}</span></li>`).join('')}</ol>`;
const opts = q => `<ol class="opt">${q.opt.map((o, i) => `<li><button type="button" data-o="${i}" id="o${i}"><b>${'ABC'[i]}</b>${o}</button></li>`).join('')}</ol>`;
function draw(focus) {
  timer.forEach(clearTimeout); timer = []; const q = Q[S.q], no = S.phase === 'said' && !S.got[S.q]; let h = '';
  if (S.phase === 'read') h = `<p class="tag">${q.u}</p><h3 tabindex="-1"><span>${q.say}</span><span>${q.ask}</span></h3><button type="button" id="ready">${$('#slow').checked ? '看选项' : '看清了，三秒开始'}</button>`;
  if (S.phase === 'ask') h = `<p class="tag">${q.u}</p><h3><span>${q.ask}</span></h3>${opts(q)}${$('#slow').checked ? '' : `<div class="clock" role="timer">${mark(3)}秒</div>`}`;
  if (S.phase === 'said') h = `<p class="tag">${mark(no ? 4 : 3, 'mark san')}${no ? (S.pick < 0 ? '三秒过了，没答' : `你选了「${q.opt[S.pick]}」`) : '答对了'}</p><strong tabindex="-1">${q.key}</strong>${way(q)}<div class="acts"><button type="button" id="next">${S.q < 6 ? '下一题' : '看看能活多久'}</button><button type="button" class="plain" id="again">片子里这一段</button></div>`;
  if (S.phase === 'end') {
    const n = Math.min(6, S.got.filter(Boolean).length), miss = Q.map((q, i) => [q, i]).filter(([, i]) => !S.got[i]);
    h = `<p class="tag">七道题，答对 ${S.got.filter(Boolean).length} 道</p><h3 tabindex="-1"><span>${n ? '你能活' : '三秒都没撑过'}</span></h3>${n ? `<div class="clock">${mark(3)}<strong>${LIFE[n].slice(1)}</strong></div>` : ''}` +
      (miss.length ? `<p class="why">差在这${miss.length > 1 ? '几' : '一'}步：</p><ul class="misses">${miss.map(([q, i]) => `<li><span>${q.u}</span><b>${q.key}</b><button type="button" class="plain" data-w="${i}">看三步</button></li>`).join('')}</ul>` : '<p class="why">七道全对。现在去把它们写成你家的答案。</p>') +
      `<div class="acts"><button type="button" id="redo">再考一次</button><a href="#home">写我家的清单</a></div>`;
  }
  stage.className = no ? 'wrong' : ''; stage.innerHTML = `<img src="img/q${S.phase === 'end' ? 8 : S.q + 1}.jpg" alt="" width="1600" height="670"><div class="card">${h}</div>`; const old = $('#retest .rungs'); if (old) old.outerHTML = rungs(); else stage.insertAdjacentHTML('afterend', rungs());
  if (S.phase === 'ask' && !$('#slow').checked) { knocks(1); [2, 1, 0].forEach((n, i) => timer.push(setTimeout(() => { $('.clock .mark').dataset.n = n; if (n) knocks(1); else timer.push(setTimeout(() => answer(-1), 160)); }, 1000 * (i + 1)))); }
  if (focus) $('h3[tabindex],strong[tabindex]', stage)?.focus({ preventScroll: true }); keep();
}
function answer(i) { if (S.phase !== 'ask') return; S.pick = i; S.got[S.q] = i === Q[S.q].yes; S.phase = 'said'; knocks(S.got[S.q] ? 3 : 4, .22); draw(true); }
stage.onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'ready') { S.phase = 'ask'; since = performance.now(); draw(); $('#o0').focus({ preventScroll: true }); }
  else if (b.dataset.o) { if (performance.now() - since > 250) answer(+b.dataset.o); }                    // the second half of a double click is not an answer
  else if (b.id === 'again') watch(Q[S.q].t);
  else if (b.dataset.w) look(+b.dataset.w, true);
  else if (b.id === 'next') { if (S.q < 6) { S.q++; S.phase = 'read'; } else S.phase = 'end'; draw(true); }
  else if (b.id === 'redo') { Object.assign(S, { q: 0, got: [], phase: 'read', pick: -1 }); draw(true); }
};
addEventListener('keydown', e => { const i = 'abc123'.indexOf(e.key.toLowerCase()); if (S.phase === 'ask' && e.key.length === 1 && i >= 0 && !/INPUT/.test(e.target.tagName)) answer(i % 3); });
$('#slow').onchange = () => { if (S.phase === 'read' || S.phase === 'ask') { S.phase = 'read'; draw(); } };

/* ---------------------------------------------------------------- what to do: pick what happened, see the three steps */
const panel = document.createElement('article'), still = matchMedia('(prefers-reduced-motion:reduce)'); panel.id = 'way';
$('#look').innerHTML = Q.map((q, i) => `<button type="button" class="sit" data-i="${i}" aria-controls="way"><span>${q.u}</span>${q.sit}</button>`).join('');
const near = new IntersectionObserver(([e]) => { const c = $('video', panel); if (!c) return; if (e.isIntersecting && !still.matches) c.play().catch(() => {}); else c.pause(); }, { rootMargin: '120px' });
function look(i, go) {
  S.w = i; const q = Q[i], b = $(`.sit[data-i="${i}"]`); $$('.sit').forEach(x => x.setAttribute('aria-expanded', x === b)); b.after(panel);
  panel.innerHTML = `<video muted loop playsinline preload="none" poster="img/q${i + 1}.jpg" src="clip/${i + 1}.mp4" width="1280" height="536" aria-hidden="true"${still.matches ? ' controls' : ''}></video><div><strong>${q.act || q.key}</strong>${q.lead ? `<p class="lead">${q.lead}</p>` : ''}${way(q)}<button type="button" class="plain" data-t="${q.at}">在片子里看</button></div>`;
  near.unobserve(panel); near.observe(panel); if (go) { $('#ways').scrollIntoView(); b.focus({ preventScroll: true }); } keep();
}
$('#look').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.t) watch(+b.dataset.t); else { const y = b.getBoundingClientRect().top; look(+b.dataset.i); scrollBy({ top: b.getBoundingClientRect().top - y, behavior: 'instant' }); } };

/* ---------------------------------------------------------------- the tank */
const P = [['拔掉电源', '电源已拔'], ['关上进水阀', '进水阀已关'], ['打开热水龙头', '热水龙头已开'], ['打开泄水阀', '泄水阀已开']], tank = $('#tank'), step = $('#step');
let level = 1, run = 0;
tank.innerHTML = `
<defs>
  <pattern id="tile" width="95" height="80" patternUnits="userSpaceOnUse"><path d="M0 0H95M0 0V80" stroke="#1b5470" stroke-width="2.5"/></pattern>
  <linearGradient id="enamel" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".5" stop-color="#e8eeef"/><stop offset="1" stop-color="#a9b8bd"/></linearGradient>
  <linearGradient id="wet" x2="0" y2="1"><stop stop-color="#69d2f7"/><stop offset="1" stop-color="#1279b6"/></linearGradient>
  <linearGradient id="brass" x2="1"><stop stop-color="#8f7a48"/><stop offset=".4" stop-color="#f0dca0"/><stop offset="1" stop-color="#7b683b"/></linearGradient>
  <clipPath id="in"><rect x="102" y="80" width="456" height="144" rx="62"/></clipPath><clipPath id="pail"><path d="M288 506h156l-17 106H305z"/></clipPath>
</defs>
<rect width="760" height="640" fill="url(#tile)"/><path d="M0 616H760V640H0z" fill="#082a3b"/><ellipse cx="366" cy="616" rx="112" ry="9" fill="#051d2a"/>
<path d="M84 262h500l26 34H120z" fill="#082a3b" opacity=".55"/>
<path d="M590 168c50 0 40-44 78-44" fill="none" stroke="#dfe7ea" stroke-width="7" id="cord"/>
<rect x="180" y="250" width="20" height="136" fill="url(#brass)"/><rect x="460" y="250" width="20" height="262" fill="url(#brass)"/><rect x="177" y="264" width="26" height="16" rx="3" fill="#ff4a37"/><rect x="457" y="264" width="26" height="16" rx="3" fill="#2f9be0"/><rect x="444" y="506" width="52" height="14" rx="4" fill="#d5dcde"/>
<rect x="70" y="46" width="520" height="212" rx="92" fill="url(#enamel)"/><rect x="96" y="74" width="468" height="156" rx="68" fill="#93a4aa"/>
<g clip-path="url(#in)"><rect x="100" y="78" width="462" height="150" fill="#072231"/><g id="lake"><rect x="100" y="84" width="462" height="160" fill="url(#wet)"/><path d="M100 84h462" stroke="#c9f1ff" stroke-width="4"/></g><path id="rod" d="M560 196H210q-14 0-14-12t14-12h350" fill="none" stroke="#ff7038" stroke-width="8"/><g id="air" fill="#d9f5ff"></g></g>
<text x="150" y="150" id="left" style="font:900 44px var(--serif)">60 升</text>
<g class="part" data-p="0"><rect class="hit" x="634" y="70" width="112" height="140" rx="8"/><rect x="652" y="86" width="76" height="76" rx="8" fill="#f4f7f8"/><path d="M676 112l-8 12M704 112l8 12M690 134v12" stroke="#33434b" stroke-width="5"/><g id="plug" class="turn"><rect x="668" y="102" width="44" height="44" rx="9" fill="#33434b"/><path d="M680 124h20" stroke="#ff7038" stroke-width="6" id="lamp"/></g><text x="690" y="200" text-anchor="middle">电源</text></g>
<g class="part" data-p="1"><rect class="hit" x="440" y="404" width="230" height="78" rx="8"/><rect x="448" y="416" width="44" height="54" rx="6" fill="url(#brass)"/><g id="inlet" class="turn" style="transform-origin:470px 443px"><rect x="462" y="400" width="16" height="86" rx="8" fill="#2f9be0"/></g><text x="526" y="454">进水阀</text></g>
<g class="part" data-p="2"><rect class="hit" x="36" y="356" width="196" height="148" rx="8"/><path d="M212 392h-92q-22 0-22 22v18" fill="none" stroke="#dce5e8" stroke-width="24"/><circle cx="190" cy="392" r="22" fill="#eef3f4"/><g id="tap" class="turn" style="transform-origin:190px 392px"><rect x="182" y="350" width="16" height="46" rx="8" fill="#ff4a37"/></g><text x="52" y="488">热水龙头</text></g>
<g class="part" data-p="3"><rect class="hit" x="392" y="300" width="278" height="78" rx="8"/><rect x="388" y="331" width="70" height="18" fill="#cdb878"/><rect x="446" y="314" width="48" height="52" rx="6" fill="url(#brass)"/><g id="drain" class="turn" style="transform-origin:482px 326px"><rect x="478" y="319" width="58" height="13" rx="6" fill="#ff4a37"/></g><text x="548" y="350">泄水阀</text></g>
<path d="M396 340q-34 0-34 40v118" fill="none" stroke="#cfd9dc" stroke-width="18"/><path id="flow" d="M396 340q-34 0-34 40v230" fill="none" stroke="#69d2f7" stroke-width="8" stroke-dasharray="26 10" opacity="0"/>
<path d="M288 506h156l-17 106H305z" fill="#c21d10"/><g clip-path="url(#pail)"><rect id="fill" x="280" y="612" width="180" height="110" fill="url(#wet)"/></g><path d="M282 506h168" stroke="#ff6a5a" stroke-width="9" stroke-linecap="round"/>
<text x="366" y="578" id="got" text-anchor="middle" style="font:900 38px var(--serif)">0 升</text>`;
function pipes() {
  const [p, i, t, d] = S.tank, set = (id, s) => { $(id).style.transform = s; };
  set('#plug', p ? 'translate(-4px,196px) rotate(14deg)' : ''); $('#plug').style.transformOrigin = '690px 124px'; $('#cord').setAttribute('d', p ? 'M590 168c60 20 10 150 78 152' : 'M590 168c50 0 40-44 78-44'); $('#lamp').style.opacity = p ? .15 : 1; $('#rod').setAttribute('stroke', p ? '#5a6b73' : '#ff7038');
  set('#inlet', i ? 'rotate(90deg)' : ''); set('#tap', t ? 'rotate(-62deg)' : ''); set('#drain', d ? 'rotate(-48deg)' : '');
  $('#valves').innerHTML = P.map((n, k) => `<button type="button" id="p${k}" data-p="${k}" aria-pressed="${!!S.tank[k]}">${n[S.tank[k]]}</button>`).join('');
  $('#lake').setAttribute('transform', `translate(0 ${(1 - level) * 146})`); $('#left').textContent = `${Math.round(level * 60)} 升`; $('#got').textContent = `${60 - Math.round(level * 60)} 升`; $('#fill').setAttribute('y', 612 - (1 - level) * 96); $('#refill').hidden = !S.tank.some(Boolean); keep();
}
const say = (b, s = '', no = false) => { step.className = no ? 'no' : ''; step.innerHTML = `<b>${b}</b>${s}`; };
function turn(k) {
  const [p, i, t, d] = S.tank; if (S.tank[k]) return;
  if (k && !p) { knocks(4, .2); return say('先断电', '水放掉以后，加热管要是还通着电，就会干烧。所以第一步永远是拔电源，或者拉下空气开关。', true); }
  if (k > 1 && !i) { knocks(4, .2); return say('先关进水阀', '停水的时候，管道里的脏水可能倒流进水箱，把这六十升好水也弄脏。', true); }
  S.tank[k] = 1; knocks(1); pipes();
  if (S.tank[2] && S.tank[3]) { say('水来了', '空气从热水龙头进去，水才从泄水阀出来。'); return pour(); }
  if (k === 0) say('断电了，加热管暗了', '下一步，别让外面的水进来。');
  if (k === 1) say('水箱和外面隔开了', '里面的六十升是你的。现在，怎么把它放出来？');
  if (k === 2) say('空气能进去了', '还差出水的口：水箱最低处的那个阀。');
  if (k === 3) say('只滴了几滴', '拧开了却流不动：空气进不去，水就出不来。再打开一个热水龙头。');
}
function pour() {
  const id = ++run, t0 = performance.now(), T = matchMedia('(prefers-reduced-motion:reduce)').matches ? 400 : 5200; $('#flow').setAttribute('opacity', 1);
  $('#air').innerHTML = Array.from({ length: 9 }, (_, i) => `<circle cx="${186 + i % 3 * 9}" r="${4 + i % 3 * 2}"/>`).join(''); const air = $$('#air circle');
  requestAnimationFrame(function f(now) {
    if (id !== run) return; const k = Math.min(1, (now - t0) / T); level = 1 - k; $('#lake').setAttribute('transform', `translate(0 ${k * 146})`); $('#left').textContent = `${Math.round(level * 60)} 升`; $('#got').textContent = `${60 - Math.round(level * 60)} 升`; $('#fill').setAttribute('y', 612 - k * 96); $('#flow').setAttribute('stroke-dashoffset', -now / 5);
    air.forEach((c, i) => c.setAttribute('cy', 226 - (now / 7 + i * 31) % Math.max(20, 150 * (1 - k))));
    if (k < 1) return requestAnimationFrame(f); $('#flow').setAttribute('opacity', 0); $('#air').innerHTML = ''; knocks(3, .22); say('六十升，一个人够用十五天', '刚断电的水很烫，先晾凉。喝之前烧开 1 分钟，海拔 2000 米以上烧 3 分钟。以后来水了，先开进水阀，等龙头出水，再通电。'); pipes();
  });
}
tank.onclick = $('#valves').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { turn(+b.dataset.p); if (b.id) $('#' + b.id)?.focus({ preventScroll: true }); } };
for (const ev of ['pointerover', 'pointerout']) $('#valves').addEventListener(ev, e => { const b = e.target.closest('[data-p]'); if (b) $(`#tank [data-p="${b.dataset.p}"]`).classList.toggle('hot', ev === 'pointerover'); });
const refill = () => { run++; level = 1; S.tank = [0, 0, 0, 0]; $('#flow').setAttribute('opacity', 0); $('#air').innerHTML = ''; say('第一步，先动哪个？', '直接点图上的开关，或者点下面的按钮。'); pipes(); };
$('#refill').onclick = refill;

/* ---------------------------------------------------------------- the page for the fridge */
const F = $$('#sheet input'), N = { people: 3, days: 3 }, KEY = 'three-sheet';
const store = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...N, ...Object.fromEntries(F.map(f => [f.id, f.value])) })); } catch {} };
const load = d => { for (const k in N) if (Number.isInteger(d?.[k])) N[k] = Math.max(1, Math.min(k === 'people' ? 12 : 30, d[k])); F.forEach(f => { f.value = typeof d?.[f.id] === 'string' ? d[f.id] : ''; }); sums(); };
function sums() {
  const l = N.people * N.days * 4, n = Math.ceil(l / 5), few = Math.min(n, 24); $('#people').textContent = N.people; $('#days').textContent = N.days; $('#litres').textContent = `${l} 升`;
  $('#pails').innerHTML = '<svg viewBox="0 0 24 28" aria-hidden="true"><path d="M8 1h8v4h-8zM3 9q0-4 5-4h8q5 0 5 4v16q0 2-2 2H5q-2 0-2-2z" fill="#1279b6"/></svg>'.repeat(few) + `<span>${n > few ? '…… ' : ''}${n} 个 5 升的桶</span>`;
}
$('#sheet').onclick = e => { const b = e.target.closest('[data-n]'); if (!b) return; const k = b.dataset.n; N[k] = Math.max(1, Math.min(k === 'people' ? 12 : 30, N[k] + +b.dataset.d)); sums(); store(); };
$('#sheet').oninput = store; $('#sheet').onsubmit = e => e.preventDefault();
const val = id => $('#' + id).value.trim() || '＿＿＿＿＿＿', done = s => { $('#done').textContent = s; };
const lines = () => [
  ['三秒', '斜着走', `人群里别跟着跑，也别逆着挤，双手护在胸前。走散了，就在 ${val('f-meet')} 碰头。`],
  ['三分钟', '走楼梯', `停电、着火都不坐电梯。地震先躲到桌下，护住头，停了再走楼梯。离家门最近的楼梯在 ${val('f-stairs')} 。`],
  ['三小时', '关灯', `反锁，顶门，遮窗，手机静音。手电、充电宝、哨子放在 ${val('f-kit')} 。`],
  ['三天', '存水', `${N.people} 个人 × ${N.days} 天 × 4 升 = ${N.people * N.days * 4} 升。热水器取水：断电，关进水阀，开热水龙头和泄水阀，烧开 1 分钟。进水阀在 ${val('f-valve')} 。`],
  ['附加题', '冲水', `被咬、被抓：肥皂加流动的水冲 15 分钟，别包扎，马上打疫苗。最近的犬伤门诊是 ${val('f-clinic')} 。`],
  ['三周', '别出门', `停电后，冷藏 4 小时内吃完，冷冻满箱约 48 小时，罐头最后。每天要吃的药，备够 ${val('f-pills')} 。`],
  ['三个月', '找到人', `互相联系不上，就都发短信给外地的 ${val('f-who')} ，号码 ${val('f-tel')} 。被困时，敲三下，停一分钟，再敲三下。`]];
const CALLS = '报警 110　火警 119　急救 120　短信报警 12110 加区号后三位';
$('#copy').onclick = async () => { const t = ['我家的答案', ...lines().map(l => `【${l[0]}】${l[1]}：${l[2]}`), CALLS].join('\n'); try { await navigator.clipboard.writeText(t); done('复制好了，去群里粘贴。'); } catch { done('这里不让复制，用「存成图片」。'); } };
let gone = null;
$('#wipe').onclick = e => { const b = e.currentTarget; if (gone) { load(gone); gone = null; b.textContent = '清空'; done('都回来了。'); } else { gone = { ...N, ...Object.fromEntries(F.map(f => [f.id, f.value])) }; load({ people: 3, days: 3 }); b.textContent = '撤销'; done('清空了。'); } store(); };
const serif = '"Noto Serif SC","Songti SC",STSong,serif', sans = '"Noto Sans SC","PingFang SC",sans-serif';
const faces = all => Promise.race([Promise.all([['900', 'Serif'], ['500', 'Sans'], ['700', 'Sans']].map(([w, f]) => document.fonts.load(`${w} 40px "Noto ${f} SC"`, all))), new Promise(k => setTimeout(k, 4000))]).catch(() => {});
async function give(b, make, filename, box, tell, thanks) {
  b.disabled = true; tell('正在画……');
  try {
    const f = await make(), i = $('img', box); if (i.src) URL.revokeObjectURL(i.src); i.src = URL.createObjectURL(f); box.hidden = false; const d = await saver; if (!d) { tell('画好了，在下面。长按就能保存。'); return; }
    await d.save({ filename, data: f }); tell(thanks);
  } catch (x) { tell(x?.code === 'declined' ? '没有存。图片还在下面。' : '画好了，在下面。长按就能保存。'); } finally { b.disabled = false; }
}
async function poster() {
  const W = 1654, H = 2339, c = document.createElement('canvas'), g = c.getContext('2d'), L = lines(); c.width = W; c.height = H; const all = L.flat().join('') + CALLS + '我家的答案';
  await faces(all);
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.lineCap = 'round'; g.lineWidth = 15; [['M14 4l120 1.4', '#101417'], ['M36 42h82', '#101417'], ['M0 79l149 2', '#101417'], ['M8 118h134', '#e02a1c']].forEach(([d, s]) => { g.save(); g.translate(136, 112); g.scale(1.4, 1.4); g.lineWidth = 9; g.strokeStyle = s; g.stroke(new Path2D(d)); g.restore(); });
  g.fillStyle = '#101417'; g.textBaseline = 'alphabetic'; g.font = `900 112px ${serif}`; g.fillText('我家的答案', 420, 262); let y = 356;
  const wrap = (s, x, w, lh) => { let l = '', n = 0; for (const t of s.match(/[\d.+()\-]+|[a-zA-Z]+|＿+|[^]/gu) || []) { if (g.measureText(l + t).width > w && !/[，。：、」）]/.test(t)) { g.fillText(l, x, y + n++ * lh); l = t.trimStart(); } else l += t; } g.fillText(l, x, y + n * lh); return n + 1; };
  const gap = 1690 / 7;
  for (const [u, k, s] of L) { const top = y; g.fillStyle = '#c4cbce'; g.fillRect(130, top - 6, W - 260, 3); g.fillStyle = '#465058'; g.font = `500 38px ${sans}`; g.fillText(u, 130, top + 66); g.fillStyle = '#101417'; g.font = `900 62px ${serif}`; g.fillText(k, 130, top + 142); g.font = `400 44px ${sans}`; y = top + 66; wrap(s, 420, W - 550, 64); y = top + gap; }
  g.fillStyle = '#101417'; g.fillRect(130, y, W - 260, 8); g.font = `700 42px ${sans}`; g.fillText(CALLS, 130, y + 84, W - 260); g.font = `400 34px ${sans}`; g.fillStyle = '#465058'; g.fillText('冰箱上贴一张，手机里存一张。每半年看一次：水换新，药没过期，电池有电。', 130, y + 150, W - 260);
  return new Promise(k => c.toBlob(k, 'image/png'));
}
$('#save').onclick = e => give(e.currentTarget, poster, '我家的答案.png', $('#shot'), done, '存好了，发到家里的群里吧。');
const saver = Promise.race([Promise.resolve(self.claude?.use?.('downloads')).catch(() => null), new Promise(k => setTimeout(k, 20000, null))]);

/* ---------------------------------------------------------------- the seven on one long picture, for the day there is no network */
async function card() {
  const W = 1080, X = 60, R = W - X, c = document.createElement('canvas'), g = c.getContext('2d'), ops = [], plain = t => t.replace(/<[^>]+>/g, ''); let y = 300;
  await faces(JSON.stringify(Q) + CALLS + '遇到事，该怎么办？出自短片《三》');
  const put = (t, x, yy, font, col, align = 'left') => ops.push(() => { g.font = font; g.fillStyle = col; g.textAlign = align; g.fillText(t, x, yy); });
  const text = (t, x, font, col, lh) => { g.font = font; let l = ''; for (const w of t.match(/[\d.+()\-]+|[a-zA-Z]+|[^]/gu)) { if (l && g.measureText(l + w).width > R - x && !/[，。：、；」）？]/.test(w)) { const m = l.match(/^(.*[，。：；])([^，。：；]*)$/), cut = m && m[1].length > l.length * .4; put(cut ? m[1] : l, x, y, font, col); y += lh; l = ((cut ? m[2] : '') + w).trimStart(); } else l += w; } put(l, x, y, font, col); return g.measureText(l).width; };
  const F = { sit: `900 58px ${serif}`, step: `700 40px ${sans}`, more: `500 31px ${sans}`, no: `500 34px ${sans}` };
  for (const q of Q) {
    const top = y; ops.push(() => { g.fillStyle = '#39434a'; g.fillRect(X, top - 74, R - X, 2); }); y += 14;
    put(q.sit, X, y, F.sit, '#f4f6f8'); put(q.act || q.key, R, y, F.sit, '#ffb454', 'right'); y += 66;
    if (q.lead) { text(q.lead, X, F.more, '#aab4ba', 44); y += 58; }
    q.way.forEach(([a, b, k], i) => {
      const cy = y - 14; ops.push(() => { g.fillStyle = '#ffb454'; g.beginPath(); g.arc(X + 24, cy, 24, 0, 7); g.fill(); g.font = `700 32px ${sans}`; g.fillStyle = '#12181b'; g.textAlign = 'center'; g.fillText(i + 1, X + 24, cy + 12); });
      const n = plain(k || b), w = text(a, X + 72, F.step, '#f4f6f8', 54); g.font = F.more; if (X + 72 + w + 24 + g.measureText(n).width <= R) put(n, X + 96 + w, y, F.more, '#aab4ba'); else { y += 46; text(n, X + 72, F.more, '#aab4ba', 42); } y += 64;
    });
    const cy = y - 12; ops.push(() => { g.strokeStyle = '#ff5a45'; g.lineWidth = 7; g.lineCap = 'round'; g.stroke(new Path2D(`M${X + 12} ${cy - 12}l24 24M${X + 36} ${cy - 12}l-24 24`)); }); text(q.no, X + 72, F.no, '#f4f6f8', 48); y += 146;
  }
  const end = y; c.width = W; c.height = end + 150; g.fillStyle = '#12181b'; g.fillRect(0, 0, W, c.height); g.textBaseline = 'alphabetic';
  g.strokeStyle = '#f4f6f8'; g.lineWidth = 9; g.lineCap = 'round'; for (const m of ['M14 4l120 1.4', 'M36 42h82', 'M0 79l149 2']) { g.save(); g.translate(X, 104); g.stroke(new Path2D(m)); g.restore(); }
  g.font = `900 84px ${serif}`; g.fillStyle = '#f4f6f8'; g.fillText('遇到事，该怎么办？', 262, 178); ops.forEach(f => f());
  g.textAlign = 'left'; g.fillStyle = '#ffb454'; g.fillRect(0, end - 84, W, 234); g.fillStyle = '#12181b'; g.font = `900 62px ${sans}`; g.fillText('报警 110　火警 119　急救 120', X, end + 6, R - X); g.font = `700 36px ${sans}`; g.fillText('不方便说话，发短信到 12110，末尾加上区号后三位', X, end + 74, R - X); g.font = `500 28px ${sans}`; g.fillText('出自短片《三》', X, end + 122);
  return new Promise(k => c.toBlob(k, 'image/png'));
}
$('#keep').onclick = e => give(e.currentTarget, card, '遇到事该怎么办.png', $('#card'), t => { $('#kept').textContent = t; }, '存好了，在手机相册里也放一份。');

/* ---------------------------------------------------------------- where it comes from */
$('#refs').innerHTML = [
  ['人群里：斜着走，双手护胸，别喊叫', '深圳市应急避险指南', 'https://www.sz.gov.cn/ztfw/jyly/wyw/ywzsk/content/post_11857592.html'],
  ['人群里：保住呼吸的空间', 'CGTN，人群挤压专家访谈', 'https://newsus.cgtn.com/news/2022-11-17/How-to-survive-a-crowd-crush-1f1abNkOhCU/index.html'],
  ['高楼着火：别往上跑，楼道有烟就退回去', '中国日报网转载央视新闻', 'https://cn.chinadaily.com.cn/a/202511/28/WS69290c5fa310942cc4993d2a.html'],
  ['地震、火灾、停电不坐电梯', '中国政府网', 'https://www.gov.cn/gzdt/att/att/site1/20121114/782bcb8888aa120d312f01.pdf'],
  ['地震：晃的时候就近躲，护住头，停了再疏散', '新华网', 'https://www.news.cn/yjfw/20261030/525c6f6562344d4d80347c85927a1dbd/c.html'],
  ['躲避：锁门，顶门，关灯，静音', '宾夕法尼亚州政府 Ready PA', 'https://www.pa.gov/agencies/ready/hazards/attacks'],
  ['12110 短信报警', '澎湃新闻', 'https://m.thepaper.cn/baijiahao_15119271'],
  ['黑夜里，约 2.6 公里外能看见烛光', 'arXiv:1507.06270', 'https://arxiv.org/abs/1507.06270'],
  ['每人每天约 4 升水，至少存三天', '美国疾控中心', 'https://cdc.gov/water-emergency/about/how-to-create-and-store-an-emergency-water-supply.html'],
  ['热水器取水的顺序', '美国联邦应急管理署（存档）', 'https://webarchive.library.unt.edu/web/20090116002607/http://www.fema.gov/rebuild/recover/foodandwater.shtm'],
  ['烧开 1 分钟，高海拔 3 分钟', '美国疾控中心', 'https://www.cdc.gov/water-emergency/about/how-to-find-clean-water-in-an-emergency.html'],
  ['停电后：冷藏 4 小时，冷冻满箱 48 小时', '美国疾控中心', 'https://www.cdc.gov/food-safety/foods/keep-food-safe-after-emergency.html'],
  ['被咬被抓：肥皂和流动水冲 15 分钟，尽快打疫苗', '世界卫生组织', 'https://www.who.int/news-room/fact-sheets/detail/rabies'],
  ['咬伤后别急着包扎', '光明网', 'https://m.gmw.cn/2026-07/15/content_1304532996.htm'],
  ['求救信号三下一组', 'Field & Stream', 'https://www.fieldandstream.com/survival/what-is-the-international-emergency-signal-for-distress'],
  ['被困：敲管子或墙，喊是最后的办法', '美国联邦应急管理署', 'https://www.fema.gov/sites/default/files/documents/fema_b-526-eq-safety-checklist.pdf'],
  ['约好碰头的地方和外地联系人，先发短信', 'Ready.gov', 'https://www.ready.gov/sites/default/files/2020-03/family-emergency-communication-planning-document.pdf'],
  ['三分钟、三小时、三天、三周', '维基百科，三的法则', 'https://en.wikipedia.org/wiki/Rule_of_threes_(survival)'],
  ['用丧尸教人备灾', '美国疾控中心，2011（存档）', 'https://webarchive.library.unt.edu/web/20121014044516/http://www.cdc.gov/phpr/zombies.htm']
].map(([a, b, u]) => `<li><span>${a}</span><a href="${u}">${b.replace('&', '&amp;')}</a></li>`).join('');

/* ---------------------------------------------------------------- pick up where a reload left off */
function boot(d) {
  if (d && Array.isArray(d.got)) Object.assign(S, { q: d.q | 0, got: d.got, pick: d.pick, phase: d.phase === 'ask' ? 'read' : d.phase, at: +d.at || 0, w: d.w | 0 });
  if (S.at > 3 && S.at < LENGTH - 5) $('#go').lastChild.textContent = '接着放';
  draw(); look(S.w); refill(); let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {} load(saved);
}
boot(hot?.data); hot?.ready?.(d => { if (d?.got) boot(d); });
}
