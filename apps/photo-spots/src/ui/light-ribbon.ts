// 光带：全站共用的「拨时间」控件。样子和取景页的航向刻度带是同一件东西——指针固定在中间，拨动的是刻度。
// 天色不是装饰：渐变按每 20 分钟的真实太阳高度取色，曲线是太阳高度，绿色横杠是机位能拍的时间窗。
import type { TimeWindow } from '../engine/light.ts';
import { sunPosition } from '../engine/sun.ts';
import { dateIn } from '../engine/tz.ts';
import type { Spot } from '../data/spots.ts';
import { skyColors } from '../sim/scene.ts';
import { clock } from './clock.ts';
import { h, s } from './dom.ts';
import type { LocalDay } from './lightinfo.ts';
import { localClock, localDay } from './lightinfo.ts';

const HOUR = 3600000;
const PX = 46; // 每小时的宽度：手机上一屏约 9 小时，一个黄金时刻约一指宽
const SPAN = 48;
const TOP = 20;
const BAND = 34;
const H = 78;

export interface RibbonMark {
  windows: (day: LocalDay) => TimeWindow[];
}

export interface Ribbon {
  el: HTMLElement;
  time(): number;
  /** 换景点或换标记；时间不动 */
  bind(spot: Spot, marks: RibbonMark[], ms: number): void;
  /** 拨到某一时刻；glide 时让太阳「跑」过去，能看到光线怎么变 */
  go(ms: number, glide?: boolean): void;
  dispose(): void;
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const WEEK = '日一二三四五六';

export function lightRibbon(o: { onChange: (ms: number) => void; onSettle: (ms: number) => void }): Ribbon {
  const track = h('div', { class: 'lr-track' });
  const scroller = h('div', { class: 'lr-scroll', tabindex: '0', role: 'slider', 'aria-label': '拨动时间，查看不同时刻的光线' }, track);
  const el = h('div', { class: 'ribbon' }, scroller, h('div', { class: 'lr-needle' }));
  let spot: Spot | null = null;
  let marks: RibbonMark[] = [];
  let base = 0;
  let t = clock.now();
  let expected = -1;
  let raf = 0;
  let settleTimer = 0;
  let inWindow = false;
  let spans: TimeWindow[] = [];

  const xOf = (ms: number) => ((ms - base) / HOUR) * PX;
  const covers = (ms: number) => base > 0 && ms >= base && ms <= base + SPAN * HOUR;

  function build() {
    const sp = spot!;
    const W = SPAN * PX;
    const svg = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
    const grad = s('linearGradient', { id: 'lr-sky', x1: 0, x2: 1, y1: 0, y2: 0 });
    let curve = '';
    const horizon = TOP + BAND * 0.78;
    for (let m = 0; m <= SPAN * 60; m += 20) {
      const e = sunPosition(base + m * 60000, sp.center).elevation;
      const c = skyColors(e).horizon;
      grad.append(s('stop', { offset: (m / (SPAN * 60)).toFixed(4), 'stop-color': `rgb(${c.map((v) => Math.round(v)).join(',')})` }));
      const y = horizon - (e >= 0 ? (e / 90) * BAND * 0.95 : (Math.max(e, -18) / 18) * BAND * 0.18);
      curve += `${m ? 'L' : 'M'}${((m / 60) * PX).toFixed(1)},${y.toFixed(1)}`;
    }
    svg.append(s('defs', null, grad), s('rect', { x: 0, y: TOP, width: W, height: BAND, fill: 'url(#lr-sky)' }), s('path', { d: curve, class: 'lr-sun' }));
    for (let i = 0; i <= SPAN; i++) {
      const hour = Number(localClock(sp, base + i * HOUR + 1000).slice(0, 2));
      const x = i * PX;
      const major = hour % 3 === 0;
      svg.append(s('line', { x1: x, x2: x, y1: TOP + BAND, y2: TOP + BAND + (major ? 7 : 4), class: 'lr-tick' }));
      if (hour === 0 && i < SPAN) {
        const d = dateIn(sp.timeZone, base + i * HOUR + HOUR);
        svg.append(s('text', { x: x + 4, y: H - 3, class: 'lr-date' }, `${d.m} 月 ${d.d} 日 周${WEEK[new Date(Date.UTC(d.y, d.m - 1, d.d)).getUTCDay()]}`));
      } else if (major && hour !== 3) svg.append(s('text', { x, y: H - 3, class: 'lr-hour', 'text-anchor': 'middle' }, String(hour)));
    }
    spans = [];
    for (let day = localDay(sp, base + HOUR), i = 0; i < 2; i++, day = localDay(sp, day.light.dayEndMs + HOUR)) {
      marks.forEach((m, row) => {
        for (const w of m.windows(day)) {
          spans.push(w);
          const y = TOP - 5 - row * 5;
          svg.append(s('rect', { x: xOf(w.startMs), y, width: Math.max(3, xOf(w.endMs) - xOf(w.startMs)), height: 3, rx: 1.5, class: 'lr-win' }));
        }
      });
    }
    const now = clock.now();
    if (covers(now)) svg.append(s('path', { d: `M${xOf(now)},${TOP + BAND} l-4,7 h8 Z`, class: 'lr-now' }));
    track.replaceChildren(svg);
  }

  /** 以「今天」为起点；要看的时刻在两天之外时，改以那一天为起点 */
  function anchor(ms: number) {
    const today = localDay(spot!, clock.now()).light.dayStartMs;
    base = ms >= today && ms < today + SPAN * HOUR ? today : localDay(spot!, ms).light.dayStartMs;
  }

  function announce() {
    const hit = spans.some((w) => t >= w.startMs && t < w.endMs);
    scroller.setAttribute('aria-valuemin', '0');
    scroller.setAttribute('aria-valuemax', String(SPAN * 60));
    scroller.setAttribute('aria-valuenow', String(Math.round((t - base) / 60000)));
    scroller.setAttribute('aria-valuetext', `${localClock(spot!, t)}${hit ? '，可以拍' : ''}`);
    el.classList.toggle('hit', hit);
    return hit;
  }

  function apply(ms: number, byUser: boolean) {
    t = ms;
    const hit = announce();
    // 拨进可拍时段时轻震一下，像转盘卡进档位；眼睛可以一直看着画面
    if (byUser && hit && !inWindow) navigator.vibrate?.(12);
    inWindow = hit;
    o.onChange(ms);
    clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => o.onSettle(t), 160);
  }

