// 浏览页：景点列表、景点详情（今日光线、太阳罗盘、机位列表）、机位卡详情（拍照四要素）。
import { INTENT_LABEL, WINDOW_LABEL } from '../../engine/light.ts';
import { PHONE_HEIGHT_LABEL, PHONE_HEIGHT_M } from '../../engine/guidance.ts';
import { buildTarget } from '../../engine/shot.ts';
import { POSE_LABEL } from '../../engine/body.ts';
import { formatDistance } from '../../engine/geo.ts';
import { navigationLinks } from '../../engine/links.ts';
import type { ShotCard, Spot } from '../../data/spots.ts';
import { SPOTS, findCard, findSpot, landmarkDistance } from '../../data/spots.ts';
import { renderShot } from '../../sim/reference.ts';
import { clock } from '../clock.ts';
import { h, mount } from '../dom.ts';
import { cardWindows, countdown, localClock, localDay, nextGoodWindow, windowText } from '../lightinfo.ts';
import { COLOR, drawOverlay, headingPhrase, lensChips, lightTimeline, orientationIcon, phoneHeightFigure, sunDial } from '../widgets.ts';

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

/** 示意图的拍摄时刻：正在可拍窗口就用现在，否则用下一个窗口的中点——让卡片展示「该有的样子」 */
function showcaseTime(spot: Spot, card: ShotCard, now: number): number {
  const nw = nextGoodWindow(spot, card, now);
  if (!nw) return now;
  return nw.state === 'now' ? now : (nw.window.startMs + nw.window.endMs) / 2;
}

function liveLine(spot: Spot, now: number): HTMLElement {
  const day = localDay(spot, now);
  const seg = day.light.segments.find((g) => g.startMs <= now && now < g.endMs);
  const nextGolden = day.light.segments.find((g) => g.startMs > now && (g.kind === 'golden-am' || g.kind === 'golden-pm'));
  const parts = [`当地 ${localClock(spot, now)}`];
  if (seg) parts.push(WINDOW_LABEL[seg.kind]);
  if (seg && (seg.kind === 'golden-am' || seg.kind === 'golden-pm')) parts.push(`还剩 ${countdown(seg.endMs - now)}`);
  else if (nextGolden) parts.push(`${countdown(nextGolden.startMs - now)}后进入黄金时刻`);
  return h('div', { class: 'live-line' }, h('span', { class: 'live-dot', style: { background: seg ? kindDot(seg.kind) : COLOR.mute } }), parts.join(' · '));
}

const kindDot = (k: string) => (k.startsWith('golden') ? COLOR.gold : k.startsWith('blue') ? COLOR.blue : k === 'day' ? '#cfe3f6' : '#4a5470');

// ———————————————— 景点列表 ————————————————

export function homePage(root: HTMLElement) {
  const now = clock.now();
  mount(
    root,
    h(
      'main',
      { class: 'page home' },
      h(
        'header',
        { class: 'brand' },
        h('div', { class: 'brand-mark' }, h('span', { class: 'aperture' }), h('span', null, '最美拍照打卡点')),
        h('h1', null, '到了景点，', h('br'), '照着拍就好看。'),
        h('p', { class: 'lede' }, '每个机位都写清楚四件事：站哪里、朝哪拍、几点拍、手机怎么拿。到了现场打开取景引导，一条一条照做，人和景就都对了。'),
        h('nav', { class: 'home-nav' }, h('a', { class: 'btn ghost', href: '#/import' }, '导入攻略 / 地图链接'), h('a', { class: 'btn ghost', href: '#/field' }, '真机实测')),
      ),
      h(
        'section',
        { class: 'spot-list' },
        ...SPOTS.map((spot) => {
          const card = spot.cards[0];
          return h(
            'a',
            { class: 'spot-hero', href: `#/spot/${spot.id}` },
            h('img', { src: shotImage(spot, card, now, 900, false), alt: `${spot.name}此刻的示意图` }),
            h(
              'div',
              { class: 'spot-hero-text' },
              h('div', { class: 'eyebrow' }, spot.area),
              h('h2', null, spot.name),
              h('div', { class: 'en' }, spot.nameEn),
              liveLine(spot, now),
            ),
            h('div', { class: 'spot-count' }, `${spot.cards.length} 个机位`),
          );
        }),
      ),
      h('p', { class: 'footnote' }, '示意图按各景点此刻的真实太阳位置实时绘制；建筑为示意造型，坐标为近似值，现场请以实景为准。'),
    ),
  );
}

// ———————————————— 景点详情 ————————————————

