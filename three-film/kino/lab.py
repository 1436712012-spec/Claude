"""The film lab: turns the 12-bit log negative into a graded, printed picture.

diffusion filter -> halation -> anamorphic streak -> lens (distortion, fringing, fall-off)
-> AgX print with per-shot grade -> grain -> 2.39 matte -> titles.
"""
import os
import numpy as np
import moderngl
from . import glsl

FW, FH = 1920, 1080

DOWN = '''in vec2 uv;out vec4 o;uniform sampler2D s;uniform vec2 px;void main(){vec3 c=vec3(0);for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){vec2 d=vec2(x,y)-.5;float w=(abs(d.x)<1.?3.:1.)*(abs(d.y)<1.?3.:1.);c+=w*texture(s,uv+d*px).rgb;}o=vec4(c/64.,1);}'''
UP = '''in vec2 uv;out vec4 o;uniform sampler2D s,b;uniform vec2 px;uniform float w;void main(){vec3 c=vec3(0);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=(2.-abs(float(x)))*(2.-abs(float(y)))*texture(s,uv+vec2(x,y)*px).rgb;o=vec4(mix(texture(b,uv).rgb,c/16.,w),1);}'''
STREAK = '''in vec2 uv;out vec4 o;uniform sampler2D s;uniform float st;uniform vec2 px;uniform float th;void main(){vec3 c=vec3(0);float W=0.;for(int i=-3;i<=3;i++){float w=pow(.90,abs(float(i))*st);vec3 k=texture(s,uv+vec2(float(i)*st*px.x,0)).rgb;if(th>0.)k=max(k-th,0.);c+=k*w;W+=w;}o=vec4(c/W,1);}'''
PRINT = '''
in vec2 uv;out vec4 o;uniform sampler2D s,bl,hl,sk,ov;uniform float ev,blm,hal,stk,vig,grain,gs,dist,ca,sat,con,fade,tm;uniform vec3 stc,lift,gain,wb;uniform vec2 weave;uniform vec4 flash;uniform float ova;uniform float ovg;
vec3 agx(vec3 v){const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);v=A*v;v=clamp(log2(max(v,1e-10)),-12.47393,4.026069);v=(v+12.47393)/16.5;vec3 x2=v*v,x4=x2*x2;return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;}
vec3 agxo(vec3 v){const mat3 A=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return A*v;}
vec2 lens(vec2 p,float k){vec2 q=p-.5;q.x*=2.39;float r2=dot(q,q);q*=(1.+(dist+k)*(r2-.55))/(1.0005+(dist+.0015)*1.13);q.x/=2.39;return q+.5;}
float gn(vec2 p,float k){return texture(nz,p/512.+vec2(fract(tm*7.31+k*.37),fract(tm*3.77+k*.71))).b-.5;}
void main(){
  vec2 p=uv+weave;vec2 a=lens(p,ca),b=lens(p,0.),c=lens(p,-ca);
  vec3 x=vec3(texture(s,a).r,texture(s,b).g,texture(s,c).b);vec3 B=texture(bl,b).rgb;x=mix(x,B,blm);vec3 h=texture(hl,b).rgb;x+=hal*vec3(1.,.30,.10)*max(h-.12,0.);x+=stk*stc*texture(sk,b).rgb;
  vec2 q=(uv-.5)*vec2(2.39,1.)*.82;float r=dot(q,q);x*=mix(1.,1./((1.+r*.9)*(1.+r*.9)),vig);x*=exp2(ev)*wb;x+=flash.rgb*flash.a;x*=fade;
  vec4 t=texture(ov,vec2(uv.x,uv.y));x=mix(x,x*(1.-t.a*ovg),step(.001,ova));
  vec3 y=agx(x);y=y*gain+lift*(1.-y);float L=dot(y,vec3(.2126,.7152,.0722));y=pow(max(y,0.),vec3(con));L=dot(y,vec3(.2126,.7152,.0722));y=L+(y-L)*sat;y=agxo(y);
  float g1=gn(gl_FragCoord.xy/gs,0.),gr=gn(gl_FragCoord.xy/gs,1.),gb=gn(gl_FragCoord.xy/gs,2.);float Y=clamp(dot(y,vec3(.2126,.7152,.0722)),0.,1.);float am=grain*(.30+1.5*sqrt(Y)*(1.-Y*.85))*mix(.35,1.,smoothstep(0.,.03,Y));y+=am*(vec3(g1)+.45*vec3(gr,g1,gb));
  y=mix(y,t.rgb/max(t.a,1e-4),t.a*ova*(1.-ovg));
  o=vec4(clamp(y,0.,1.),1.);
}'''


class Look:
    """Print recipe for a shot."""
    D = dict(ev=0., blm=.10, hal=.22, stk=.05, stc=(.55, .80, 1.15), vig=.75, grain=.058, gs=1.25, dist=.018, ca=.0011, sat=1.12, con=1.22, lift=(.000, .004, .008), gain=(1.02, 1.0, .985), wb=(1., 1., 1.), flash=(0, 0, 0, 0), fade=1.)
    def __init__(s, **k): s.d = {**Look.D, **k}
    def __call__(s, **k): return Look(**{**s.d, **k})


