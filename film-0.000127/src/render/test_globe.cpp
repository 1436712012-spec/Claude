#include "globe.h"
using namespace film;
int main(int c,char**v){ int W=atoi(v[1]),H=int(W/2.39f+.5f)&~1; float lon=atof(v[2]),lat=atof(v[3]),dist=atof(v[4]),fl=atof(v[5]); double doy=atof(v[6]),hr=atof(v[7]); const char*cl=v[8],*out=v[9]; float tilt=c>10?atof(v[10]):0, ex=c>11?atof(v[11]):1.4f;
  Frame f(W,H); Splatter S(W,H); Cam cam; cam.w=W;cam.h=H;cam.f=fl; V3 up(0,1,0); V3 p=llToV(lon,lat,dist); V3 tgt(0,0,0); if(tilt!=0){ V3 n=norm(p),e=norm(cross(up,n)),nn=cross(n,e); tgt=n*1.0f+nn*tilt; } cam.look(p,tgt,0,up);
  stars(S,cam,1.f); S.resolve(f); Globe g; g.A=&MTex::get("earth_a.fimg"); g.B=&MTex::get("earth_b.fimg"); g.C0=&MTex::get(cl); g.sun=sunDirection(doy,hr); g.render(f,cam);
  Look K; K.exposure=ex; K.grain=.02f; std::vector<float> o; develop(f,K,1,o); writePPM(out,o,W,H); }
