// The geography of the memory, shared by the march pass (geometry, light) and the style pass (carving).
//
// After the rebels take the Earth Engine control centre, its great sealed door rolls open and the
// last five thousand come out in groups, walked toward the coast between two walls of people.
//   -z  : the control centre. A facade running out of frame both ways, the door slid open in it,
//         the hall behind the door, and the city-sized complex beyond. Past that, on the horizon,
//         the plasma beams of the Earth Engines.
//   +z  : the road to the shore, then the frozen sea.
// z = uGateZ is the face of the wall; everything here is placed relative to it.

export const CENTRE = {
  doorHW: 6.5, doorH: 8.5,                  // the opening: 13 m wide, 8.5 m high
  wallT: 6.0,                               // depth of the door passage
  wallH: 10.0, plinthH: 7.0, plinthD: 1.5,  // two tiers: a plinth standing proud of the upper wall
  leafW: 7.2, leafT: 2.4, leafH: 9.2,       // each door leaf, slid open along the facade
  hallHW: 12.0, hallH: 9.5, hallD: 30.0,    // the hall the column is still walking out of
  apron: 8.0,                               // the crowd is held back this far from the wall
};

const f = (x) => (Number.isInteger(x) ? x.toFixed(1) : String(x));

export const WORLD_GLSL = /* glsl */ `
const float DOOR_HW=${f(CENTRE.doorHW)}, DOOR_H=${f(CENTRE.doorH)};
const float WALL_T=${f(CENTRE.wallT)}, WALL_H=${f(CENTRE.wallH)}, PLINTH_H=${f(CENTRE.plinthH)}, PLINTH_D=${f(CENTRE.plinthD)};
const float LEAF_W=${f(CENTRE.leafW)}, LEAF_T=${f(CENTRE.leafT)}, LEAF_H=${f(CENTRE.leafH)};
const float HALL_HW=${f(CENTRE.hallHW)}, HALL_H=${f(CENTRE.hallH)}, HALL_D=${f(CENTRE.hallD)};
const float APRON=${f(CENTRE.apron)};
float sdBox(vec3 p, vec3 b){ vec3 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.); }

// The Earth Engines: plasma beams standing on the horizon behind the control centre (-z), far inland.
// Placed by hand (azimuth from straight behind the door, radians): a few close to the axis, more off to the sides.
const int NB = 11;
const float BEAM_A[11] = float[11](-.31, -.235, -.105, -.074, .045, .185, .212, .36, -.55, .5, -.77);
const float BEAM_T[11] = float[11](.5, .95, .4, .7, 1.15, .62, .34, .8, .7, .6, .5);    // how high before it thins out
// Returns the core intensity (about 1 on a beam's axis). Angular, so it stays put as the camera moves.
float engineBeams(vec3 d, out float taper){
  taper = 0.;
  if(d.z > -.08) return 0.;
  float az = atan(d.x, -d.z);
  float el = asin(clamp(d.y,-1.,1.));
  float s = 0.;
  for(int i=0;i<NB;i++){
    float fi = float(i), top = BEAM_T[i];
    float w = (.0018 + .0022*hash11(fi*3.77+.2)) * (1.-.6*clamp(el/top,0.,1.));
    float x = (az-BEAM_A[i])/w;
    float k = exp(-x*x*1.6) * (1.-smoothstep(top*.15, top, el)) * step(-.01, el) * (.6+.4*hash11(fi*1.93));
    if(k > s){ s = k; taper = clamp(el/top,0.,1.); }
  }
  return s;
}
float engineBeams(vec3 d){ float t; return engineBeams(d, t); }
// each engine lights the sky around the foot of its beam; between them the sky stays dark
float horizonGlow(vec3 d){
  if(d.z > -.05) return 0.;
  float az = atan(d.x, -d.z), el = max(asin(clamp(d.y,-1.,1.)),0.);
  float s = 0.;
  for(int i=0;i<NB;i++){
    float fi = float(i);
    float x = az-BEAM_A[i];
    float wd = .035+.03*hash11(fi*2.71);
    s += (.5+.5*hash11(fi*1.93))*exp(-x*x/(wd*wd));
  }
  return clamp(s,0.,1.)*exp(-el*8.)*(1.-smoothstep(-.25,-.05,d.z));
}
`;
