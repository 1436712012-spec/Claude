// Code editor: a transparent textarea over a highlighted <pre>. The overlay
// also shows the node being evaluated right now, and underlines errors.

import { tokenize } from '../lang/lexer.js';
import { BUILTINS } from '../lang/parser.js';

const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

export class Editor {
  constructor(textarea, pre) {
    this.ta = textarea;
    this.pre = pre;
    this.live = null;   // {start, end}
    this.error = null;  // {start, end}
    this.spells = new Set();
    this.lastHtml = '';
    textarea.addEventListener('scroll', () => this.syncScroll());
    textarea.addEventListener('keydown', (e) => this.onKey(e));
  }

  get value() { return this.ta.value; }
  set value(v) { this.ta.value = v; this.render(); }

  setSpells(names) { this.spells = new Set(names); }
  setLive(span) {
    const same = (a, b) => (a === b) || (a && b && a.start === b.start && a.end === b.end);
    if (same(span, this.live)) return;
    this.live = span; this.render();
  }
  setError(span) { this.error = span; this.render(); }

  onKey(e) {
    if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      const { selectionStart: s, selectionEnd: t, value } = this.ta;
      this.ta.value = value.slice(0, s) + '  ' + value.slice(t);
      this.ta.selectionStart = this.ta.selectionEnd = s + 2;
      this.ta.dispatchEvent(new Event('input'));
    }
  }

  syncScroll() {
    this.pre.scrollTop = this.ta.scrollTop;
    this.pre.scrollLeft = this.ta.scrollLeft;
  }

  render() {
    const src = this.ta.value;
    const n = src.length;
    const cls = new Array(n).fill('');
    for (const t of tokenize(src, { lenient: true, comments: true })) {
      if (t.type === 'eof') continue;
      let c = '';
      if (t.type === 'kw') c = t.value === 'true' || t.value === 'false' ? 'num' : 'kw';
      else if (t.type === 'num') c = 'num';
      else if (t.type === 'comment') c = 'com';
      else if (t.type === 'op') c = 'op';
      else if (t.type === 'error') c = 'bad';
      else if (t.type === 'ident') c = this.spells.has(t.value) ? 'spell' : BUILTINS[t.value] ? 'builtin' : 'id';
      for (let i = t.start; i < t.end; i++) cls[i] = c;
    }
    const live = this.live, err = this.error;
    let html = '';
    let i = 0;
    const key = (k) => `${cls[k]}|${live && k >= live.start && k < live.end ? 1 : 0}|${err && k >= err.start && k < err.end ? 1 : 0}`;
    while (i < n) {
      const k0 = key(i);
      let j = i + 1;
      while (j < n && key(j) === k0 && src[j] !== '\n') j++;
      if (src[i] === '\n') { html += '\n'; i++; continue; }
      const [c, l, e] = k0.split('|');
      const classes = [c && `tk-${c}`, l === '1' && 'live', e === '1' && 'err'].filter(Boolean).join(' ');
      const text = esc(src.slice(i, j));
      html += classes ? `<span class="${classes}">${text}</span>` : text;
      i = j;
    }
    html += '\n';
    if (html !== this.lastHtml) { this.pre.innerHTML = html; this.lastHtml = html; }
    this.syncScroll();
  }

  /** Scroll so that the live span is visible inside the editor. */
  reveal(span) {
    if (!span) return;
    const before = this.ta.value.slice(0, span.start);
    const line = before.split('\n').length - 1;
    const lh = parseFloat(getComputedStyle(this.ta).lineHeight) || 20;
    const top = line * lh;
    if (top < this.ta.scrollTop || top > this.ta.scrollTop + this.ta.clientHeight - lh * 2) {
      this.ta.scrollTop = Math.max(0, top - this.ta.clientHeight / 3);
      this.syncScroll();
    }
  }
}