class Lab:
    def __init__(s, w=1920, h=804, ctx=None):
        s.c = c = ctx or moderngl.create_standalone_context(backend='egl'); s.w, s.h = w, h; s.q = c.buffer(np.array([-1, -1, 3, -1, -1, 3], 'f4').tobytes())
        s.noise = c.texture((512, 512), 4, glsl.noise2d().tobytes()); s.noise.filter = (moderngl.LINEAR, moderngl.LINEAR); s.noise.repeat_x = s.noise.repeat_y = True
        P = lambda f: (lambda p: (p, c.vertex_array(p, [(s.q, '2f', 'p')])))(c.program(vertex_shader='#version 430\n' + glsl.QUAD_VS, fragment_shader='#version 430\nuniform sampler2D nz;' + f))
        s.pd, s.vd = P(DOWN); s.pu, s.vu = P(UP); s.ps, s.vs = P(STREAK); s.pp, s.vp = P(PRINT)
        s.src = s._t(w, h); s.dn = []; s.up = []; a, b = w, h
        for i in range(7): a, b = max(2, a // 2), max(2, b // 2); s.dn.append(s._t(a, b, True)); s.up.append(s._t(a, b, True))
        s.s1, s.s2 = s._t(w // 4, h // 4, True), s._t(w // 4, h // 4, True); s.out = c.framebuffer([c.texture((w, h), 3)]); s.ov = c.texture((w, h), 4); s.ov.filter = (moderngl.LINEAR, moderngl.LINEAR); s.blank = np.zeros((h, w, 4), 'u1').tobytes(); s.ov.write(s.blank)

    def _t(s, w, h, fb=False):
        t = s.c.texture((w, h), 3, dtype='f2'); t.filter = (moderngl.LINEAR, moderngl.LINEAR); t.repeat_x = t.repeat_y = False; return (t, s.c.framebuffer([t])) if fb else t

    def develop(s, x, look, t=0., overlay=None, ova=1., glow=0., grains=None):
        """x: linear HDR (H,W,3). overlay: premultiplied RGBA8 (H,W,4) type drawn after the print. grains: several prints of one exposure, each with that much of the look's grain."""
        d = look.d; s.src.write(np.ascontiguousarray(x[::-1].astype('f2')).tobytes()); c = s.c; c.disable(moderngl.BLEND | moderngl.DEPTH_TEST); src = s.src; w, h = s.w, s.h
        for tx, fb in s.dn: src.use(0); fb.use(); s.pd['s'] = 0; s.pd['px'] = (1 / w, 1 / h); s.vd.render(); src = tx; w, h = tx.size
        cur = s.dn[-1][0]
        for i in range(5, -1, -1): cur.use(0); s.dn[i][0].use(1); s.up[i][1].use(); s.pu['s'] = 0; s.pu['b'] = 1; s.pu['px'] = (1 / cur.size[0], 1 / cur.size[1]); s.pu['w'] = .62; s.vu.render(); cur = s.up[i][0]
        a = s.dn[2][0]; th = max(.8, 1.3 * 2. ** -d['ev'])
        for i, st in enumerate((1., 4., 13., 37.)): b = (s.s1, s.s2)[i % 2]; a.use(0); b[1].use(); s.ps['s'] = 0; s.ps['st'] = st; s.ps['px'] = (4 / s.w, 4 / s.h); s.ps['th'] = th if i == 0 else 0.; s.vs.render(); a = b[0]
        if overlay is not None: s.ov.write(np.ascontiguousarray(overlay[::-1]).tobytes())
        s.src.use(0); s.up[0][0].use(1); s.up[2][0].use(2); a.use(3); s.ov.use(4); s.noise.use(5); s.out.use(); p = s.pp; rs = np.random.default_rng(int(t * 24 + .5) + 99); wv = rs.normal(size=2) * [.00012, .00022]
        for k, v in dict(s=0, bl=1, hl=2, sk=3, ov=4, nz=5, tm=float((t * 24) % 997), weave=tuple(wv), ova=float(ova if overlay is not None else 0.), ovg=float(glow), **d).items():
            if k in p: p[k].value = v if not isinstance(v, (list, np.ndarray)) else tuple(v)
        o = []
        for g in grains or (1.,): p['grain'].value = d['grain'] * g; s.vp.render(); o.append(np.frombuffer(s.out.read(components=3), 'u1').reshape(s.h, s.w, 3)[::-1])
        return o if grains else o[0]


def matte(img, bar=None):
    """Place the 2.39 picture inside a 16:9 frame; bar: RGB layer for subtitles (drawn in the lower matte)."""
    f = np.zeros((FH, FW, 3), 'u1') if bar is None else bar.copy(); y = (FH - img.shape[0]) // 2; f[y:y + img.shape[0]] = img; return f
