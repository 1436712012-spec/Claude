#version 430
// A photograph unfolded: every corner of the mesh knows its place in the photograph and one over its distance.
in vec3 aP;
uniform mat4x3 uC; uniform vec2 uTan, uSize; uniform mat4x3 uV, uV2; uniform vec2 uLens, uJit; uniform float uBack, uTime, uLt; uniform sampler2D uId; uniform int uNst; uniform vec4 uGa[8], uGv[8], uGm[8], uGk[8]; uniform vec4 uStill;
out vec2 vUV; out vec3 vW; out vec4 vA, vB; out float vD;
vec4 look(mat4x3 V, vec3 p){ vec3 q=vec3(dot(V[0],p-V[3]),dot(V[1],p-V[3]),dot(V[2],p-V[3])); return vec4(q.xy/uLens,q.z,-q.z); }
void main(){ vec2 n=vec2(aP.x/uSize.x*2.-1.,1.-aP.y/uSize.y*2.); vec3 c=vec3(n*uTan,-1.)/aP.z; vec3 w=uC*vec4(c,1.);
  if(uNst>0){ float id=floor(texelFetch(uId,ivec2(aP.xy),0).r*255.+.5); for(int i=0;i<uNst;i++) if(id>=uGa[i].x&&id<=uGa[i].y){ float h=fract(sin(id*12.9898)*43758.5453),a=6.2832*(uGa[i].z*uLt+h)+dot(uGk[i].xyz,w); vec3 m=uGv[i].xyz*uLt*(.7+.6*fract(h*7.13))+uGm[i].xyz*vec3(sin(a),sin(a*.83+1.3+h*4.),sin(a*1.13+2.6)); w+=m*smoothstep(uStill.w*1.6,uStill.w*8.,length(w-uStill.xyz)); } }  // the living things of the room, quiet near the way in
 vUV=aP.xy/uSize; vW=w; vA=look(uV,w); vB=look(uV2,w); vD=vA.w; const float N=.004,F=6000.; float W=vA.w; float Q=W>0.?min(W*(1.+uBack),F*.9995):W; gl_Position=vec4(vA.xy+uJit*W,((Q*(F+N)-2.*F*N)/(F-N))/max(Q,1e-6)*W,W); if(W<=N) gl_Position.z=W*(F+N)/(F-N)-2.*F*N/(F-N); }
