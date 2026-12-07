import { clamp } from '../core/util.js';

// Original wording written for this short; only the single line at the flash quotes the novel.
export const SUBS = [
  { a: 0.5, b: 7.6, text: '为了躲开即将到来的太阳氦闪，人类推着地球，离开了太阳。', cls: 'card', line: 0 },
  { a: 2.7, b: 7.6, text: '许多年过去，太阳依然如故。人们开始相信：氦闪是一场骗局。', cls: 'card', line: 1 },
  { a: 4.9, b: 7.6, text: '叛军攻下了控制中心。最后五千名地球派，被判处死刑。', cls: 'card', line: 2 },
  { a: 39.0, b: 43.6, text: '一死？对他们来说，太便宜了。', cls: 'mono' },
  { a: 70.4, b: 73.6, text: '一小时后', cls: 'time' },
  { a: 85.8, b: 89.6, text: '太阳氦闪爆发了。', cls: 'flash' },
  { a: 114.6, b: 119.4, text: '冰海 · 五千尊', cls: 'title' },
  { a: 115.6, b: 119.4, text: '据刘慈欣《流浪地球》第三章“叛乱”结尾改编 · 同人影像习作', cls: 'credit' },
];

export function createSubtitles(root) {
  const els = SUBS.map((s) => {
    const e = document.createElement('div');
    e.className = `sub ${s.cls}`;
    if (s.line !== undefined) e.style.setProperty('--line', s.line);
    e.textContent = s.text;
    root.appendChild(e);
    return e;
  });
  return (t) => {
    SUBS.forEach((s, i) => {
      const fi = s.cls === 'flash' ? 0.12 : 0.6, fo = 0.6;
      const o = clamp((t - s.a) / fi) * clamp((s.b - t) / fo);
      els[i].style.opacity = o.toFixed(3);
      els[i].style.visibility = o > 0.001 ? 'visible' : 'hidden';
    });
  };
}
