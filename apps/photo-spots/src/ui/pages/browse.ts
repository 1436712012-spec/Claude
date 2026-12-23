// 浏览页：光线班次表（首页）、景点、机位卡。三页共用一条光带：拨到哪一刻，画面、班次、太阳就跟到哪一刻。
import { INTENT_LABEL, WINDOW_LABEL } from '../../engine/light.ts';
import { PHONE_HEIGHT_LABEL, PHONE_HEIGHT_M } from '../../engine/guidance.ts';
import { buildTarget } from '../../engine/shot.ts';
import { POSE_LABEL } from '../../engine/body.ts';
import { formatDistance } from '../../engine/geo.ts';
import { navigationLinks } from '../../engine/links.ts';
import { dateIn } from '../../engine/tz.ts';
import type { ShotCard, Spot } from '../../data/spots.ts';
import { SPOTS, findCard, findSpot, landmarkDistance } from '../../data/spots.ts';
import { renderShot } from '../../sim/reference.ts';
import { clock } from '../clock.ts';
import { h, mount } from '../dom.ts';
import type { Flap } from '../flap.ts';
import { flap } from '../flap.ts';
import { lightRibbon } from '../light-ribbon.ts';
import type { Departure, NextWindow } from '../lightinfo.ts';
import { cardWindows, countdown, departureStatus, departures, localClock, localDay, nextGoodWindow, windowText } from '../lightinfo.ts';
import { sceneStage } from '../scene-stage.ts';
import { pitchText, planFigure, sideFigure } from '../staging-figure.ts';
import { drawOverlay, headingPhrase, sunDial } from '../widgets.ts';

type Dispose = () => void;
const FOLLOW_MS = 20000;
const cityOf = (spot: Spot) => spot.area.split(' · ')[0];

const renderCache = new Map<string, string>();
/** 示意图按 10 分钟分桶缓存：天色变化很慢，没必要每次进页面都重画 */
function shotImage(spot: Spot, card: ShotCard, ms: number, longSide: number, person = true): string {
  const key = `${card.id}:${Math.floor(ms / 600000)}:${longSide}:${person}`;
  let url = renderCache.get(key);
  if (!url) {
    url = renderShot(spot, card.spec, ms, longSide, { person }).toDataURL('image/jpeg', 0.86);
    renderCache.set(key, url);
  }
  return url;
}

const midOf = (nw: NextWindow) => (nw.window.startMs + nw.window.endMs) / 2;

/** 示意图的拍摄时刻：正在可拍窗口就用现在，否则用下一个窗口的中点——让卡片展示「该有的样子」 */
function showcaseTime(spot: Spot, card: ShotCard, now: number): number {
  const nw = nextGoodWindow(spot, card, now);
  if (!nw) return now;
  return nw.state === 'now' ? now : midOf(nw);
}

const inWindow = (spot: Spot, card: ShotCard, ms: number) => cardWindows(spot, card, localDay(spot, ms)).some((w) => ms >= w.startMs && ms < w.endMs);
const marksOf = (spot: Spot, cards: ShotCard[]) => cards.map((c) => ({ windows: (day: ReturnType<typeof localDay>) => cardWindows(spot, c, day) }));

/** 光带所指时刻的说法：没拨动时是「此刻」，拨动后是「假如」 */
function whenText(spot: Spot, ms: number, following: boolean): string {
  if (following) return `${cityOf(spot)}时间，此刻`;
  const a = dateIn(spot.timeZone, ms);
  const b = dateIn(spot.timeZone, clock.now());
  const days = Math.round((Date.UTC(a.y, a.m - 1, a.d) - Date.UTC(b.y, b.m - 1, b.d)) / 86400000);
  const day = days === 0 ? '今天' : days === 1 ? '明天' : `${a.m} 月 ${a.d} 日`;
  return `假如${days > 1 ? ' ' : ''}${day}这时到`;
}

/** 光带下方的读数条：大号时刻 + 说明 + 右侧动作 */
function readout() {
  const time = flap('rd-time');
  const when = h('div', { class: 'rd-when' });
  const line = h('div', { class: 'rd-line' });
  const back = h('button', { class: 'rd-back', hidden: true }, '回到此刻');
  const action = h('div', { class: 'rd-action' });
  return { el: h('div', { class: 'readout' }, h('div', { class: 'rd-clock' }, time.el, when), h('div', { class: 'rd-text' }, line, back), action), time, when, line, back, action };
}

// ———————————————— 首页：光线班次表 ————————————————

interface Row {
  el: HTMLButtonElement;
  time: Flap;
  sub: HTMLElement;
  title: Flap;
  place: HTMLElement;
  status: Flap;
}

