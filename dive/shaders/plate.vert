#version 430
// A photograph unfolded: every corner of the mesh knows its place in the photograph and one over its distance.
in vec3 aP;
uniform mat4x3 uC; uniform vec2 uTan, uSize; uniform mat4x3 uV, uV2; uniform vec2 uLens, uJit; uniform float uBack, uTime;
out vec2 vUV; out vec3 vW; out vec4 vA, vB; out float vD;
vec4 look(mat4x3 V, vec3 p){ vec3 q=vec3(dot(V[0],p-V[3]),dot(V[1],p-V[3]),dot(V[2],p-V[3])); return vec4(q.xy/uLens,q.z,-q.z); }
void main(){ vec2 n=vec2(aP.x/uSize.x*2.-1.,1.-aP.y/uSize.y*2.); vec3 c=vec3(n*uTan,-1.)/aP.z; vec3 w=uC*vec4(c,1.); vUV=aP.xy/uSize; vW=w; vA=look(uV,w); vB=look(uV2,w); vD=vA.w; const float N=.004,F=6000.; float W=vA.w; gl_Position=vec4(vA.xy+uJit*W,(W*(F+N)-2.*F*N)/(F-N)+uBack*W,W); }
