#version 430
// Dust, snow, sparks: each one drawn from where it was when the shutter opened to where it is when it closes.
uniform mat4x3 uV,uV2; uniform vec2 uLens; uniform float uTime,uDt,uSize,uAsp,uLay; uniform vec3 uBox,uVel; uniform vec4 uCol; uniform int uKind; out vec4 vC; out vec2 vQ; out float vD; out float vL;
float h1(float n){ return fract(sin(n*12.9898)*43758.5453); }
vec3 at(float i,float t,vec3 c){ vec3 b=vec3(h1(i),h1(i+.37),h1(i+.71)); vec3 w=vec3(sin(t*.7+b.x*40.),cos(t*.6+b.y*40.),sin(t*.5+b.z*40.))*.10; vec3 p=b*uBox*2.+uVel*(.6+.8*b.z)*t+w*(uKind==1?2.:1.); return c+mod(p-c+uBox,uBox*2.)-uBox; }
vec4 look(mat4x3 V,vec3 p){ vec3 q=vec3(dot(V[0],p-V[3]),dot(V[1],p-V[3]),dot(V[2],p-V[3])); return vec4(q.xy/uLens,q.z,-q.z); }
void main(){ int k=gl_VertexID%6; float i=float(gl_VertexID/6); vec2 q=vec2((k==0||k==3||k==5)?-1.:1.,(k==0||k==1||k==3)?-1.:1.); if(k==1) q=vec2(1,-1); if(k==2||k==4) q=vec2(1,1); if(k==5) q=vec2(-1,1); if(k==3) q=vec2(-1,-1);
  vec3 c=.5*(uV[3]+uV2[3])-uV[2]*uBox.y*.62; vec4 a=look(uV,at(i,uTime,c)),b=look(uV2,at(i,uTime+uDt,c)); if(a.w<.02||b.w<.02){ gl_Position=vec4(9,9,9,1); vC=vec4(0); vQ=vec2(0); vD=1.; vL=0.; return; }
  vec2 A=a.xy/a.w,B=b.xy/b.w; vec2 d=(B-A)*vec2(uAsp,1.); float L=length(d); vec2 u=L>1e-5?d/L:vec2(0,1),n=vec2(-u.y,u.x); float w=.5*(a.w+b.w); float s=uSize*(.5+1.*h1(i+.13))/(w*uLens.y); float px=.0011; float r=max(s,px); float dim=min(1.,s*s/(r*r))*r/(r+.5*L); vec2 m=.5*(A+B); vec2 o=u*(q.x*(.5*L+r))+n*q.y*r; gl_Position=vec4(m+o/vec2(uAsp,1.),0.,1.); vQ=vec2(q.x*(.5*L+r)/r,q.y); vL=.5*L/r; vD=w; float near=smoothstep(.05,.30,w)*smoothstep(uBox.y*1.6,uBox.y*.9,w); vC=vec4(uCol.rgb,uCol.a*dim*near*(.4+.6*h1(i+.9)*(uKind==2?1.+sin(uTime*(2.+3.*h1(i))+i):1.))); }
