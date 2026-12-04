// 复盘对照台：照片与参考图叠在同一个画框里，拖动分割线左右比对，或切到叠影调参考图的透明度；
// 上面再画一层标注——参考位置（薄荷绿虚线）、照片实测（白色实线）、人物该挪的方向（金色箭头）。
// 为什么不并排放两张图：并排时眼睛要在两张图之间来回找对应位置，几个百分点的偏差根本看不出来；
// 叠在同一个坐标系里拖动，地平线高了多少、人物偏了多少一眼就能看到。
import { compareMarks, coverLoss, fitRect, splitFromPointer } from '../engine/compare.ts';
import { h } from './dom.ts';
import type { Session } from './state.ts';
import { drawCompareMarks } from './widgets.ts';

export type CompareView = 'photo' | 'split' | 'onion';

const VIEW_LABEL: Record<CompareView, string> = { photo: '只看照片', split: '左右对照', onion: '叠影' };

export interface CompareStage {
  /** 画框本身（照片、参考图、标注、分割线） */
  stage: HTMLElement;
  /** 查看方式切换与标注开关 */
  controls: HTMLElement;
  /** 图例与超出容差的读数 */
  legend: HTMLElement;
  /** 切换到连拍里的第 i 张 */
  show(i: number): void;
}

export function compareStage(s: Session, first: number, badge: HTMLElement): CompareStage {
  const ref = s.reference ?? null;
  let current = first;
  let view: CompareView = ref ? 'split' : 'photo';
  // 进场时分割线从左边扫到中间：先看到自己的照片，再看到参考图从左侧滑入，顺带提示这条线可以拖
  let split = ref ? 0 : 0.5;
  let opacity = 0.5;
  let marksOn = true;
  let frameAspect = 0;
  let refAspect = 0;
  let fitMode: 'cover' | 'contain' = 'cover';

  const shotImg = h('img', { class: 'rv-shot', src: s.shots[current].image, alt: '连拍中选出的照片', draggable: 'false' });
  const refImg = ref
    ? h('img', { class: 'rv-ref', src: ref.image, alt: ref.kind === 'sketch' ? '机位卡的示意参考图' : '你导入的参考照片', draggable: 'false' })
    : null;
  const canvas = h('canvas', { class: 'rv-marks', 'aria-hidden': 'true' });
  const divider = h('div', { class: 'rv-divider', 'aria-hidden': 'true' }, h('span', { class: 'rv-knob' }));
  const tagRef = h('span', { class: 'rv-tag ref' }, ref?.kind === 'sketch' ? '示意参考' : '参考');
  const tagMine = h('span', { class: 'rv-tag mine' }, '你拍的');
  const meter = h('i');
  const meterText = h('em');
  const readout = h('span', { class: 'rv-readout', 'aria-hidden': 'true' }, h('b', null, '参考'), meter, meterText);
  const stage = h('div', { class: 'rv-stage' }, shotImg, refImg, canvas, divider, tagRef, tagMine, readout, badge);

  const notesEl = h('span', { class: 'rv-notes' });
  const moveKey = h('span', { class: 'rv-key' }, h('i', { class: 'lg move' }), '人物该挪的方向');
  const refNote = h('p', { class: 'rv-ref-note' });
  const legend = h(
    'div',
    { class: 'rv-legend' },
    h('div', { class: 'rv-keys' }, h('span', { class: 'rv-key' }, h('i', { class: 'lg ref' }), '参考位置'), h('span', { class: 'rv-key' }, h('i', { class: 'lg mine' }), '照片实测'), moveKey),
    notesEl,
    refNote,
  );

  const viewButtons = new Map<CompareView, HTMLButtonElement>();
  const marksBtn = h('button', { class: 'chip rv-marks-btn', type: 'button', 'aria-pressed': 'true', onclick: () => {
    marksOn = !marksOn;
    apply();
  } }, '标注');
  const controls = h(
    'div',
    { class: 'rv-modes', role: 'group', 'aria-label': '对照方式' },
    ref
      ? (['photo', 'split', 'onion'] as const).map((v) => {
          const b = h('button', { class: 'chip', type: 'button', 'data-view': v, onclick: () => setView(v) }, VIEW_LABEL[v]);
          viewButtons.set(v, b);
          return b;
        })
      : null,
    marksBtn,
  );

  // —— 拖动与键盘 ——
  let dragging = false;
  let intro: number | null = null;
  const cancelIntro = () => {
    if (intro !== null) cancelAnimationFrame(intro);
    intro = null;
  };
  const setFromPointer = (e: PointerEvent) => {
    const b = stage.getBoundingClientRect();
    if (view === 'onion') opacity = splitFromPointer(e.clientX, b.left, b.width, 0);
    else split = splitFromPointer(e.clientX, b.left, b.width);
    apply();
  };
  stage.addEventListener('pointerdown', (e) => {
    if (!ref || view === 'photo') return;
    cancelIntro();
    dragging = true;
    stage.setPointerCapture(e.pointerId);
    setFromPointer(e);
  });
  stage.addEventListener('pointermove', (e) => dragging && setFromPointer(e));
  const endDrag = () => (dragging = false);
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('keydown', (e) => {
    if (!ref || view === 'photo') return;
    const stepBy = e.shiftKey ? 0.1 : 0.05;
    let v = view === 'onion' ? opacity : split;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') v -= stepBy;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') v += stepBy;
    else if (e.key === 'Home') v = 0;
    else if (e.key === 'End') v = 1;
    else return;
    e.preventDefault();
    cancelIntro();
    v = Math.round(Math.min(1, Math.max(0, v)) * 100) / 100;
    if (view === 'onion') opacity = v;
    else split = v;
    apply();
  });

  function setView(v: CompareView) {
    cancelIntro();
    view = v;
    if (v === 'split' && (split < 0.05 || split > 0.95)) split = 0.5;
    apply();
  }

  function apply() {
    stage.dataset.view = view;
    if (refImg) {
      // 分割：参考图只露出分割线左边；叠影：整张参考图按透明度盖在照片上
      refImg.style.clipPath = view === 'split' ? `inset(0 ${((1 - split) * 100).toFixed(2)}% 0 0)` : 'none';
      refImg.style.opacity = view === 'photo' ? '0' : view === 'onion' ? String(opacity) : '1';
    }
    divider.style.left = `${(split * 100).toFixed(2)}%`;
    tagRef.style.opacity = split > 0.16 ? '1' : '0';
    tagMine.style.opacity = split < 0.84 ? '1' : '0';
    meter.style.setProperty('--v', String(opacity));
    meterText.textContent = `${Math.round(opacity * 100)}%`;
    for (const [v, b] of viewButtons) {
      b.classList.toggle('on', v === view);
      b.setAttribute('aria-pressed', String(v === view));
    }
    marksBtn.classList.toggle('on', marksOn);
    marksBtn.setAttribute('aria-pressed', String(marksOn));
    canvas.hidden = !marksOn;
    // 对照模式下画框本身是滑块：键盘左右键移动分割线或调透明度
    if (ref && view !== 'photo') {
      const v = view === 'onion' ? opacity : split;
      stage.setAttribute('role', 'slider');
      stage.tabIndex = 0;
      stage.setAttribute('aria-label', view === 'onion' ? '参考图不透明度' : '参考图与照片的分界');
      stage.setAttribute('aria-valuemin', '0');
      stage.setAttribute('aria-valuemax', '100');
      stage.setAttribute('aria-valuenow', String(Math.round(v * 100)));
      stage.setAttribute('aria-valuetext', view === 'onion' ? `参考图不透明度 ${Math.round(v * 100)}%` : `左侧 ${Math.round(v * 100)}% 显示参考图`);
    } else {
      for (const a of ['role', 'tabindex', 'aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext']) stage.removeAttribute(a);
    }
  }

  // —— 标注 ——
  function redraw() {
    const shot = s.shots[current];
    const m = compareMarks(s.target, shot.assessment, shot.pose ?? null);
    const r = stage.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr));
    const hh = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== hh) {
      canvas.width = w;
      canvas.height = hh;
    }
    // 横竖拍反时两个画面没法叠着比：参考图按原比例完整显示，旁边留黑边，看清它本来的构图
    const mode = m.orientationMismatch ? 'contain' : 'cover';
    if (mode !== fitMode) {
      fitMode = mode;
      refImg?.classList.toggle('contain', mode === 'contain');
      stage.dataset.fit = mode;
      describeReference();
    }
    drawCompareMarks(canvas.getContext('2d')!, w, hh, m, ref ? fitRect(refAspect, frameAspect, mode) : undefined);
    moveKey.hidden = !m.move;
    notesEl.textContent = m.notes.length ? m.notes.join('；') : m.matched ? '各项都在容差内，和参考基本重合' : '';
    stage.dataset.notes = String(m.notes.length);
  }

  function describeReference() {
    if (!ref) {
      refNote.textContent = '这个机位没有可对照的参考图，只画出参考位置与照片实测。';
      return;
    }
    const parts = [ref.kind === 'sketch' ? '示意参考图按机位卡渲染，用来对照构图与光线方向，不是实拍照片。' : '参考图是你导入的照片。'];
    const loss = coverLoss(refAspect, frameAspect);
    // 比例差得不多时居中裁切看不出来，不必提醒
    if (fitMode === 'contain') parts.push('照片与参考横竖不同，参考图按原比例完整显示。');
    else if (loss > 0.04) parts.push(`它的宽高比和照片不同，已居中裁掉 ${Math.round(loss * 100)}% 后对照。`);
    refNote.textContent = parts.join('');
  }

  const fit = () => {
    if (!shotImg.naturalWidth || !shotImg.naturalHeight) return;
    const a = shotImg.naturalWidth / shotImg.naturalHeight;
    if (a !== frameAspect) {
      frameAspect = a;
      // 画框按照片的宽高比，竖拍时再限制在七成屏高以内，参考图按同一画框居中裁切
      stage.style.aspectRatio = String(a);
      stage.style.width = `min(100%, calc(70dvh * ${a.toFixed(4)}))`;
      describeReference();
    }
    redraw();
  };
  shotImg.addEventListener('load', fit);
  refImg?.addEventListener('load', () => {
    refAspect = refImg.naturalWidth / Math.max(1, refImg.naturalHeight);
    describeReference();
    redraw();
  });
  new ResizeObserver(() => redraw()).observe(stage);

  const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (ref && view === 'split') {
    if (reduceMotion) split = 0.5;
    else {
      const t0 = performance.now() + 350;
      const tick = (t: number) => {
        const k = Math.min(1, Math.max(0, (t - t0) / 700));
        split = 0.5 * (1 - (1 - k) ** 3);
        apply();
        intro = k < 1 ? requestAnimationFrame(tick) : null;
      };
      intro = requestAnimationFrame(tick);
    }
  }
  apply();
  describeReference();

  return {
    stage,
    controls,
    legend,
    show(i: number) {
      current = i;
      shotImg.src = s.shots[i].image;
      redraw();
    },
  };
}
