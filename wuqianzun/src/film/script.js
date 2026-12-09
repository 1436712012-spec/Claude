// SCRIPT.md is the edit. This reads its two tables: the shot list (五 分镜表) and the text list (四 字幕).
// Times are on the screen clock: seconds from the first frame of the film.
//   shot row: | 11 | 0:47–0:57 | 木 | lens | picture | sound |
//   text row: | 0:36.4–0:39.6 | 有人说，这是一个骗局。 | 印 | note |
const SHOT_ROW = /^\| (\d\d) \| (\d+):(\d\d(?:\.\d+)?)–(\d+):(\d\d(?:\.\d+)?) \| ([^|]*) \| ([^|]*) \| ([^|]*) \| ([^|]*) \|$/;
const TEXT_ROW = /^\| (\d+):(\d\d(?:\.\d+)?)–(\d+):(\d\d(?:\.\d+)?) \| ([^|]*) \| (刻|印|卡|画内) \|/;
const sec = (m, s) => +m * 60 + +s;

export function parseScript(md) {
  const shots = [], text = [];
  for (const l of md.split('\n')) {
    let m = l.match(SHOT_ROW);
    if (m) { shots.push({ id: m[1], a: sec(m[2], m[3]), b: sec(m[4], m[5]), ink: m[6].trim(), lens: m[7].trim(), what: m[8].trim() }); continue; }
    m = l.match(TEXT_ROW);
    if (m) text.push({ a: sec(m[1], m[2]), b: sec(m[3], m[4]), text: m[5].trim(), kind: m[6] });
  }
  if (!shots.length) throw new Error('SCRIPT.md: no shot rows found');
  for (let i = 1; i < shots.length; i++) {
    if (shots[i].a !== shots[i - 1].b) throw new Error(`SCRIPT.md: gap or overlap before shot ${shots[i].id}`);
    if (+shots[i].id !== +shots[i - 1].id + 1) throw new Error(`SCRIPT.md: shot ${shots[i].id} out of order`);
  }
  return { shots, text, duration: shots[shots.length - 1].b };
}