function boardRow(onPick: () => void): Row {
  const time = flap('bd-time');
  const sub = h('span', { class: 'bd-sub' });
  const title = flap('bd-title');
  const place = h('span', { class: 'bd-sub' });
  const status = flap('bd-status');
  const el = h('button', { class: 'bd-row', type: 'button', onclick: onPick }, h('span', { class: 'bd-when' }, time.el, sub), h('span', { class: 'bd-what' }, title.el, place), status.el);
  return { el, time, sub, title, place, status };
}

export function homePage(root: HTMLElement): Dispose {
  let city = '全部';
  let following = true;
  let list: Departure[] = [];
  let picked: Departure;
  const stage = sceneStage('选中机位在所选时刻的示意画面');
  const rd = readout();
  const ribbon = lightRibbon({ onChange: paint, onSettle: (ms) => fillBoard(ms) });
  const board = h('div', { class: 'board', role: 'group', 'aria-label': '光线班次' });
  const basis = h('p', { class: 'bd-basis' });
  const rows: Row[] = [];
  const cities = ['全部', ...new Set(SPOTS.map(cityOf))];
  const tabs = h('div', { class: 'bd-tabs' }, ...cities.map((c) => h('button', { type: 'button', 'aria-pressed': String(c === city), onclick: () => pickCity(c) }, c)));

  const spots = () => (city === '全部' ? SPOTS : SPOTS.filter((s) => cityOf(s) === city));

  /** 拖动过程中每帧都走这里：只动画面和读数，班次等停下来再翻 */
  function paint(ms: number) {
    const { spot, card } = picked;
    following = Math.abs(ms - clock.now()) < 90000;
    stage.show(spot, card, ms, inWindow(spot, card, ms));
    rd.time.set(localClock(spot, ms));
    rd.when.textContent = whenText(spot, ms, following);
    rd.back.hidden = following;
  }

  function fillBoard(ms: number) {
    list = departures(spots(), ms);
    while (rows.length < list.length) {
      const i = rows.length;
      const row = boardRow(() => pick(list[i]));
      rows.push(row);
      board.append(row.el);
    }
    rows.forEach((row, i) => {
      const d = list[i];
      row.el.hidden = !d;
      if (!d) return;
      const st = departureStatus(d);
      const far = d.next && d.next.days > 1 ? dateIn(d.spot.timeZone, d.next.window.startMs) : null;
      row.time.set(d.next ? localClock(d.spot, d.next.window.startMs) : '--:--');
      row.sub.textContent = !d.next ? '' : far ? `${far.m} 月 ${far.d} 日` : `到 ${localClock(d.spot, d.next.window.endMs)}`;
      row.title.set(d.card.title);
      row.place.textContent = `${d.spot.name} · ${d.card.light.intent === 'any' ? d.card.light.windows.map((w) => WINDOW_LABEL[w]).join(' / ') : INTENT_LABEL[d.card.light.intent]}`;
      row.status.set(st.text);
      row.el.dataset.tone = st.tone;
      row.el.setAttribute('aria-pressed', String(d.card.id === picked.card.id));
    });
    basis.textContent = following ? '错过一班，就等下一次好光线。时刻都是当地时间。' : `以${cityOf(picked.spot)} ${localClock(picked.spot, ms)} 为准。时刻都是当地时间。`;
    caption(ms);
  }

  function caption(ms: number) {
    const cur = departures([picked.spot], ms).find((d) => d.card.id === picked.card.id)!;
    const st = departureStatus(cur);
    rd.line.replaceChildren(h('strong', null, picked.card.title), h('span', { class: `rd-state ${st.tone}` }, st.tone === 'now' ? st.text : cur.next ? `${st.text}开拍` : st.text));
    rd.action.replaceChildren(h('a', { class: 'btn', href: `#/card/${picked.card.id}` }, '看机位'));
  }

  function pick(d: Departure) {
    picked = d;
    ribbon.bind(d.spot, marksOf(d.spot, [d.card]), ribbon.time());
    // 标题和「看机位」立刻换成新选的，不能等太阳跑完：手快的人会点进上一个机位
    caption(ribbon.time());
    // 正在窗口里就留在当前时刻，否则让太阳跑到那一班的正中间
    ribbon.go(d.waitMs === 0 || !d.next ? ribbon.time() : midOf(d.next), true);
    for (const [i, row] of rows.entries()) row.el.setAttribute('aria-pressed', String(list[i]?.card.id === d.card.id));
  }

  function pickCity(c: string) {
    city = c;
    for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.textContent === c));
    const first = departures(spots(), ribbon.time())[0];
    if (city !== '全部' && cityOf(picked.spot) !== city) {
      picked = first;
      ribbon.bind(first.spot, marksOf(first.spot, [first.card]), ribbon.time());
      paint(ribbon.time());
    }
    fillBoard(ribbon.time());
  }

  rd.back.addEventListener('click', () => ribbon.go(clock.now(), true));

  const now = clock.now();
  picked = departures(SPOTS, now)[0];
  ribbon.bind(picked.spot, marksOf(picked.spot, [picked.card]), now);
  mount(
    root,
    h(
      'main',
      { class: 'home2' },
      h(
        'div',
        { class: 'h2-scene' },
        stage.el,
        h('header', { class: 'h2-top' }, h('h1', { class: 'brand-mark' }, h('span', { class: 'aperture' }), h('span', null, '最美拍照打卡点')), h('a', { class: 'h2-import', href: '#/import' }, '导入攻略')),
        ribbon.el,
        rd.el,
      ),
      h(
        'div',
        { class: 'h2-list' },
        h('div', { class: 'bd-head' }, h('h2', null, '光线班次'), tabs),
        basis,
        board,
        h('section', { class: 'h2-spots' }, h('h2', null, '按景点看'), h('div', { class: 'h2-spot-row' }, ...SPOTS.map((s) => h('a', { href: `#/spot/${s.id}` }, h('img', { src: shotImage(s, s.cards[0], now, 480, false), alt: '' }), h('strong', null, s.name), h('span', null, `${s.cards.length} 个机位`))))),
        h('p', { class: 'footnote' }, '画面是按真实太阳位置实时绘制的示意图，建筑为示意造型，坐标为近似值，现场以实景为准。', h('a', { href: '#/field' }, '真机实测')),
      ),
    ),
  );
  paint(now);
  fillBoard(now);
  const timer = setInterval(() => following && ribbon.go(clock.now()), FOLLOW_MS);
  return () => {
    clearInterval(timer);
    ribbon.dispose();
    stage.dispose();
  };
}

