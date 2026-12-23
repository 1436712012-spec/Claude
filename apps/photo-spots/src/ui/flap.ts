// 翻牌字：车站时刻表那种一格一格翻的字。只有变化的格子会翻，所以扫一眼就知道哪几班变了。
import { h } from './dom.ts';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const DIGIT = /\d/;

export interface Flap {
  el: HTMLElement;
  set(text: string): void;
}

export function flap(cls: string, text = ''): Flap {
  const cells = h('span', { 'aria-hidden': 'true', class: 'fl-cells' });
  const full = h('span', { class: 'visually-hidden' });
  const el = h('span', { class: `flap ${cls}` }, full, cells);
  let cur = '';
  let run = 0;

  function set(next: string) {
    if (next === cur) return;
    const old = [...cur];
    const chars = [...next];
    const id = ++run;
    full.textContent = next;
    while (cells.children.length > chars.length) cells.lastChild!.remove();
    chars.forEach((c, i) => {
      let cell = cells.children[i] as HTMLElement | undefined;
      if (!cell) cells.append((cell = h('i', null, cur && !calm.matches ? '' : c)));
      if (old[i] === c && cell.textContent === c) return;
      if (!cur || calm.matches || !cell.isConnected) {
        cell.textContent = c;
        return;
      }
      // 数字先翻过两张别的牌再停下，汉字直接翻到位
      const via = DIGIT.test(c) ? [String((Number(c) + 7) % 10), String((Number(c) + 9) % 10), c] : [c];
      const target = cell;
      let k = 0;
      const turn = () => {
        if (id !== run) {
          // 翻到一半又变了：交给新的一轮，避免停在中间那张牌上
          return;
        }
        target.textContent = via[k++];
        target.animate([{ transform: 'rotateX(88deg)', opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 95, easing: 'ease-out' });
        if (k < via.length) setTimeout(turn, 80);
      };
      setTimeout(turn, i * 28);
    });
    cur = next;
  }
  set(text);
  return { el, set };
}
