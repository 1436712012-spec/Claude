// The five thousand: one table that the picture and the sound both read.
// For every person in the formation it says where they stand, when their warmth goes out, and which note they hold
// in the sound of the hour. A dot on the thermal record goes dark on the same sample its voice stops.
//
// The formation is 100 × 50. It dies from the outside in; the thirty nearest the centre are still warm when the
// thermal record (shot 22) ends, and go out one by one in the woodcut (shot 23). The last of all is the hunched old
// man with the cracked visor, at the centre: his note is E4, and it is the only one left when it stops.

export const COLS = 100, ROWS = 50, N = COLS * ROWS;
export const OLD_MAN = 25 * COLS + 50;
export const SURVIVE = 30;
export const OLD_MAN_MIDI = 64;

function hash(i) { const n = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return n - Math.floor(n); }

// times in seconds from the start of shot 22; d22, d23 = the lengths of shots 22 and 23
export function schedule(d22, d23) {
  const key = new Float64Array(N), order = [...Array(N).keys()];
  for (let k = 0; k < N; k++) {
    const i = k % COLS, j = Math.floor(k / COLS);
    const dx = (i - (COLS - 1) / 2) / (COLS / 2), dy = (j - (ROWS - 1) / 2) / (ROWS / 2);
    key[k] = k === OLD_MAN ? -1 : Math.max(Math.abs(dx), Math.abs(dy)) + (hash(k) - 0.5) * 0.06;
  }
  order.sort((a, b) => key[b] - key[a]);                              // outermost first, the old man last
  const t = new Float64Array(N), M = N - SURVIVE;
  order.forEach((k, r) => {
    t[k] = r < M
      ? 0.4 + (d22 - 0.6) * Math.pow(r / (M - 1), 0.9)                 // a steady countdown through the thermal record
      : d22 + 0.3 + (d23 - 0.8) * Math.pow((r - M) / (SURVIVE - 1), 1.3);   // then one by one, further and further apart
  });
  return { t, order };
}

// the note each person holds: E minor with an added ninth, E2–E5, a few cents apart from one another
export function voices() {
  const pcs = [4, 6, 7, 11], pool = [];
  for (let m = 40; m <= 76; m++) if (pcs.includes(m % 12)) pool.push(m);
  const midi = new Float64Array(N), pan = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    const i = k % COLS, h = hash(k * 7 + 3), g = hash(k * 13 + 5);
    const c = Math.floor(Math.pow(h, 1.15) * pool.length * 0.999), m = pool[Math.min(pool.length - 1, Math.max(0, Math.round(c + (g - 0.5) * 2)))];
    midi[k] = k === OLD_MAN ? OLD_MAN_MIDI : m + (hash(k * 31 + 11) - 0.5) * 0.24;
    pan[k] = ((i - (COLS - 1) / 2) / ((COLS - 1) / 2)) * 0.95;          // the formation is spread across the stereo field
  }
  return { midi, pan };
}

// shot 37: the five thousand rise out of the bottom of the frame into the night sky and settle as the points of the
// title. Each one starts at `start` and lands at start + flight (seconds into the shot); the old man is the last to land.
export function rise(k) {
  if (k === OLD_MAN) return { start: 1.3, flight: 0.85 };
  return { start: 0.05 + 1.2 * Math.pow(hash(k * 3 + 1), 0.8), flight: 0.6 + 0.25 * hash(k * 5 + 2) };
}