// ———————————————— 景点详情 ————————————————

export function spotPage(root: HTMLElement, spotId: string): Dispose | void {
  const spot = findSpot(spotId);
  if (!spot) return notFound(root);
  const now = clock.now();
  const nav = navigationLinks(spot.center);
  let following = true;
  let card = departures([spot], now)[0].card;
  const stage = sceneStage(`${spot.name}在所选时刻的示意画面`);
  const rd = readout();
  const dial = h('div', { class: 'dial-slot' });
  const cards = h('section', { class: 'card-list' }, h('h2', null, '机位'));
  const list = h('div');
  cards.append(list);

  const ribbon = lightRibbon({
    onChange(ms) {
      following = Math.abs(ms - clock.now()) < 90000;
      stage.show(spot, card, ms, inWindow(spot, card, ms));
      rd.time.set(localClock(spot, ms));
      rd.when.textContent = whenText(spot, ms, following);
      rd.back.hidden = following;
      dial.replaceChildren(sunDial(spot, localDay(spot, ms), ms, spot.cards));
    },
    onSettle: settle,
  });

  function settle(ms: number) {
    const open = spot!.cards.filter((c) => inWindow(spot!, c, ms));
    const seg = localDay(spot!, ms).light.segments.find((g) => g.startMs <= ms && ms < g.endMs);
    rd.line.replaceChildren(h('strong', null, seg ? WINDOW_LABEL[seg.kind] : ''), h('span', { class: `rd-state ${open.length ? 'now' : ''}` }, open.length ? `${open.length} 个机位正当时` : '没有机位正当时'));
    list.replaceChildren(...spot!.cards.map((c, i) => cardRow(spot!, c, i, ms)));
  }

  rd.back.addEventListener('click', () => ribbon.go(clock.now(), true));
  ribbon.bind(spot, marksOf(spot, spot.cards), now);
  mount(
    root,
    h(
      'main',
      { class: 'spot2' },
      h('div', { class: 'h2-scene' }, stage.el, h('header', { class: 'h2-top' }, h('a', { class: 'h2-back', href: '#/' }, '‹ 光线班次')), ribbon.el, rd.el),
      h(
        'div',
        { class: 'h2-list' },
        h('header', { class: 'spot2-head' }, h('p', { class: 'spot2-area' }, spot.area), h('h1', null, spot.name), h('p', { class: 'en' }, spot.nameEn), h('p', { class: 'intro' }, spot.intro)),
        cards,
        h('section', { class: 'sheet dial-panel' }, h('div', null, h('h2', null, '太阳与机位'), h('p', { class: 'muted' }, '扇形是各机位的取景范围。太阳在扇形对面是顺光，落进扇形里是逆光。拨动上面的光带，太阳会跟着走。')), dial),
        h('section', { class: 'sheet' }, h('h2', null, '怎么过去'), h('p', { class: 'muted' }, `距${spot.landmark.name} ${formatDistance(landmarkDistance(spot))}`), h('div', { class: 'btn-row' }, h('a', { class: 'btn', href: nav.google, target: '_blank', rel: 'noopener' }, 'Google 地图步行导航'), h('a', { class: 'btn ghost', href: nav.apple, target: '_blank', rel: 'noopener' }, 'Apple 地图'))),
      ),
    ),
  );
  ribbon.go(now);
  settle(now);
  const timer = setInterval(() => following && ribbon.go(clock.now()), FOLLOW_MS);
  // 列表里点哪一行都是进机位卡；鼠标悬停时先把画面切过去，桌面上选机位不用来回跳
  list.addEventListener('pointerover', (e) => {
    const id = (e.target as Element).closest<HTMLElement>('[data-card]')?.dataset.card;
    const next = spot.cards.find((c) => c.id === id);
    if (!next || next === card || e.pointerType !== 'mouse') return;
    card = next;
    stage.show(spot, card, ribbon.time(), inWindow(spot, card, ribbon.time()));
  });
  return () => {
    clearInterval(timer);
    ribbon.dispose();
    stage.dispose();
  };
}

