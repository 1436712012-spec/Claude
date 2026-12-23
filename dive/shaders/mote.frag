#version 430
in vec4 vC; in vec2 vQ; in float vD; in float vL; uniform sampler2D uA,uC; uniform vec2 uRes; uniform float uLay,uScale; out vec4 oC;
void main(){ vec2 u=gl_FragCoord.xy/uRes; float id=texture(uC,u).a; if(uLay>.5&&id<.5) discard; float D=texture(uA,u).x; float x=max(abs(vQ.x)-vL,0.); float r=x*x+vQ.y*vQ.y; if(r>1.) discard; float k=(1.-r); k*=smoothstep(0.,.04*vD+.01,D/ uScale-vD); oC=vec4(vC.rgb*vC.a*k*(.6+.4*k),0.); }
