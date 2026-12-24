void main() { vec2 uv = (gl_FragCoord.xy + uJit - .5 * R) / R.x; vec3 c = scene(uRo, uCam * normalize(vec3(uv, uF))); 
#ifdef WEB
  c = uTint * c;
#endif
  if (any(isnan(c)) || any(isinf(c))) c = vec3(0); o = vec4(clamp(c, 0., 60.), 1.); }
