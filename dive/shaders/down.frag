#version 430
in vec2 vUV; uniform sampler2D uT; uniform vec2 uPx; uniform float uFirst; out vec4 oC;
vec3 g(vec2 o){ vec3 c=texture(uT,vUV+o*uPx).rgb; return uFirst>.5?min(c,vec3(24.))/(1.+.12*max(c.r,max(c.g,c.b))):c; }
void main(){ vec3 c=g(vec2(0))*.125+(g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.125+(g(vec2(-2,0))+g(vec2(2,0))+g(vec2(0,2))+g(vec2(0,-2)))*.0625+(g(vec2(-2,-2))+g(vec2(2,-2))+g(vec2(-2,2))+g(vec2(2,2)))*.03125; oC=vec4(c,1.); }
