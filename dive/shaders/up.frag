#version 430
in vec2 vUV; uniform sampler2D uT,uB; uniform vec2 uPx; uniform float uK; out vec4 oC;
void main(){ vec3 c=vec3(0.); for(int x=-1;x<2;x++) for(int y=-1;y<2;y++) c+=texture(uT,vUV+vec2(x,y)*uPx).rgb*(x==0?2.:1.)*(y==0?2.:1.)/16.; oC=vec4(texture(uB,vUV).rgb+c*uK,1.); }