export function spotPage(root: HTMLElement, spotId: string) {
  const spot = findSpot(spotId);
  if (!spot) return notFound(root);
  const now = clock.now();
  const day = localDay(spot, now);
  const nav = navigationLinks(spot.center);
  mount(
    root,
    h(
      'main',
      { class: 'page spot' },
      backBar('#/', '全部景点'),
      h(
        'header',
        { class: 'spot-head' },
        h('img', { class: 'spot-cover', src: shotImage(spot, spot.cards[0], now, 1100, false), alt: '' }),
        h('div', { class: 'spot-head-text' }, h('div', { class: 'eyebrow' }, spot.area), h('h1', null, spot.name), h('div', { class: 'en' }, spot.nameEn), liveLine(spot, now)),
      ),
      h('p', { class: 'intro' }, spot.intro),
      h(
        'section',
        { class: 'panel' },
        h('h3', null, '今日光线'),
        lightTimeline(day, now, spot.cards.map((c, i) => ({ label: String(i + 1), windows: cardWindows(spot, c, day) }))),
        h('div', { class: 'legend' }, legendDot('#3d5cb8', '蓝调'), legendDot('#eaa24c', '黄金时刻'), legendDot('#a9cdea', '白天'), legendDot(COLOR.mint, '机位可拍')),
      ),
      h(
        'section',
        { class: 'panel dial-panel' },
        h('div', null, h('h3', null, '机位罗盘'), h('p', { class: 'muted' }, `扇形是各机位的取景范围，金色是今天的黄金时刻，圆点是此刻的太阳。太阳在扇形对面是顺光，落进扇形里就是逆光。`)),
        sunDial(spot, day, now, spot.cards),
      ),
      h('section', { class: 'card-list' }, h('h3', null, '机位'), ...spot.cards.map((c, i) => cardRow(spot, c, i, now))),
      h(
        'section',
        { class: 'panel' },
        h('h3', null, '到达观景点'),
        h('p', { class: 'muted mono' }, `${spot.center.lat.toFixed(5)}, ${spot.center.lng.toFixed(5)} · 距${spot.landmark.name} ${formatDistance(landmarkDistance(spot))}`),
        h('div', { class: 'btn-row' }, h('a', { class: 'btn', href: nav.google, target: '_blank', rel: 'noopener' }, 'Google 地图步行导航'), h('a', { class: 'btn ghost', href: nav.apple, target: '_blank', rel: 'noopener' }, 'Apple 地图')),
      ),
    ),
  );
}

function legendDot(color: string, label: string) {
  return h('span', { class: 'legend-item' }, h('i', { style: { background: color } }), label);
}

function cardRow(spot: Spot, card: ShotCard, i: number, now: number) {
  const nw = nextGoodWindow(spot, card, now);
  return h(
    'a',
    { class: 'card-row', href: `#/card/${card.id}` },
    h('div', { class: `thumb ${card.spec.orientation}` }, h('img', { src: shotImage(spot, card, showcaseTime(spot, card, now), 420), alt: '' }), h('span', { class: 'num' }, String(i + 1))),
    h(
      'div',
      { class: 'card-row-text' },
      h('h4', null, card.title),
      h('p', null, card.tagline),
      h('div', { class: 'meta' }, h('span', { class: `win ${nw?.state === 'now' ? 'now' : ''}` }, windowText(spot, nw)), h('span', { class: 'tag' }, `${card.spec.lens}x · ${card.spec.orientation === 'portrait' ? '竖' : '横'}`)),
    ),
  );
}

// ———————————————— 机位卡 ————————————————

