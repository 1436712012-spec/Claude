/** What the game tells the musicians. */
import type { Happening, World } from '../game/world';
export type Scene = 'hush' | 'title' | 'lens' | 'lesson' | 'stage' | 'boss' | 'rest' | 'dawn' | 'out';
export interface Sound {
  /** browsers only allow sound after a click */
  unlock(): void;
  scene(s: Scene, stage?: number): void;
  hear(h: Happening): void;
  touch(kind: 'aim' | 'choose' | 'letter' | 'card' | 'mark', i?: number): void;
  update(real: number, w: World): void;
  volume(music: number, effects: number): void;
  pause(on: boolean): void;
}
export class Silence implements Sound { unlock() {} scene() {} hear() {} touch() {} update() {} volume() {} pause() {} }