function cardRow(spot: Spot, card: ShotCard, i: number, ms: number) {
  const nw = nextGoodWindow(spot, card, ms);
  return h(
    'a',
    { class: 'card-row', href: `#/card/${card.id}`, 'data-card': card.id },
    h('div', { class: `thumb ${card.spec.orientation}` }, h('img', { src: shotImage(spot, card, showcaseTime(spot, card, ms), 420), alt: '' }), h('span', { class: 'num' }, String(i + 1))),
    h(
      'div',
      { class: 'card-row-text' },
      h('h3', null, card.title),
      h('p', null, card.tagline),
      h('div', { class: 'meta' }, h('span', { class: `win ${nw?.state === 'now' ? 'now' : ''}` }, windowText(spot, nw)), h('span', { class: 'tag' }, `${card.spec.lens}x ${card.spec.orientation === 'portrait' ? '竖拍' : '横拍'}`)),
    ),
  );
}

// ———————————————— 机位卡 ————————————————

export function cardPage(root: HTMLElement, cardId: string): Dispose | void {
  const found = findCard(cardId);
  if (!found) return notFound(root);
  const { spot, card } = found;
  const s = card.spec;
  const now = clock.now();
  const best = nextGoodWindow(spot, card, now);
  const start = showcaseTime(spot, card, now);
  const target = buildTarget(s);

  const shot = h('canvas', { class: 'ref-canvas', role: 'img', 'aria-label': `${card.title}的参考画面` });
  const overlay = h('canvas', { class: 'ref-overlay' });
  let lines = true;
  let queued = 0;
  let at = start;
  function draw() {
    queued = 0;
    const img = renderShot(spot, s, at, 900);
    if (shot.width !== img.width) for (const c of [shot, overlay]) Object.assign(c, { width: img.width, height: img.height });
    shot.getContext('2d')!.drawImage(img, 0, 0);
  }
  const drawLines = () => drawOverlay(overlay.getContext('2d')!, overlay.width, overlay.height, target, lines ? { thirds: true, ghost: true, box: true, horizon: target.horizonY } : {});
  const toggle = h('button', { class: 'ref-toggle', type: 'button', 'aria-pressed': 'true', onclick: () => {
    lines = !lines;
    toggle.setAttribute('aria-pressed', String(lines));
    drawLines();
  } }, '构图线');

  const rd = readout();
  const plan = planFigure(spot, card);
  const lightText = h('p', { class: 'stg-cap' });
  const ribbon = lightRibbon({
    onChange(ms) {
      at = ms;
      queued ||= requestAnimationFrame(draw);
      const good = inWindow(spot, card, ms);
      stage.classList.toggle('good', good);
      rd.time.set(localClock(spot, ms));
      rd.when.textContent = whenText(spot, ms, Math.abs(ms - clock.now()) < 90000);
      lightText.textContent = plan.update(ms);
      rd.line.replaceChildren(h('span', { class: `rd-state ${good ? 'now' : ''}` }, good ? '光线合适' : '光线不对'));
    },
    onSettle: () => {},
  });
  const stage = h('div', { class: `ref-stage ${s.orientation}` }, shot, overlay, toggle);
  if (best) rd.action.append(h('button', { class: 'btn ghost small', type: 'button', onclick: () => ribbon.go(best.state === 'now' ? clock.now() : midOf(best), true) }, '最佳时刻'));
  rd.action.append(h('button', { class: 'btn ghost small', type: 'button', onclick: () => ribbon.go(clock.now(), true) }, '此刻'));

  const nav = navigationLinks(card.stand.at);
  const readings: [string, string][] = [
    [`${s.lens}x`, '镜头'],
    [s.orientation === 'portrait' ? '竖' : '横', '画幅'],
    [`${PHONE_HEIGHT_M[s.phoneHeight]}m`, '手机高度'],
    [`${s.pitch > 0 ? '+' : ''}${s.pitch}°`, '仰角'],
    [`${card.phone.exposureEV > 0 ? '+' : ''}${card.phone.exposureEV}`, '曝光 EV'],
  ];
  ribbon.bind(spot, marksOf(spot, [card]), start);
  mount(
    root,
    h(
      'main',
      { class: 'card2' },
      h('div', { class: 'card2-view' }, backBar(`#/spot/${spot.id}`, spot.name), stage, ribbon.el, rd.el),
      h(
        'div',
        { class: 'card2-body' },
        h('header', { class: 'card-head' }, h('h1', null, card.title), h('p', { class: 'lede' }, card.tagline)),
        h('dl', { class: 'lcd', 'aria-label': '相机参数' }, ...readings.map(([v, k]) => h('div', null, h('dt', null, k), h('dd', null, v)))),
        h(
          'section',
          { class: 'sheet' },
          h('h2', null, '站位图'),
          h('p', { class: 'muted' }, '按真实比例绘制。绿色是镜头看得到的范围。'),
          h('div', { class: 'stg-pair' }, h('figure', null, sideFigure(spot, card), h('figcaption', { class: 'stg-cap' }, `从侧面看：${PHONE_HEIGHT_LABEL[s.phoneHeight]}，镜头${pitchText(s.pitch)}`)), h('figure', null, plan.el, lightText)),
        ),
        h(
          'section',
          { class: 'duo' },
          h('div', null, h('h2', null, '你来做'), h('p', { class: 'duo-who' }, '拿手机的人'), h('ul', { class: 'ticks' }, h('li', null, card.stand.hint), h('li', null, `镜头朝${headingPhrase(spot, s.heading).replace(/^正对/, '着')}`), ...card.phone.tips.map((x) => h('li', null, x)))),
          s.subject ? h('div', null, h('h2', null, '让 TA 做'), h('p', { class: 'duo-who' }, `入镜的人，${POSE_LABEL[s.subject.pose]}`), h('ul', { class: 'ticks ta' }, ...card.poseTips.map((x) => h('li', null, x)))) : null,
        ),
        h(
          'section',
          { class: 'sheet facts' },
          h('div', null, h('h2', null, '什么时候'), h('p', { class: `big-time ${best?.state === 'now' ? 'now' : ''}` }, windowText(spot, best)), h('p', null, card.light.note), best && best.state !== 'now' ? h('p', { class: 'muted' }, `还有 ${countdown(best.window.startMs - now)}`) : null),
          h('div', null, h('h2', null, '怎么过去'), h('p', { class: 'muted' }, `站到标记点 ${card.stand.radiusM} 米以内`), h('div', { class: 'btn-row' }, h('a', { class: 'btn small', href: nav.google, target: '_blank', rel: 'noopener' }, 'Google 地图'), h('a', { class: 'btn small ghost', href: nav.apple, target: '_blank', rel: 'noopener' }, 'Apple 地图'))),
        ),
        h('section', { class: 'why2' }, h('h2', null, '为什么这样拍好看'), h('p', null, card.why)),
      ),
      h(
        'nav',
        { class: 'go-bar', 'aria-label': '开始取景引导' },
        h('a', { class: 'btn', href: `#/guide/${card.id}?mode=site` }, '我在现场，开始拍'),
        h('a', { class: 'btn ghost', href: `#/guide/${card.id}?mode=sim` }, '先模拟一遍'),
        h('a', { class: 'go-link', href: `#/guide/${card.id}?mode=demo` }, '就地练习'),
      ),
    ),
  );
  draw();
  drawLines();
  ribbon.go(start);
  return () => {
    cancelAnimationFrame(queued);
    ribbon.dispose();
  };
}

export function backBar(href: string, label: string) {
  return h('nav', { class: 'back' }, h('a', { href }, `‹ ${label}`));
}

export function notFound(root: HTMLElement) {
  mount(root, h('main', { class: 'page' }, backBar('#/', '首页'), h('h1', null, '没有找到这个页面')));
}
