import { LIB } from './lib.js';
import { WORLD_GLSL } from './world.js';

// Ray-marched world -> G-buffer.  o0 = (lit HDR colour, distance)  o1 = (normal*.5+.5, material/256)
export const MARCH_VS = /* glsl */ `
in vec3 position; out vec2 vUv;
void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }`;

export const MARCH_FS = /* glsl */ `
precision highp float; precision highp int;
in vec2 vUv;
layout(location=0) out vec4 o0;
layout(location=1) out vec4 o1;
${LIB}
${WORLD_GLSL}
uniform vec3 uCamPos, uCamF, uCamR, uCamU; uniform float uTanH, uAspect;
uniform sampler2D uPrims; uniform int uNumFig; uniform vec4 uFigB[4]; uniform vec4 uFigR[4];
uniform vec4 uHead[4];      // head centre (xyz) of each hero
uniform vec4 uHeadF[4];     // head forward (xyz), visor crack amount (w)
uniform vec4 uBatt[4];      // battery world pos, intensity
uniform vec4 uMask[6];      // xz of crowd cells replaced by heroes
uniform vec3 uLampPos, uLampDir, uLampCol; uniform vec3 uSunDir;
uniform float uTime, uColFront, uSkyY;
uniform float uRaise;      // 13: seconds into the vote (<0: no vote)
uniform float uConvex;     // 20 only: the visor is a convex mirror that holds the world (elsewhere it is black glass)
uniform int uHide;         // a hero the camera stands inside (a point of view): left out of the primary rays, kept in mirrors
bool gRefl = false;        // marching a reflection
uniform vec4 uClear;       // xz rectangle (xmin,xmax,zmin,zmax) emptied of crowd: room for a camera inside it
uniform vec4 uScene;       // x lining crowd, y condemned column, z control centre + complex + engines, w the five thousand on the ice
uniform vec4 uScene2;      // x the crowd on the shore
uniform sampler2D uDeath;  // 100 x 50: when each of the five thousand goes cold, seconds from the start of shot 22 (hour.js)
uniform float uHour;       // the clock of that hour (1e4: long after)
uniform float uLookUp;     // the shore crowd's heads tipped back to the sky (0..1)
uniform float uSeaLight;   // the pale sea ice lights whatever faces it (the shore crowd's faces, 24)
uniform vec2 uFrost;       // a hero standing among the five thousand: x his slot (-1: none), y 1 while he is still warm
uniform float uGateZ;      // face of the control centre's wall (see world.js); the crowd stops APRON short of it
uniform float uShoreZ;     // where the land steps down onto the sea ice

// ---------------- crowd figure (cheap, procedural) ----------------
// mirrored evaluation: each side reads its own pose parameters, so one pass covers both limbs
vec2 simpleFig(vec3 p, float seed, float armUp, float ph, float walk){
  float sd = p.x>0.?1.:-1.;
  vec3 m = vec3(abs(p.x), p.y, p.z);
  float sw = sin(ph)*walk*sd;
  // legs
  vec3 h=vec3(.092,.92,0.), a=vec3(.1,.085,sw*.3);
  vec3 k=mix(h,a,.5)+vec3(.005,0.,.035+max(sw,0.)*.07);
  float d = smin(sdRoundCone(m,h,k,.104,.078), sdRoundCone(m,k,a,.074,.062), .03);
  float boots = sdRoundCone(m,a+vec3(0.,-.015,-.025),a+vec3(0.,-.045,.125),.064,.05);
  // torso: hip, waist and chest lobes -> a real waist and a broad chest
  float tor = sdRoundCone(m, vec3(.07,.9,0.), vec3(.06,1.06,0.), .112, .098);
  tor = smin(tor, sdRoundCone(m, vec3(.06,1.06,0.), vec3(.092,1.29,-.008), .098, .128), .06);
  tor = smin(tor, sdRoundCone(m, vec3(.08,1.32,-.01), vec3(.215,1.355,-.015), .11, .086), .05);   // shoulder
  float fab = smin(d, tor, .06);
  // arms (per side)
  vec3 s=vec3(.225,1.345,-.015), e, w;
  float up = sd>0. ? armUp : 0.;
  float pose = fract(seed*7.31);
  if(pose<.25 && walk<.01){ e=vec3(.26,1.1,.06); w=vec3(.12,1.14,.21); }            // arms folded / hands held in front
  else { e=vec3(.27,1.08,-.02-sw*.1); w=vec3(.26,.86,.06-sw*.14); }
  float ku = 0.;
  if(up>0.){                                         // the hand goes up: out and forward, then straight overhead
    ku = up*up*(3.-2.*up);
    vec3 eu=vec3(.25,1.63,.03), wu=vec3(.245,1.93,.045), em=vec3(.4,1.34,.24), wm=vec3(.4,1.5,.48);
    e = ku<.5 ? mix(e,em,ku*2.) : mix(em,eu,ku*2.-1.); w = ku<.5 ? mix(w,wm,ku*2.) : mix(wm,wu,ku*2.-1.);
  }
  // a raised arm is drawn as a vote, not as a sleeve: thinned to a stroke, ending in an open hand
  float rs = mix(1., .6, ku);
  float arm = smin(sdRoundCone(m,s,e,.078*rs,.064*rs), sdRoundCone(m,e,w,.064*rs,.053*rs), .025*rs);
  float hand = ku>.5 ? sdRBox(m-(w+vec3(0.,.085,.004)), vec3(.05,.075,.012), .012)
                    : sdRoundCone(m, w, w+normalize(w-e)*.1, .05, .043);
  arm = min(arm, hand);
  fab = smin(fab, arm, .035);
  fab += .0009*(.5+.5*cos(p.y*100.));   // quilting
  float ring = sdRoundCone(p, vec3(0.,1.43,-.005), vec3(0.,1.465,0.), .118, .11);
  vec3 hc = vec3(0.,1.575,.02);
  float hel = max(length((p-hc)*vec3(1.,.95,1.02))-.134, p.z-hc.z-.104);
  float pack = sdRBox(p-vec3(0.,1.22,-.16), vec3(.13,.17,.055), .03);
  float bat = sdRBox(p-vec3(0.,1.15,-.222), vec3(.048,.066,.018), .01);
  vec2 r = vec2(fab, 201.);
  if(boots<r.x) r=vec2(boots,206.);
  if(ring<r.x) r=vec2(ring,202.);
  if(hel<r.x){ vec3 hd=normalize(p-hc); r=vec2(hel, hd.z>.62?203.:202.); }
  if(pack<r.x) r=vec2(pack,204.);
  if(bat<r.x) r=vec2(bat,205.);
  if(up>.5 && arm<r.x+.012) r.y = 207.;              // a hand that went up for the verdict prints white
  return r;
}

bool masked(vec2 c){ for(int i=0;i<6;i++){ if(length(c-uMask[i].xy)<.55) return true; } return false; }

// people lining the road (both sides), domain repetition with conservative stepping
vec2 lining(vec3 p){
  float side = p.x>0.?1.:-1.;
  vec2 q = vec2(abs(p.x)-4.4, p.z);
  const float CS=.92;
  // empty beyond the ends of the crowd: step straight to the end plane (cell-boundary steps would crawl)
  float zmin = max(-110.*CS, uGateZ+APRON), zmax = 15.*CS;
  float dz = max(q.y-zmax, zmin-q.y);
  if(q.x < -.48) return vec2(max(-q.x-.46, dz), 0.);
  if(dz > 0.) return vec2(dz+.02, 0.);
  vec2 cell = floor(q/CS);
  if(cell.x>12.){ return vec2(max(q.x-13.*CS,.05), 0.); }
  if(cell.x<0.){ return vec2(max(-q.x,.0)+.03, 0.); }
  vec2 ctr = (cell+.5)*CS;
  vec2 b = CS*.5-abs(q-ctr);
  vec2 res = vec2(max(min(b.x,b.y),0.)+.03, 0.);
  float occ = hash21(cell*1.7+side*5.3);
  vec2 wc = vec2(side*(ctr.x+4.4), ctr.y);
  if(occ<.08 || masked(wc) || cell.y<-110. || cell.y>14.) return res;
  if(wc.x>uClear.x && wc.x<uClear.y && wc.y>uClear.z && wc.y<uClear.w) return res;
  if(wc.y<zmin+CS*.5) return res;
  vec2 h = hash22(cell+side*37.1);
  vec2 lq = q-ctr-(h-.5)*.26;
  float a = -PI*.5 + (hash21(cell+3.3)-.5)*1.1 + (cell.x>0.?0.:0.);
  vec3 lp = vec3(lq.x, p.y, lq.y);
  vec3 f = vec3(sin(a),0.,cos(a)), rgt = vec3(cos(a),0.,-sin(a));
  vec3 fp = vec3(dot(lp,rgt)*side, lp.y, dot(lp,f));
  float sc = hash21(cell+9.1)<.1 ? .74 : .92+.16*h.x;
  float tl = (hash21(cell+5.7)-.5)*.14; fp.yz = mat2(cos(tl),sin(tl),-sin(tl),cos(tl))*fp.yz;
  float tx = (hash21(cell+8.2)-.5)*.1; fp.xy = mat2(cos(tx),sin(tx),-sin(tx),cos(tx))*fp.xy;
  // 13, the verdict: every hand goes up, on the same accelerating rhythm as the tally carved round the frame
  float raise = uRaise<0. ? 0. : clamp((uRaise-(.5+2.7*pow(hash21(cell+side*11.7+4.4),.6)))/.45,0.,1.);
  vec2 fr = simpleFig(fp/sc, h.y, max(step(.7,hash21(cell+1.9)), raise), 0., 0.);
  fr.x *= sc;
  if(fr.y>204.5 && fr.y<205.5) fr.y = 204.;   // the crowd's warmth is not taken: no orange for them
  if(fr.y>206.5 && fr.y<207.5 && uRaise<0.) fr.y = 201.;   // outside the vote (13) a raised fist is only a sleeve: the white hands are the verdict's
  return fr.x<res.x ? fr : res;
}

// the condemned: they come out of the door in groups, each walked by its own escorts, toward the sea (+z).
// Cells are 6 files of the condemned plus one file of escorts on either side of each group.
// Masks are matched against unjittered cell centres, so a hero standing in a cell always removes it.
// At the shore the condemned walk on, down the step onto the sea ice; their escorts stop at the edge.
float groundH(vec2 xz);
vec2 column(vec3 p){
  const float CX=.95, CZ=1.6, PER=13.;
  vec2 q = vec2(p.x+2.85, p.z-uColFront);
  if(q.x < -CX-.45) return vec2(-CX-q.x-.43, 0.);
  if(q.x > 7.*CX+.45) return vec2(q.x-7.*CX-.43, 0.);
  // nobody ahead of the front row, nobody deeper than the back of the hall
  float tail = max(-64.*CZ, uGateZ-WALL_T-HALL_D+1.2-uColFront);
  float dz = max(q.y, tail-q.y);
  if(dz > 0.) return vec2(dz+.02, 0.);
  vec2 cell = vec2(clamp(floor(q.x/CX),-1.,6.), floor(q.y/CZ));
  vec2 ctr = (cell+.5)*vec2(CX,CZ);
  vec2 b = vec2(CX,CZ)*.5-abs(q-ctr);
  // no figure reaches within .28 m of a row boundary (half a body depth + jitter < .8): rays running down
  // the road may step that much further, which keeps a 100 m column from eating the step budget
  vec2 res = vec2(max(min(b.x+.01,b.y+.28),0.)+.03, 0.);
  float r = -cell.y-1.;                                // rows behind the front; 0 is the first
  float g = floor(r/PER), k = r-g*PER;
  float len = 8.+floor(hash11(g*3.17+.5)*3.);          // a group is 8-10 rows deep, then 3-5 rows of nobody
  if(k > len-.5){
    // between two groups: step to the nearer group's edge in one go (cell-by-cell steps would crawl)
    float back = -(g*PER+len)*CZ, next = -(g+1.)*PER*CZ;
    return vec2(max(min(back-q.y, q.y-next),0.)+.03, 0.);
  }
  if(ctr.y < tail+.5) return res;
  vec2 gh = hash22(vec2(g*1.31+.2, 4.7));
  float w = g<.5 ? 6. : 4.+floor(gh.x*3.);             // 4-6 abreast; the first group is the full six
  float f0 = g<.5 ? 0. : floor(gh.y*(7.-w));
  float fe = f0+w;                                     // escorts walk in files f0-1 and f0+w
  if(cell.x < f0-1.5 || cell.x > fe+.5) return res;
  vec2 wc = vec2(ctr.x-2.85, ctr.y+uColFront);
  if(masked(wc)) return res;
  float hc = hash21(cell+71.3);
  bool esc = cell.x < f0-.5 || cell.x > fe-.5;
  if(esc){ if(abs(mod(k,3.)-1.)>.5 || hc<.15 || wc.y>uShoreZ-1.5) return res; }   // two or three down each side; none past the edge
  else {
    bool ragged = (k<.5 || k>len-1.5) && (cell.x<f0+.5 || cell.x>fe-1.5);
    if((ragged && hc<.65) || hc<.04) return res;                  // a group has no clean corners
  }
  vec2 h = hash22(cell+71.3);
  vec2 lq = q-ctr-(h-.5)*vec2(.22,.4);
  float a = (h.x-.5)*.25;
  vec3 lp = vec3(lq.x,p.y,lq.y);
  vec3 fp = vec3(dot(lp,vec3(cos(a),0.,-sin(a))), lp.y, dot(lp,vec3(sin(a),0.,cos(a))));
  float sc = .93+.14*h.y;
  fp.y -= groundH(wc);                                 // down the step onto the ice
  vec2 fr = simpleFig(fp/sc, h.x, 0., uTime*5.2+h.y*6.28+cell.y*1.3, .55);
  fr.x*=sc;
  if(esc && fr.y>204.5 && fr.y<205.5) fr.y = 204.;    // the escorts' warmth is not taken: no orange
  return fr.x<res.x ? fr : res;
}

// the escorts who stopped at the edge: one line along the top of the step, facing the sea, once the column is there
vec2 shoreLine(vec3 p){
  const float SX=1.25;
  vec3 q = p-vec3(0.,0.,uShoreZ-1.1);
  float bz = abs(q.z)-.45, bx = abs(q.x+1.)-11.*SX;
  if(max(bz,bx) > .05) return vec2(max(max(bz,bx),.0)+.02, 0.);
  float c = floor(q.x/SX); float cx = (c+.5)*SX;
  vec2 res = vec2(max(SX*.5-abs(q.x-cx),0.)+.03, 0.);
  if(masked(vec2(cx, uShoreZ-1.1)) || hash11(c*7.7+3.) < .12) return res;
  vec3 fp = vec3(q.x-cx-(hash11(c+.3)-.5)*.2, q.y, q.z);
  vec2 fr = simpleFig(fp, hash11(c*1.9), 0., 0., 0.);
  if(fr.y>204.5 && fr.y<205.5) fr.y = 204.;
  return fr.x<res.x ? fr : res;
}

// ---------------- the five thousand, frozen where they stood on the sea ice ----------------
// 100 x 50, as the thermal record had them (hour.js), 1.3 m apart, facing the shore. Each holds the posture the
// cold found it in: standing, hunched, head bowed, head back to the sky, kneeling. Frost roughens every surface.
// While a person is still warm (uHour < death), the crown of the helmet is warm: the second block prints it.
const float ST_SP = 1.3, ST_Z0 = 6.;
vec3 bendX(vec3 p, float y0, float a){               // the body above y0 bent forward by a (into the figure's rest frame)
  float k = smoothstep(y0-.06, y0+.18, p.y);
  float c = cos(a*k), s = sin(a*k);
  vec2 yz = mat2(c,-s,s,c)*vec2(p.y-y0, p.z);
  return vec3(p.x, yz.x+y0, yz.y);
}
vec2 statueAt(vec2 cell){ return vec2((cell.x-49.5)*ST_SP, uShoreZ+ST_Z0+(cell.y+.5)*ST_SP); }
vec2 statues(vec3 p){
  vec2 q = vec2(p.x+50.*ST_SP, p.z-(uShoreZ+ST_Z0));
  vec2 dd = max(-q, q-vec2(100.,50.)*ST_SP);
  float dout = max(dd.x, dd.y);
  if(dout > .2) return vec2(dout-.1, 0.);
  if(p.y > 0.6) return vec2(p.y-.55, 0.);             // nobody on the sea stands taller than this (the ice is 1.4 m down)
  vec2 cell = clamp(floor(q/ST_SP), vec2(0.), vec2(99.,49.));
  vec2 ctr = (cell+.5)*ST_SP;
  vec2 b = ST_SP*.5-abs(q-ctr);
  vec2 res = vec2(max(min(b.x,b.y),0.)+.03, 0.);
  vec2 wc = statueAt(cell);
  if(masked(wc) || (wc.x>uClear.x && wc.x<uClear.y && wc.y>uClear.z && wc.y<uClear.w)) return res;
  vec2 h = hash22(cell*1.37+.5);
  vec2 lq = q-ctr-(h-.5)*.24;
  float yaw = PI + (hash21(cell+2.2)-.5)*.8;          // facing the shore, give or take
  vec3 f = vec3(sin(yaw),0.,cos(yaw)), rgt = vec3(cos(yaw),0.,-sin(yaw));
  vec3 lp = vec3(lq.x, p.y-groundH(wc), lq.y);
  vec3 fp = vec3(dot(lp,rgt), lp.y, dot(lp,f));
  float ps = hash21(cell+7.7);
  if(ps<.12) fp.y += .47;                              // kneeling: sunk to the knees
  fp = bendX(fp, .95, ps<.12 ? .3 : ps<.42 ? .42 : .05);                    // hunched at the hips
  fp = bendX(fp, 1.42, ps>.82 ? -.62 : (ps>.42 && ps<.64) ? .5 : .12);       // the head: back to the sky / bowed
  float sc = .9+.16*h.x;
  vec2 fr = simpleFig(fp/sc, h.y, 0., 0., 0.);
  fr.x *= sc*.8;
  if(fr.x < .04) fr.x += .007*(vnoise3(p*38.)-.5);   // frost: every surface roughened
  float id = fr.y-200.;
  fr.y = id<1.5 ? 209. : id<2.5 ? 210. : id<3.5 ? 211. : id<5.5 ? 212. : 209.;
  if(fr.y>209.5 && fr.y<210.5){                       // the crown of a helmet that is still warm
    vec3 hd = normalize(fp/sc-vec3(0.,1.575,.02));
    if(hd.y>.5 && texelFetch(uDeath, ivec2(cell), 0).r > uHour) fr.y = 213.;
  }
  return fr.x<res.x ? fr : res;
}

// ---------------- the crowd on the shore, watching the sea and then the sky ----------------
vec2 shoreCrowd(vec3 p){
  const float CS=.95;
  vec2 q = vec2(p.x+48., p.z-(uShoreZ-34.));
  vec2 dd = max(-q, q-vec2(96., 32.6));
  float dout = max(dd.x, dd.y);
  if(dout > .2) return vec2(dout-.1, 0.);
  if(p.y > 2.3) return vec2(p.y-2.25, 0.);
  vec2 cell = floor(q/CS);
  vec2 ctr = (cell+.5)*CS;
  vec2 b = CS*.5-abs(q-ctr);
  vec2 res = vec2(max(min(b.x,b.y),0.)+.03, 0.);
  vec2 wc = vec2(ctr.x-48., ctr.y+uShoreZ-34.);
  if(cell.y>33. || hash21(cell*1.3+.7)<.07 || masked(wc)) return res;   // the front row stands at the edge
  if(wc.x>uClear.x && wc.x<uClear.y && wc.y>uClear.z && wc.y<uClear.w) return res;
  vec2 h = hash22(cell+19.1);
  vec2 lq = q-ctr-(h-.5)*.26;
  float yaw = atan(uSunDir.x, uSunDir.z) + (hash21(cell+3.3)-.5)*.6;   // turned to the Sun, their backs to the sea
  vec3 f = vec3(sin(yaw),0.,cos(yaw)), rgt = vec3(cos(yaw),0.,-sin(yaw));
  vec3 lp = vec3(lq.x, p.y-groundH(wc), lq.y);
  vec3 fp = vec3(dot(lp,rgt), lp.y, dot(lp,f));
  float sc = hash21(cell+9.1)<.1 ? .74 : .92+.16*h.x;
  fp = bendX(fp, 1.0, -.06*uLookUp);                  // leaning back a little
  fp = bendX(fp, 1.42, -(.26+.2*hash21(cell+4.4))*uLookUp);    // heads up, to the low Sun
  vec2 fr = simpleFig(fp/sc, h.x, 0., 0., 0.);          // no hands now: only the heads go up
  fr.x *= sc*.85;
  if(fr.y>204.5 && fr.y<205.5) fr.y = 204.;           // no orange for them
  return fr.x<res.x ? fr : res;
}

// ---------------- the Earth Engine control centre ----------------
// the facade with its sealed door rolled open, and the hall the column is walking out of.
// 140 wall, 141 steel (door leaves, rail), 142 the hall's lit far wall, 145 inside the hall
vec2 centre(vec3 p){
  vec3 q = p-vec3(0.,0.,uGateZ);
  float front = PLINTH_D+LEAF_T+.4;
  if(q.z > front+1.) return vec2(q.z-front, 0.);
  float upper = sdBox(q-vec3(0.,WALL_H*.5,-WALL_T*.5), vec3(600.,WALL_H*.5,WALL_T*.5));
  float plinth = sdBox(q-vec3(0.,PLINTH_H*.5,(PLINTH_D-WALL_T)*.5), vec3(600.,PLINTH_H*.5,(PLINTH_D+WALL_T)*.5));
  float house = sdBox(q-vec3(0.,(HALL_H+1.5)*.5,-WALL_T-(HALL_D+2.)*.5), vec3(HALL_HW+2.,(HALL_H+1.5)*.5,(HALL_D+2.)*.5));
  float hole = sdBox(q-vec3(0.,(DOOR_H-1.)*.5,(PLINTH_D-WALL_T)*.5), vec3(DOOR_HW,(DOOR_H+1.)*.5,(PLINTH_D+WALL_T)*.5+.4));
  float hall = sdBox(q-vec3(0.,(HALL_H-1.)*.5,-WALL_T-HALL_D*.5+.2), vec3(HALL_HW,(HALL_H+1.)*.5,HALL_D*.5+.2));
  float d = max(min(min(upper,plinth),house), -min(hole,hall));
  float mat = 140.;
  if(abs(q.x)<HALL_HW+.05 && q.z<-WALL_T+.05 && q.y<HALL_H+.05) mat = q.z<-WALL_T-HALL_D+.08 ? 142. : 145.;
  // the two leaves, rolled aside along the face of the plinth, and the rail they hang from
  vec3 lq = vec3(abs(q.x)-(DOOR_HW-.3+LEAF_W*.5), q.y-LEAF_H*.5, q.z-(PLINTH_D+LEAF_T*.5));
  float leaf = sdBox(lq, vec3(LEAF_W*.5, LEAF_H*.5, LEAF_T*.5));
  leaf = max(leaf, -sdBox(lq-vec3(0.,0.,LEAF_T*.5), vec3(LEAF_W*.5-.75, LEAF_H*.5-.75, .22)));
  float rail = sdBox(q-vec3(0.,LEAF_H+.4,front*.5), vec3(DOOR_HW+LEAF_W+.6,.4,front*.5));
  float steel = min(leaf, rail);
  if(steel<d){ d=steel; mat=141.; }
  return vec2(d, mat);
}

// the complex beyond the wall, as far as the eye goes: 143 blocks, 144 the great dome on the axis
vec2 city(vec3 p){
  const float CS=26.;
  float z0 = uGateZ-WALL_T-HALL_D-14.;
  vec2 q = vec2(p.x, z0-p.z);                          // q.y: metres behind the hall
  vec3 dc = vec3(0.,-70.,z0-8.5*CS);
  float dome = length(p-dc)-110.;                      // a long low arc over the axis, 40 m at its crown
  float outside = max(max(abs(q.x)-14.*CS, max(-q.y, q.y-13.*CS)), p.y-62.);
  if(outside > .5) return dome<outside ? vec2(dome,144.) : vec2(outside,0.);
  vec2 cell = floor(q/CS); vec2 ctr = (cell+.5)*CS; vec2 lq = q-ctr;
  vec2 b = CS*.5-abs(lq);
  float res = max(min(b.x,b.y),0.)+2.;                 // no block comes within 2.5 m of its cell wall
  vec2 h = hash22(cell+17.3);
  float H = mix(14.,40.,smoothstep(0.,.85,ctr.y/(13.*CS)))*(.55+.45*h.y);   // they only just clear the wall
  vec2 hs = vec2(5.+5.5*h.x, 5.+5.5*fract(h.x*7.31+h.y*3.1));
  float tw = hash21(cell+5.1);
  if(tw>.88){ hs *= .5; H *= 1.35; }                   // a few towers
  float d = 1e5;
  if(hash21(cell+2.7)>.1){
    d = sdBox(vec3(lq.x,p.y-H*.5,lq.y), vec3(hs.x,H*.5,hs.y));
    if(tw>.5 && tw<=.84) d = min(d, sdBox(vec3(lq.x,p.y-H-3.,lq.y), vec3(hs.x*.55,3.,hs.y*.55)));
  }
  float m = 143.;
  if(dome<d){ d=dome; m=144.; }
  return d<res ? vec2(d,m) : vec2(res,0.);
}

vec2 heroes(vec3 p){
  vec2 res = vec2(1e5,0.);
  for(int f=0; f<4; f++){
    if(f>=uNumFig) break;
    if(f==uHide && !gRefl) continue;
    float db = length(p-uFigB[f].xyz)-uFigB[f].w;
    if(db>.12){ if(db<res.x) res=vec2(db,0.); continue; }
    int s=int(uFigR[f].x), n=int(uFigR[f].y);
    float d=1e5, best=1e5, mat=0.;
    for(int i=0;i<48;i++){
      if(i>=n) break;
      int j=s+i;
      vec4 A=texelFetch(uPrims,ivec2(0,j),0), B=texelFetch(uPrims,ivec2(1,j),0), C=texelFetch(uPrims,ivec2(2,j),0), Q=texelFetch(uPrims,ivec2(3,j),0);
      float di;
      if(C.z<.5){
        di = sdRoundCone(p,A.xyz,B.xyz,A.w,B.w);
        if(Q.x>0.){ vec3 ba=B.xyz-A.xyz; float h=dot(p-A.xyz,ba)/length(ba); di += Q.x*(.5+.5*cos(h*6.2832/Q.y)); }
      } else if(C.z>1.5){   // helmet: sphere cut by a flat visor plane
        vec3 q = p-A.xyz;
        di = max(length(q*vec3(1.,.97,1.))-A.w, dot(q,B.xyz)-B.w);
      } else {
        vec3 lp = qrot(vec4(-Q.xyz,Q.w), p-A.xyz);
        di = sdRBox(lp,B.xyz,B.w);
        if(C.w>0.) di += C.w*(fbm3(lp*16.)-.5);
        else if(C.w<0.){                                 // a chunk of ice: a box with its corners struck off, so it has facets
          float rb = length(B.xyz);
          for(int k=0;k<5;k++){ vec3 nk = normalize(hash33(vec3(float(k)*3.1+1.,7.,2.))-.5); di = max(di, dot(lp,nk) - rb*(.58+.07*float(k-2*(k/2)))); }
        }
      }
      if(di<best){best=di; mat=C.y;}
      d = C.x>0. ? smin(d,di,C.x) : min(d,di);
    }
    if(d<res.x) res=vec2(d, mat+float(f)*16.);
  }
  return res;
}

float groundH(vec2 xz){
  float road = 1.-smoothstep(3.2,4.6,abs(xz.x));
  float h = .05*vnoise(xz*.7) + .02*vnoise(xz*2.1+3.);
  h += road*.012*vnoise(vec2(xz.x*9.,xz.y*.6));          // trampled ruts along the road
  float sea = smoothstep(uShoreZ, uShoreZ+4., xz.y);
  return mix(h, -1.4+.008*vnoise(xz*.4), sea);            // the shore: one step down onto the sea ice
}

// the crack across the old man's visor, in visor coordinates (x to his left, y up; the visor spans about ±.75).
// The ice hit him high on the left: one long diagonal fracture through the impact, two short branches, a small star.
float segD(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h); }
float crackD(vec2 v){
  vec2 c = vec2(.24,.22);
  float d = segD(v, vec2(.5,.52), vec2(.38,.37));
  d = min(d, segD(v, vec2(.38,.37), c));
  d = min(d, segD(v, c, vec2(.09,.02)));
  d = min(d, segD(v, vec2(.09,.02), vec2(-.13,-.15)));
  d = min(d, segD(v, vec2(-.13,-.15), vec2(-.31,-.22)));
  d = min(d, segD(v, vec2(-.31,-.22), vec2(-.56,-.47)));
  d = min(d, segD(v, c, vec2(.44,.08)));
  d = min(d, segD(v, vec2(.09,.02), vec2(.03,.21)));
  for(int i=0;i<5;i++){ float a=float(i)*1.2566+.4; d = min(d, segD(v, c, c+vec2(cos(a),sin(a))*(.05+.03*fract(float(i)*.618)))); }
  return d;
}
// the escort's gouge: one short white cut high on the left of his helmet shell (hd: direction from the helmet centre)
float gouge(vec3 hd, vec3 hf){
  vec3 lf = normalize(cross(vec3(0.,1.,0.),hf)), uv3 = normalize(cross(hf,lf));
  float s = dot(hd,lf), a = dot(hd,uv3), b = dot(hd,hf), g = abs(a-.3-.55*b);
  return (s>.62 && abs(b)<.32) ? smoothstep(.03,.012,g) : 0.;
}
// heroes only, for what the visor reflects: the man in front of it and whatever he holds
vec2 traceHeroes(vec3 ro, vec3 rd){
  float t=.02; gRefl = true;
  for(int i=0;i<80;i++){
    vec2 h = heroes(ro+rd*t);
    if(h.x<.002){ gRefl = false; return vec2(t,h.y); }
    t += h.x;
    if(t>4.) break;
  }
  gRefl = false;
  return vec2(-1.,0.);
}

vec2 map(vec3 p){
  vec2 r = vec2((p.y-groundH(p.xz))*.85, p.z>uShoreZ+3.?101.:100.);
  if(uScene.x>.5 || uScene.y>.5){
    // the crowds live in a slab along the road (and in the hall); from outside it, step to the slab
    // nobody stands taller than 2.2 m; at the shore they go down onto the ice, 1.4 m lower
    float z0 = uGateZ-WALL_T-HALL_D, z1 = max(16., uScene.y>.5 ? uColFront+2. : 16.), y0 = uColFront>uShoreZ ? -1.5 : 0.;
    float slab = sdBox(p-vec3(0.,(2.2+y0)*.5,(z0+z1)*.5), vec3(17.5,(2.2-y0)*.5,(z1-z0)*.5));
    if(slab<.05){
      vec2 c;
      if(uScene.x>.5){ c = lining(p); if(c.x<r.x) r=c; }
      if(uScene.y>.5){ c = column(p); if(c.x<r.x) r=c; }
      if(uScene.y>.5 && uColFront>uShoreZ){ c = shoreLine(p); if(c.x<r.x) r=c; }
    } else r.x = min(r.x, slab);
  }
  if(uScene.z>.5){ vec2 c = centre(p); if(c.x<r.x) r=c; c = city(p); if(c.x<r.x) r=c; }
  if(uScene.w>.5){ vec2 c = statues(p); if(c.x<r.x) r=c; }
  if(uScene2.x>.5){ vec2 c = shoreCrowd(p); if(c.x<r.x) r=c; }
  vec2 hh = heroes(p); if(hh.x<r.x) r=hh;
  return r;
}

vec3 calcN(vec3 p, float t){
  float e = .0006+t*.0004;
  vec2 k = vec2(1.,-1.);
  return normalize(k.xyy*map(p+k.xyy*e).x + k.yyx*map(p+k.yyx*e).x + k.yxy*map(p+k.yxy*e).x + k.xxx*map(p+k.xxx*e).x);
}

float shadow(vec3 ro, vec3 rd, float maxt){
  float res=1., t=.02;
  for(int i=0;i<56;i++){
    float h = map(ro+rd*t).x;
    res = min(res, 9.*h/t);
    t += clamp(h,.015,.5);
    if(res<.005 || t>maxt) break;
  }
  return clamp(res,0.,1.);
}
float calcAO(vec3 p, vec3 n){
  float o=0., s=1.;
  for(int i=1;i<=5;i++){ float h=.03*float(i*i); o += (h-map(p+n*h).x)*s; s*=.62; }
  return clamp(1.-1.6*o,0.,1.);
}

// sky: stars, the Sun as just one bright star, warm haze of the shore crowd on the horizon, lamp glare
vec3 sky(vec3 d){
  vec3 c = vec3(.0018,.0028,.0065) + vec3(.004,.007,.016)*pow(1.-max(d.y,0.),6.);
  float band = exp(-pow(dot(d,normalize(vec3(.35,.55,-.76)))*3.,2.));
  c += vec3(.012,.015,.024)*band*smoothstep(.35,.85,fbm(d.xz*7.+d.y*4.));
  vec3 sd = d*420.; vec3 cell=floor(sd); vec3 f=fract(sd)-.5; float hs=hash31(cell);
  vec3 off = hash33(cell+3.1)-.5;
  float st = smoothstep(.12,0.,length(f-off*.55))*(pow(hs,30.)*3.5+step(.988,hs)*.4);
  c += mix(vec3(.75,.85,1.),vec3(1.,.85,.7),hash31(cell+9.))*st;
  float ca = dot(d,uSunDir); float ang = acos(clamp(ca,-1.,1.));
  c += vec3(1.,.97,.9)*(exp(-ang*2200.)*14. + exp(-ang*500.)*.6 + exp(-ang*80.)*.04);
  // the shore: a hundred thousand batteries make the horizon faintly warm
  float hz = exp(-abs(d.y-.01)*38.)*smoothstep(-.2,.6,d.z);
  c += vec3(1.,.42,.12)*hz*.05;
  if(uScene.z>.5){
    // the Earth Engines beyond the control centre: their beams, and the glow they put on the sky
    c += vec3(.35,.45,.62)*horizonGlow(d)*.035;
    c += vec3(.75,.85,1.)*engineBeams(d)*.18;
  } else {
    // flood lamp glare
    vec3 ld = normalize(uLampPos-uCamPos); float la = acos(clamp(dot(d,ld),-1.,1.));
    c += uLampCol*(exp(-la*1400.)*14. + exp(-la*160.)*.5 + exp(-la*18.)*.035);
  }
  return c;
}

// What the convex visor holds beyond the man in front of it: the land, the line of escorts, the road back to the
// lit door, the engines over the complex, the sky and its small Sun. Shaded flat, by what each thing is:
// a mirror's picture of the world, not the world lit again.
vec3 mirrorWorld(vec3 ro, vec3 rd){
  float t=.05; vec2 h=vec2(0.); bool hit=false;
  for(int i=0;i<200;i++){
    h = map(ro+rd*t);
    if(abs(h.x)<.001*t+.0005){ hit=true; break; }
    t += h.x*(t>25.?.97:.9);
    if(t>420.) break;
    if(rd.y>0. && ro.y+rd.y*t>uSkyY) break;
  }
  if(!hit && rd.y<-.0005){ t=(-ro.y)/rd.y; if(t<1500.){ hit=true; h=vec2(0.,100.); } }
  if(!hit){
    // the sky in the mirror: dark, the engines' glow on the horizon and their beams, the Sun-star as a bright bead
    float sa = acos(clamp(dot(rd,uSunDir),-1.,1.));
    vec3 c = vec3(.004,.006,.012) + vec3(.35,.45,.62)*horizonGlow(rd)*.3 + vec3(.75,.85,1.)*engineBeams(rd)*.3;
    return c + vec3(1.,.97,.9)*smoothstep(.03,.018,sa)*2.;
  }
  vec3 P = ro+rd*t; float m = h.y;
  vec3 c = vec3(.03);
  if(m>=100. && m<101.) c = vec3(.07);                     // trodden snow at night
  else if(m>=101. && m<102.) c = vec3(.15);                // the sea ice: grey in the glass, so the one white in it is him
  else if(m>141.5 && m<142.5) c = vec3(3.);                // the hall's far wall: the door they came out of, lit
  else if(m>139.5 && m<146.) c = vec3(.025);               // the wall, the complex: black
  else if(m>200.) c = vec3(.022);                          // people: shapes
  float fogAmt = 1.-exp(-t*.0065*exp(-max(P.y,0.)*.15));
  return mix(c, vec3(.03,.04,.06), fogAmt);
}

void main(){
  vec2 ndc = vUv*2.-1.;
  vec3 rd = normalize(uCamF + ndc.x*uTanH*uAspect*uCamR + ndc.y*uTanH*uCamU);
  vec3 ro = uCamPos;
  float t=.05; vec2 h=vec2(0.); bool hit=false, open=false;
  for(int i=0;i<420;i++){
    h = map(ro+rd*t);
    float eps = .0004*t+.0002;
    // material 0 is empty space (a cell's own boundary, a crowd's bounding box): never a surface, only a step.
    // Far off the hit tolerance outgrows the 3 cm a cell boundary returns, and rays used to stop on nothing there.
    if(abs(h.x)<eps && h.y>.5){ hit=true; break; }
    t += max(h.x, h.y>.5 ? 0. : eps)*(t>25.?.97:.92);
    if(t>420.){ open=true; break; }
    if(rd.y>0. && ro.y+rd.y*t>uSkyY){ open=true; break; }   // above everything and still climbing: sky
  }
  // out of steps while still among things (a ray grazing a hundred metres of crowd): take where it stopped,
  // which is next to a surface, rather than inventing ground behind everything
  if(!hit && !open && h.x<.5 && h.y>.5) hit=true;
  if(!hit && rd.y<-.0005){ t = (groundH(vec2(0.))-ro.y)/rd.y; if(t<1500.){ hit=true; h=vec2(0.,100.); } }
  if(!hit){ o0 = vec4(sky(rd), 1000.); o1 = vec4(.5,.5,.5,0.); return; }
  vec3 P = ro+rd*t; vec3 N = calcN(P,t); vec3 V = -rd;
  float m = h.y; float fig = floor(m/16.); float lm = m - fig*16.;
  bool hero = m<100.;
  vec3 alb = vec3(.3); float rough=.8; float spec=.04; vec3 emis=vec3(0.);
  float visor = 0.; float warmMat = 0.;
  if(m>=100. && m<101.){ // frosted ground
    float g = fbm(P.xz*3.);
    alb = vec3(.36,.39,.44)*(.75+.5*g);
    vec2 e=vec2(.02,0.);
    float hx = fbm((P.xz+e.xy)*3.), hz = fbm((P.xz+e.yx)*3.);
    N = normalize(N + vec3(g-hx,0.,g-hz)*1.6);
    rough=.7; spec=.05;
  } else if(m>=101. && m<102.){ // sea ice
    alb = vec3(.34,.4,.47)*(.85+.3*fbm(P.xz*.6)); rough=.25; spec=.18;
  } else if(m>139.5 && m<145.5){ // the control centre and the complex
    float id = m-140.;
    alb = vec3(.2,.205,.21); rough=.9; spec=.03;
    if(id>.5&&id<1.5){ alb=vec3(.12,.125,.13); spec=.15; rough=.4; }
    if(id>1.5&&id<2.5){ alb=vec3(.3); emis=vec3(.9,.94,1.)*4.; }
    if(id>2.5&&id<4.5){ alb=vec3(.08,.085,.1); }
    if(id>4.5){ alb=vec3(.3,.31,.32); }
  } else if(m>200.){ // crowd
    float id = m-200.;
    float tone = .14+.06*hash31(floor(P*1.3));
    alb = vec3(tone,tone*1.03,tone*1.09);
    if(id>1.5&&id<2.5){ alb=vec3(.34,.35,.37); spec=.12; rough=.35; }
    if(id>2.5&&id<3.5){ alb=vec3(.01); spec=.5; rough=.08; visor=1.; }
    if(id>3.5&&id<4.5){ alb=vec3(.1,.1,.11); }
    if(id>4.5&&id<5.5){ alb=vec3(.05); emis=vec3(1.,.42,.1)*3.2; }
    if(id>5.5&&id<6.5){ alb=vec3(.07); }
    if(id>6.5&&id<7.5){ alb=vec3(.5); emis=vec3(1.4); }   // a raised sleeve: white, whatever the light (13)
    if(id>8.5&&id<9.5){ alb=vec3(.2,.21,.23); rough=.95; }              // the five thousand: frosted suit
    if(id>9.5&&id<10.5){ alb=vec3(.26,.27,.29); rough=.9; }             // frosted helmet
    if(id>10.5&&id<11.5){ alb=vec3(.05,.055,.065); spec=.15; rough=.5; } // a visor under frost
    if(id>11.5&&id<12.5){ alb=vec3(.12); rough=.9; }                    // pack, its slot empty
    if(id>12.5&&id<13.5){ alb=vec3(.05); emis=vec3(1.,.42,.1)*2.2; }    // the crown of a helmet still warm
  } else if(hero){
    if(lm<1.5){ alb=vec3(.4,.41,.43); }                  // suit fabric (lighter, readable)
    else if(lm<2.5){ alb=vec3(.09,.09,.1); }
    else if(lm<3.5){ // helmet shell or visor
      vec3 hc=uHead[int(fig)].xyz; vec3 hf=uHeadF[int(fig)].xyz; vec3 hd=normalize(P-hc);
      vec3 up=vec3(0.,1.,0.);
      vec3 lf = normalize(cross(up,hf)), uv3 = normalize(cross(hf,lf));          // his left, the helmet's up
      float v = smoothstep(.6,.7,dot(hd,hf));
      visor=v; alb = mix(vec3(.5,.51,.52), vec3(.008), v); spec=mix(.15,.6,v); rough=mix(.3,.05,v);
      // the old man among the five thousand: his crown is warm until the last
      if(int(fig)==int(uFrost.x) && uFrost.y>.5 && v<.5 && hd.y>.5){ emis = vec3(1.,.42,.1)*2.2; warmMat = 6.; }
      // the escort's gouge: one short white cut, high on the left of the shell
      if(uHead[int(fig)].w>.5 && v<.5) emis = vec3(1.25)*gouge(hd,hf);
      // the old man's visor after the ice: the fracture catches the light and prints white
      float ck = uHeadF[int(fig)].w;
      if(ck>0. && v>.5){
        float cd = crackD(vec2(dot(hd,lf), dot(hd,uv3)));
        float w = mix(.003,.008,ck);
        if(cd<w*2.5){ float k = smoothstep(w*2.5,w,cd)*ck; emis = max(emis, vec3(1.3)*k); visor *= 1.-k; spec *= 1.-.7*k; }
      }
    }
    else if(lm<5.5){ alb=vec3(.14,.145,.15); rough=.6; }
    else if(lm<6.5){ alb=vec3(.05); emis=vec3(1.,.42,.1)*3.6; }
    else if(lm<7.5){ alb=vec3(.55,.68,.78); spec=.3; rough=.15; emis=vec3(.3); }    // ice block: it catches every light there is
    else if(lm>11.5 && lm<14.5){ alb=vec3(.2); emis=vec3(lm<12.5 ? .3 : lm<13.5 ? .16 : .07); }   // where the ice was a moment ago, and before that
    else { alb=vec3(.5); spec=.3; rough=.3; }
  }
  // ---- lighting ----
  vec3 L = uLampPos-P; float dl=length(L); L/=dl;
  // the hall's light carries the length of the road and then gives out: at the shore, 150 m on, it is a glow at
  // people's backs, and they stand as shapes against the ice
  float cone = smoothstep(.86,.97,dot(-L,uLampDir))/(1.+pow(max(dl-80.,0.)/40.,2.));
  float sh = cone>0.? shadow(P+N*.035, L, 40.) : 0.;
  float dif = max(dot(N,L),0.);
  float ao = calcAO(P,N);
  vec3 col = alb*uLampCol*dif*sh*cone*2.2;
  // rim from the backlight
  float rim = pow(1.-max(dot(N,V),0.),3.)*max(dot(L,-V)+.25,0.);
  float shR = (cone>0. && rim>.004)? shadow(P+N*.06+L*.08, L, 40.) : 0.;
  col += uLampCol*rim*max(sh,shR*.8)*cone*.9*(hero?1.4:1.);
  vec3 H = normalize(L+V);
  col += uLampCol*pow(max(dot(N,H),0.), mix(8.,600.,1.-rough))*spec*sh*cone*6.;
  // ambient: starlight above, faint warm bounce from the crowd's batteries near the road edges
  vec3 amb = mix(vec3(.008,.01,.014), vec3(.02,.03,.055), N.y*.5+.5);
  amb += vec3(.05,.022,.006)*smoothstep(3.6,6.,abs(P.x))*smoothstep(1.8,.3,P.y)*(.6+.4*N.y);
  col += alb*amb*ao;
  if(uScene.z>.5){
    // inside the hall: lit by its far wall and its ceiling, so anyone walking out is a shape against it
    float inHall = step(abs(P.x),HALL_HW+.3)*step(P.y,HALL_H+.2)*(1.-smoothstep(uGateZ-WALL_T, uGateZ+PLINTH_D+3., P.z));
    if(m>99.5 && m<146.) col += alb*vec3(.85,.9,1.)*inHall*(max(-N.z,0.)*1.6 + max(N.y,0.)*1.1 + .05);
    else col += vec3(.85,.9,1.)*inHall*pow(1.-max(dot(N,V),0.),4.)*.25;   // people: shapes against it, a thin rim
    // the engines behind the complex: a faint cold rim on everything that faces away from the sea
    float rimE = pow(1.-max(dot(N,V),0.),3.)*max(-N.z*.8+.2,0.);
    col += vec3(.5,.6,.8)*rimE*.04*(hero?1.5:1.);
  }
  // the sea ice, pale under the stars, lights what faces it from low on the +z horizon
  if(uSeaLight>0.) col += alb*vec3(.55,.6,.68)*uSeaLight*max(dot(N,normalize(vec3(0.,.3,1.))),0.)*ao;
  // hero batteries as point lights (the warmth the film is about)
  for(int i=0;i<4;i++){
    if(uBatt[i].w<=0.) continue;
    vec3 bl = uBatt[i].xyz-P; float bd=length(bl); bl/=bd;
    // capped: a battery right against a surface warms it, it does not set it alight (the print turns it to dots, not a block)
    col += alb*vec3(1.,.45,.12)*min(uBatt[i].w*max(dot(N,bl)*.7+.3,0.)/(1.+bd*bd*30.), .3);
  }
  // visor / glossy reflection
  float mirrorMat = 0.;
  if(visor>0. || spec>.2){
    vec3 Nm = N;
    if(hero && visor>.5 && uConvex>.5){
      // the visor is a convex mirror, like the one on the wall behind the Arnolfini couple: its picture is bent
      // round, so the whole world behind the viewer fits in it, and the viewer stands small in the middle
      int fi = int(fig); vec3 hf = uHeadF[fi].xyz;
      vec3 vc = uHead[fi].xyz + hf*dot(P-uHead[fi].xyz, hf);
      Nm = normalize(hf + (P-vc)/.056);
      mirrorMat = 10.;
    }
    vec3 R = reflect(-V,Nm);
    float fr = .04+.96*pow(1.-max(dot(N,V),0.),5.);
    vec3 refl = sky(R);
    // a visor shows who is standing in front of it: march the reflected ray against the heroes, then the world
    if(hero && visor>.5){
      vec2 rh = traceHeroes(P+N*.01, R);
      if(rh.x<0. && uConvex>.5) refl = mirrorWorld(P+N*.01, R);
      if(rh.x>0.){
        gRefl = true;
        vec3 Q = P+N*.01+R*rh.x; float rm = rh.y-floor(rh.y/16.)*16.;
        vec3 rn = normalize(vec3(heroes(Q+vec3(.002,0,0)).x-heroes(Q-vec3(.002,0,0)).x, heroes(Q+vec3(0,.002,0)).x-heroes(Q-vec3(0,.002,0)).x, heroes(Q+vec3(0,0,.002)).x-heroes(Q-vec3(0,0,.002)).x));
        // in the mirror he is lit from in front, by the pale sea ice he faces; the land behind him is dark
        float lit = .2+.8*max(dot(rn,normalize(vec3(0.,.2,1.))),0.)+.15*max(rn.y,0.);
        // what the visor holds, by material: light suit, dark gloves and pack, a black visor with a pale shell, the battery
        float ra = rm<1.5 ? .46 : rm<2.5 ? .08 : rm<3.5 ? .3 : rm<5.5 ? .1 : .5;
        vec3 rx = vec3(0.);
        if(rm>2.5&&rm<3.5){                             // a helmet in the visor: its own black visor, and the escort's gouge
          int rf=int(floor(rh.y/16.)); vec3 rd2=normalize(Q-uHead[rf].xyz), rf3=uHeadF[rf].xyz;
          if(dot(rd2,rf3)>.65) ra=.02;
          else if(uHead[rf].w>.5) rx = vec3(1.4)*gouge(rd2,rf3);
        }
        refl = rm>5.5&&rm<6.5 ? vec3(1.,.42,.1)*1.8 : vec3(ra)*lit*1.7+rx;
        if(rm>5.5&&rm<6.5 && uConvex>.5) mirrorMat = 11.;            // the warmth, held, seen in his visor: the second block prints it
        for(int i=0;i<4;i++){ if(uBatt[i].w<=0.) continue; vec3 bl=uBatt[i].xyz-Q; float bd=length(bl); refl += vec3(.42)*vec3(1.,.45,.12)*min(uBatt[i].w*max(dot(rn,bl/bd)*.7+.3,0.)/(1.+bd*bd*30.), .3); }
        gRefl = false;
      }
    }
    col += refl*(visor>.5 ? mix(.75,1.,fr) : mix(.4,1.,fr)*.35*spec);
  }
  col += emis;
  // ice held against the lamp: light passes through it
  if(hero && lm>6.5 && lm<7.5){
    float tr = pow(max(dot(rd,L),0.),4.)*cone;
    col += uLampCol*(tr*1.7 + .2*pow(1.-max(dot(N,V),0.),2.)) + vec3(.6,.8,1.)*.04*fbm3(P*30.);
  }
  // frost glitter
  if(m>=100. && m<101.){
    float gl = step(.985,hash31(floor(P*55.)))*pow(max(dot(reflect(-L,N),V),0.),6.)*sh*cone;
    col += uLampCol*gl*1.5;
  }
  // height fog with in-scattering toward the lamp
  float fogAmt = 1.-exp(-t*.0065*exp(-max(P.y,0.)*.15));
  vec3 ldir = normalize(uLampPos-uCamPos);
  float ph = .2+2.4*pow(max(dot(rd,ldir),0.),14.);
  vec3 fogC = vec3(.008,.012,.022) + uLampCol*.009*ph;
  col = mix(col, fogC, fogAmt);
  o0 = vec4(col, t);
  if(warmMat>0.) m = fig*16.+warmMat;
  if(mirrorMat>0.) m = fig*16.+mirrorMat;          // the print engraves a mirror as a picture of its own
  o1 = vec4(N*.5+.5, m/256.);
}`;