  function place(ms: number) {
    scroller.scrollLeft = xOf(ms);
    expected = scroller.scrollLeft;
  }

  scroller.addEventListener('scroll', () => {
    // 程序设置的位置会被取整，不能再反推时间，否则每次都差一分钟
    if (Math.abs(scroller.scrollLeft - expected) < 1.5) return;
    expected = -1;
    cancelAnimationFrame(raf);
    apply(base + (scroller.scrollLeft / PX) * HOUR, true);
  }, { passive: true });

  // 触屏用原生滚动（自带惯性）；鼠标没有「拖着滚」，补上
  let drag: { x: number; left: number } | null = null;
  scroller.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    drag = { x: e.clientX, left: scroller.scrollLeft };
    scroller.setPointerCapture(e.pointerId);
  });
  scroller.addEventListener('pointermove', (e) => {
    if (!drag) return;
    expected = -1;
    scroller.scrollLeft = drag.left - (e.clientX - drag.x);
  });
  for (const ev of ['pointerup', 'pointercancel'] as const) scroller.addEventListener(ev, () => (drag = null));

  scroller.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -10, ArrowRight: 10, ArrowDown: -10, ArrowUp: 10, PageDown: -60, PageUp: 60 }[e.key];
    if (step === undefined && e.key !== 'Home') return;
    e.preventDefault();
    const to = step === undefined ? clock.now() : Math.max(base, Math.min(base + SPAN * HOUR - 60000, t + step * 60000));
    go(to, step === undefined);
  });

  function go(ms: number, glide = false) {
    cancelAnimationFrame(raf);
    const jump = !covers(ms) || !covers(t);
    if (!covers(ms)) {
      anchor(ms);
      build();
    }
    if (!glide || calm.matches) {
      place(ms);
      apply(ms, false);
      return;
    }
    // 跨度太大时从目标前四小时开始跑，保留「天色变过来」的过程，又不必等一整天
    const from = jump ? Math.max(base, ms - 4 * HOUR) : t;
    const dur = Math.min(1300, 500 + Math.abs(ms - from) / HOUR * 60);
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / dur);
      const cur = from + (ms - from) * (1 - (1 - k) ** 3);
      place(cur);
      apply(cur, false);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  const ro = new ResizeObserver(() => {
    track.style.padding = `0 ${scroller.clientWidth / 2}px`;
    if (spot) place(t);
  });
  ro.observe(scroller);

  return {
    el,
    time: () => t,
    bind(sp, m, ms) {
      spot = sp;
      marks = m;
      anchor(ms);
      build();
      place(ms);
      t = ms;
      inWindow = announce();
    },
    go,
    dispose() {
      cancelAnimationFrame(raf);
      clearTimeout(settleTimer);
      ro.disconnect();
    },
  };
}

