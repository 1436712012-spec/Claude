/**
 * A night in parts. Holding up both hands for seven minutes is tiring, so the evening is written down at the beginning of
 * every watch: what was won, how it was played, every hole in the sky. Whoever comes back goes on from there, and the star
 * chart of the morning is still the whole night.
 */
import type { Perk, World } from './world';

/** holes: x, y, size and watch of every star, one after the other */
export interface Kept { v: 1; watch: number; perks: Perk[]; score: number; relit: number; stats: World['stats']; holes: number[] }
const PERKS = Object.keys({ twin: 1, pierce: 1, rapid: 1, quick: 1, wick: 1, graze: 1, ember: 1, lead: 1, blade: 1 } satisfies Record<Perk, 1>), short = (x: number) => Math.round(x * 1000) / 1000;

export const pack = (w: World, watch: number, relit: number): Kept => ({ v: 1, watch, perks: [...w.perks], score: w.score, relit, stats: { ...w.stats }, holes: w.stars.flatMap((s) => [short(s.x), short(s.y), short(s.size), s.stage]) });

/** What a browser gives back may come from another version, be cut off or changed by hand: it is taken whole or not at all. */
export function unpack(raw: unknown, like: World['stats']): Kept | null {
  const k = raw as Kept, count = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0, whole = (x: unknown, a: number, b: number) => Number.isInteger(x) && (x as number) >= a && (x as number) <= b;
  if (!k || typeof k !== 'object' || k.v !== 1 || !whole(k.watch, 1, 4) || !count(k.score) || !count(k.relit)) return null;
  if (!Array.isArray(k.perks) || !k.perks.every((p) => PERKS.includes(p)) || !k.stats || typeof k.stats !== 'object' || !Object.keys(like).every((s) => count(k.stats[s as keyof typeof like]))) return null;
  if (!Array.isArray(k.holes) || k.holes.length % 4 || !k.holes.every((x, i) => (i % 4 === 3 ? whole(x, 0, 4) : i % 4 === 2 ? count(x) && x < 9 : Number.isFinite(x) && Math.abs(x) < 99))) return null;
  return k;
}

/** into a world that was just reset. The lamp is full again, and the level is the one chosen now. */
export function restore(w: World, k: Kept) {
  for (const p of k.perks) w.perks.add(p); if (w.perks.has('wick')) w.maxLives += 2; w.lives = w.maxLives; w.score = k.score;
  for (const s of Object.keys(w.stats) as (keyof World['stats'])[]) w.stats[s] = k.stats[s];
  for (let i = 0; i < k.holes.length; i += 4) w.stars.push({ x: k.holes[i], y: k.holes[i + 1], size: k.holes[i + 2], stage: k.holes[i + 3] });
}
