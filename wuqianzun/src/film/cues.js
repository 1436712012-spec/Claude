// The film's single source of time. Picture and score both read from here, so sync holds by construction.
//
// Two clocks:
//  - the screen clock: seconds from the first frame. The edit (which shot is on screen when) comes from SCRIPT.md
//    through edit.gen.js, so re-timing the script re-times the film.
//  - the story clock: where the column is on its walk from the sealed door to the shore. The woodcut memory is one
//    continuous walk seen in pieces, with other records cut in between (the verdict, a card). Each memory shot
//    looks at the walk from STORY[id] seconds onward, in real time, so a cut never makes anyone jump.
import { EDIT } from './edit.gen.js';

export const FPS = 24, DURATION = EDIT.duration, FRAMES = Math.round(FPS * DURATION);
export const SHOTS = EDIT.shots.map((s) => [s.id, s.a, s.b]);
const shot = (id) => { const s = EDIT.shots.find((x) => x.id === id); if (!s) throw new Error(`no shot ${id}`); return s; };

// the story clock at the first frame of each memory shot
export const STORY = {
  '11': 34,   // the door has finished opening; groups walk out of the hall's light (crane up over the wall)
  '14': 45,   // tracking beside the old man and the young escort
  '15': 50,   // the girl points at the Sun, then at him, and lifts the ice; she lets go at story 55
  '16': 55,   // the ice in flight
  '17': 57,   // it hits his visor at story 57.4
};
export const storyAt = (id, t) => STORY[id] + (t - shot(id).a);

export const CUE = {
  DOOR_STOP: shot('11').a,                 // the sealed door stops on the first frame of 11
  ICE_RELEASE: shot('16').a,               // 16 is the flight: the sound is drawn out of it
  ICE_HIT: shot('17').a + 0.4,             // the visor cracks
  BATTERY_OUT: shot('19').a + 1.0,         // click: the battery leaves his pack
  POCKET: shot('20').a + 1.8,              // the young man pushes it into his chest pocket and holds it there
  FLASH: shot('26').a + 0.5,               // the frame the picture is pure white; every sound stops on this sample
  SHORE: shot('24').a,                     // the hymn arrives from across the ice
  BATTERY_IN: shot('34').a + 2.0,          // click: the battery goes back into the empty slot. Nothing lights.
  SWEEP: [shot('36').a, shot('36').a + 3], // the knife re-cuts the escort's drawing into a grey print
};
// the beats that happen on both clocks must agree
if (Math.abs(storyAt('17', CUE.ICE_HIT) - 57.4) > 1e-9 || storyAt('16', CUE.ICE_RELEASE) !== 55) throw new Error('story and screen clocks disagree');

// text: [start, end, text, kind] on the screen clock (kind: 刻 carved, 印 printed, 卡 card, 画内 in the picture)
export const SUBS = EDIT.text.map((x) => [x.a, x.b, x.text, x.kind]);

// the world of the memory (see src/glsl/world.js for the control centre's shape).
// The last five thousand come out of the sealed door of the Earth Engine control centre (z = gateZ)
// in groups, and are walked down the road between two crowds toward the coast (+z). Times here are story times.
export const WORLD = {
  colStartZ: -38, colStartT: 36, colSpeed: 0.9,
  colFront: (t) => WORLD.colStartZ + WORLD.colSpeed * (t - WORLD.colStartT),
  victimFile: -2.375,                  // left file of the column (x)
  victimRowOff: -2.4,                  // cell centre behind the column front
  escortX: -3.45,                      // the young man walks between the column and the crowd
  escortFileX: -3.325,                 // centre of the escorts' file on the left of the first group
  girl: [-4.86, -21.62],               // front row of the left crowd (snapped to a lining cell centre)
  gateZ: -90,                          // face of the control centre's wall
  shoreZ: 60,                          // the land steps down onto the sea ice
  // the hall light behind the open door: the only light on the road
  doorLight: { pos: [0, 7.2, -96], target: [0, 0, -30], col: [0.82, 0.9, 1.0] },
  sunDir: [0.72, 0.24, -0.66],         // low in the sky, to the right of the road as the column walks
  skyY: 64,                            // above the tallest roof of the complex
};
