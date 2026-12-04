// 拍后复盘：从连拍里挑出最好的一张，和参考图叠在一起拖动对照，逐项对照机位卡，只给一条最值得改的建议。
import { reviewShot } from '../../engine/review.ts';
import type { Status } from '../../engine/review.ts';
import { deliverFile, formatSize } from '../../platform/trace-io.ts';
import { compareStage } from '../compare-stage.ts';
import { h, mount } from '../dom.ts';
import { lastSession } from '../state.ts';
import { backBar } from './browse.ts';

const STATUS_LABEL: Record<Status, string> = { good: '到位', fair: '还行', poor: '要改', na: '无数据' };

export function reviewPage(root: HTMLElement) {
  const s = lastSession;
  if (!s || !s.shots.length) {
    mount(root, h('main', { class: 'page' }, backBar('#/', '首页'), h('h1', null, '还没有拍照'), h('p', { class: 'muted' }, '在机位卡里开始取景引导，达标后会自动连拍。')));
    return;
  }
  const r = reviewShot(s.shots, { target: s.target, lightIntent: s.lightIntent, nextWindowText: s.nextWindowText })!;
  let current = r.best;
  const bestTag = h('span', { class: 'rv-best' }, '最佳');
  const compare = compareStage(s, current, bestTag);
  const download = h('a', { class: 'btn', href: s.shots[current].image, download: `${s.title}-${current + 1}.jpg` }, '保存这张');
  const strip = h(
    'div',
    { class: 'rv-strip' },
    ...s.shots.map((shot, i) =>
      h(
        'button',
        {
          class: i === current ? 'on' : '',
          'aria-label': `第 ${i + 1} 张`,
          onclick: (e: Event) => {
            current = i;
            compare.show(i);
            download.setAttribute('href', shot.image);
            download.setAttribute('download', `${s.title}-${i + 1}.jpg`);
            bestTag.style.visibility = i === r.best ? 'visible' : 'hidden';
            for (const b of strip.children) b.classList.toggle('on', b === e.currentTarget);
          },
        },
        h('img', { src: shot.image, alt: '' }),
        i === r.best ? h('i', null, '★') : null,
      ),
    ),
  );
  mount(
    root,
    h(
      'main',
      { class: 'page review' },
      backBar(s.cardId.startsWith('imp-') ? '#/import' : `#/card/${s.cardId}`, s.title),
      compare.stage,
      compare.controls,
      compare.legend,
      strip,
      h('section', { class: 'rv-score' }, h('div', { class: 'rv-num' }, String(r.score)), h('div', null, h('div', { class: 'eyebrow' }, '与机位卡的吻合度'), h('p', null, r.summary))),
      h('section', { class: 'rv-tip' }, h('div', { class: 'eyebrow' }, '下一组这样拍'), h('p', null, r.tip)),
      h(
        'section',
        { class: 'panel' },
        h('h3', null, '逐项对照'),
        h(
          'ul',
          { class: 'rv-items' },
          ...r.items.map((it) => h('li', { class: it.status }, h('i'), h('span', { class: 'rv-label' }, it.label), h('span', { class: 'rv-detail' }, it.detail), h('span', { class: 'rv-status' }, STATUS_LABEL[it.status]))),
        ),
      ),
      s.trace
        ? h(
            'section',
            { class: 'panel rv-trace' },
            h('h3', null, '现场记录'),
            h('p', { class: 'muted' }, `从开始记录到这组连拍，共 ${s.trace.seconds} 秒、${s.trace.frames} 帧画面。导出后可以用 npm run replay 离线回放，逐条查看指令是怎么得出的。`),
            h('button', { class: 'btn small ghost', onclick: () => deliverFile(s.trace!) }, `导出记录（${formatSize(s.trace.blob.size)}）`),
          )
        : null,
      h('div', { class: 'btn-row' }, download, h('a', { class: 'btn ghost', href: `#/guide/${s.cardId}?mode=${s.mode}` }, '再拍一组')),
      h('p', { class: 'footnote' }, '照片只保存在当前页面的内存里，离开或刷新后不保留；需要的话先点「保存这张」。'),
    ),
  );
}