export function cardPage(root: HTMLElement, cardId: string) {
  const found = findCard(cardId);
  if (!found) return notFound(root);
  const { spot, card } = found;
  const now = clock.now();
  const nw = nextGoodWindow(spot, card, now);
  const target = buildTarget(card.spec);
  const t = showcaseTime(spot, card, now);
  const shot = renderShot(spot, card.spec, t, 1200);
  shot.className = 'ref-canvas';
  const overlay = h('canvas', { class: 'ref-overlay', width: shot.width, height: shot.height });
  let mode: 'photo' | 'guide' = 'guide';
  const redraw = () => {
    drawOverlay(overlay.getContext('2d')!, overlay.width, overlay.height, target, mode === 'guide' ? { thirds: true, ghost: true, box: true, horizon: target.horizonY } : {});
  };
  redraw();
  const toggle = h(
    'div',
    { class: 'seg' },
    ...(['guide', 'photo'] as const).map((m) =>
      h('button', {
        class: m === mode ? 'on' : '',
        onclick: (e: Event) => {
          mode = m;
          for (const b of toggle.querySelectorAll('button')) b.classList.toggle('on', b === e.currentTarget);
          redraw();
        },
      }, m === 'guide' ? '构图线' : '原图'),
    ),
  );
  const nav = navigationLinks(card.stand.at);
  const s = card.spec;
  mount(
    root,
    h(
      'main',
      { class: 'page card' },
      backBar(`#/spot/${spot.id}`, spot.name),
      h('div', { class: `ref-stage ${s.orientation}` }, shot, overlay, toggle),
      h('header', { class: 'card-head' }, h('div', { class: 'eyebrow' }, `${spot.name} · ${card.source.label}`), h('h1', null, card.title), h('p', { class: 'lede' }, card.tagline)),
      h(
        'section',
        { class: 'four' },
        factorBlock('位置', '站哪里', [
          h('p', null, card.stand.hint),
          h('p', { class: 'muted mono' }, `${card.stand.at.lat.toFixed(5)}, ${card.stand.at.lng.toFixed(5)} · 半径 ${card.stand.radiusM} 米内`),
          s.subject ? h('p', null, `同伴站在你前方约 ${s.subject.distance.toFixed(1)} 米，${s.subject.offset < 0 ? '偏左' : '偏右'} ${Math.abs(s.subject.offset).toFixed(1)} 米`) : null,
          h('div', { class: 'btn-row' }, h('a', { class: 'btn small', href: nav.google, target: '_blank', rel: 'noopener' }, 'Google 地图'), h('a', { class: 'btn small ghost', href: nav.apple, target: '_blank', rel: 'noopener' }, 'Apple 地图')),
        ]),
        factorBlock('角度', '朝哪拍', [
          h('div', { class: 'angle-line' }, orientationIcon(s.orientation), h('span', null, s.orientation === 'portrait' ? '竖拍' : '横拍')),
          h('p', null, `朝向 ${headingPhrase(spot, s.heading)}`),
          h('p', null, s.pitch > 0 ? `镜头上仰 ${s.pitch}°` : s.pitch < 0 ? `镜头下俯 ${-s.pitch}°` : '镜头水平'),
          h('p', { class: 'muted' }, '画面保持水平；取景引导会用画面比对和陀螺仪帮你对准。'),
        ]),
        factorBlock('时间', '几点拍', [
          h('p', { class: `big-time ${nw?.state === 'now' ? 'now' : ''}` }, windowText(spot, nw)),
          h('p', null, `${INTENT_LABEL[card.light.intent]} · ${card.light.windows.map((w) => WINDOW_LABEL[w]).join(' / ')}`),
          h('p', { class: 'muted' }, card.light.note),
        ]),
        factorBlock('手机', '怎么拿', [
          lensChips(s.lens),
          h('div', { class: 'height-row' }, phoneHeightFigure(s.phoneHeight), h('div', null, h('p', { class: 'strong' }, PHONE_HEIGHT_LABEL[s.phoneHeight]), h('p', { class: 'muted' }, `镜头离地约 ${PHONE_HEIGHT_M[s.phoneHeight]} 米`))),
          h('p', null, `曝光 ${card.phone.exposureEV > 0 ? '+' : ''}${card.phone.exposureEV} EV · ${card.phone.mode}`),
          h('ul', { class: 'ticks' }, ...card.phone.tips.map((x) => h('li', null, x))),
        ]),
      ),
      s.subject
        ? h('section', { class: 'panel' }, h('h3', null, `姿势：${POSE_LABEL[s.subject.pose]}`), h('ul', { class: 'ticks' }, ...card.poseTips.map((x) => h('li', null, x))))
        : null,
      h('section', { class: 'panel why' }, h('h3', null, '为什么这样拍好看'), h('p', null, card.why)),
      h(
        'section',
        { class: 'start' },
        h('h3', null, '开始取景引导'),
        h(
          'div',
          { class: 'modes' },
          modeButton(card.id, 'sim', '模拟现场', '不用出门：三维示意场景 + 虚拟同伴，可开启「虚拟游客」自动演示', true),
          modeButton(card.id, 'demo', '就地练习', '用摄像头和陀螺仪练习「转、抬、摆正」，此刻的方向视为目标方向'),
          modeButton(card.id, 'site', '我在现场', '摄像头 + 定位 + 罗盘：先带你走到机位，再引导构图'),
        ),
      ),
    ),
  );
}

function modeButton(cardId: string, mode: string, title: string, desc: string, primary = false) {
  return h('a', { class: primary ? 'mode primary' : 'mode', href: `#/guide/${cardId}?mode=${mode}` }, h('strong', null, title), h('span', null, desc));
}

function factorBlock(title: string, q: string, body: (Node | null)[]) {
  return h('article', { class: 'factor' }, h('header', null, h('span', { class: 'factor-title' }, title), h('span', { class: 'factor-q' }, q)), ...body);
}

export function backBar(href: string, label: string) {
  return h('nav', { class: 'back' }, h('a', { href }, `‹ ${label}`));
}

export function notFound(root: HTMLElement) {
  mount(root, h('main', { class: 'page' }, backBar('#/', '首页'), h('h1', null, '没有找到这个页面')));
}
