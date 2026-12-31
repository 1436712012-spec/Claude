#include "iris.h"
using namespace film; int main(int c,char**v){ int W=atoi(v[1]),H=int(W/2.39f+.5f)&~1; Frame f(W,H); IrisP P; P.R=atof(v[2]); P.pupil=atof(v[3]); P.window=1.f; if(c>5&&atoi(v[5])) { P.screen=[](float u,float w){return V3(.5f,.65f,.9f)*1.2f;}; } renderIris(f,P,2); Look K; K.exposure=1.5f; K.grain=.02f; std::vector<float> o; develop(f,K,1,o); writePPM(v[4],o,W,H); }
