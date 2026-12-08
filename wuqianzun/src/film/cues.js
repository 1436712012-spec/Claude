// The film's single source of time. Picture and score both read from here, so sync holds by construction.
export const FPS = 24, DURATION = 180, FRAMES = FPS * DURATION;

// shot boundaries in seconds (SCRIPT.md, second draft)
export const SHOTS = [
  ['01', 0, 11], ['02', 11, 15], ['03', 15, 18],
  ['04', 18, 24], ['05', 24, 30], ['06', 30, 33], ['07', 33, 36],
  ['08', 36, 42], ['09', 42, 49], ['10', 49, 55], ['11', 55, 57], ['12', 57, 61], ['13', 61, 65], ['14', 65, 69], ['15', 69, 74],
  ['16', 74, 84], ['17', 84, 94], ['18', 94, 104],
  ['19', 104, 109], ['20', 109, 110], ['21', 110, 115], ['22', 115, 120], ['23', 120, 124], ['24', 124, 127], ['25', 127, 130],
  ['26', 130, 134], ['27', 134, 142], ['28', 142, 151], ['29', 151, 166],
  ['30', 166, 173], ['31', 173, 180],
];

export const CUE = {
  FLASH: 109.5,          // the frame the picture is pure white; every sound stops on this sample
  ICE_RELEASE: 55.0,     // the girl lets go (shot 11 is the flight, overcranked)
  ICE_HIT: 57.4,         // visor cracks
  BATTERY_OUT: 66.6,     // click: the battery leaves his pack
  POCKET: 71.8,          // the young man pushes it into his chest pocket
  BATTERY_IN: 145.2,     // click: the battery goes back into the empty slot. Nothing lights.
  SWEEP: [166.4, 172.4], // the knife sweeps the picture back into print
  DOOR_STOP: 36.2,       // the sealed door finishes rolling open: one heavy stop under the first frames of 08
};

// subtitles: [start, end, text]
export const SUBS = [
  [0.6, 4.4, '科学家说，太阳会爆炸。地球逃走了。'],
  [4.8, 7.4, '很多年过去，太阳还好好的。'],
  [7.8, 10.8, '我们都确定，说“会”的人在撒谎。'],
  [37, 41, '五千人。'],
  [75, 79, '一小时。'],
  [111, 115, '太阳氦闪爆发了。'],
  [131, 134, '四十年。'],
];

// the world of the memory (see src/glsl/world.js for the control centre's shape).
// The last five thousand come out of the sealed door of the Earth Engine control centre (z = gateZ)
// in groups, and are walked down the road between two crowds toward the coast (+z).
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
