// 16-wide SIMD "software shader" layer. Scene code reads like GLSL and runs on AVX-512.
#pragma once
#include <immintrin.h>
#include <cmath>
#include <cstdint>

#define INL inline __attribute__((always_inline))

struct F { __m512 v; INL F() {} INL F(float a) : v(_mm512_set1_ps(a)) {} INL F(__m512 a) : v(a) {} };
struct I { __m512i v; INL I() {} INL I(int a) : v(_mm512_set1_epi32(a)) {} INL I(__m512i a) : v(a) {} };
struct M { __mmask16 m; INL M() {} INL M(__mmask16 a) : m(a) {} };

INL F load(const float* p) { return _mm512_loadu_ps(p); }
INL void store(float* p, F a) { _mm512_storeu_ps(p, a.v); }
INL F load_u8(const uint8_t* p) { return _mm512_cvtepi32_ps(_mm512_cvtepu8_epi32(_mm_loadu_si128((const __m128i*)p))); }
INL I load_u8i(const uint8_t* p) { return _mm512_cvtepu8_epi32(_mm_loadu_si128((const __m128i*)p)); }
INL F load_i16(const int16_t* p) { return _mm512_cvtepi32_ps(_mm512_cvtepi16_epi32(_mm256_loadu_si256((const __m256i*)p))); }
INL F load_f16(const uint16_t* p) { return _mm512_cvtph_ps(_mm256_loadu_si256((const __m256i*)p)); }
INL void store_f16(uint16_t* p, F a) { _mm256_storeu_si256((__m256i*)p, _mm512_cvtps_ph(a.v, _MM_FROUND_TO_NEAREST_INT | _MM_FROUND_NO_EXC)); }
INL I loadi(const int32_t* p) { return _mm512_loadu_si512(p); }
INL void storei(int32_t* p, I a) { _mm512_storeu_si512(p, a.v); }
INL I iota(int base) { return _mm512_add_epi32(_mm512_set1_epi32(base), _mm512_setr_epi32(0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15)); }

INL F operator+(F a, F b) { return _mm512_add_ps(a.v, b.v); }
INL F operator-(F a, F b) { return _mm512_sub_ps(a.v, b.v); }
INL F operator*(F a, F b) { return _mm512_mul_ps(a.v, b.v); }
INL F operator/(F a, F b) { return _mm512_div_ps(a.v, b.v); }
INL F operator-(F a) { return _mm512_sub_ps(_mm512_setzero_ps(), a.v); }
INL F& operator+=(F& a, F b) { a = a + b; return a; }
INL F& operator-=(F& a, F b) { a = a - b; return a; }
INL F& operator*=(F& a, F b) { a = a * b; return a; }
INL M operator<(F a, F b) { return _mm512_cmp_ps_mask(a.v, b.v, _CMP_LT_OQ); }
INL M operator>(F a, F b) { return _mm512_cmp_ps_mask(a.v, b.v, _CMP_GT_OQ); }
INL M operator<=(F a, F b) { return _mm512_cmp_ps_mask(a.v, b.v, _CMP_LE_OQ); }
INL M operator>=(F a, F b) { return _mm512_cmp_ps_mask(a.v, b.v, _CMP_GE_OQ); }
INL M operator&(M a, M b) { return (__mmask16)(a.m & b.m); }
INL M operator|(M a, M b) { return (__mmask16)(a.m | b.m); }
INL M operator~(M a) { return (__mmask16)(~a.m); }
INL bool any(M a) { return a.m != 0; }
INL F sel(M m, F a, F b) { return _mm512_mask_blend_ps(m.m, b.v, a.v); }

INL I operator+(I a, I b) { return _mm512_add_epi32(a.v, b.v); }
INL I operator-(I a, I b) { return _mm512_sub_epi32(a.v, b.v); }
INL I operator*(I a, I b) { return _mm512_mullo_epi32(a.v, b.v); }
INL I operator^(I a, I b) { return _mm512_xor_si512(a.v, b.v); }
INL I operator&(I a, I b) { return _mm512_and_si512(a.v, b.v); }
INL I operator|(I a, I b) { return _mm512_or_si512(a.v, b.v); }
INL I shr(I a, int n) { return _mm512_srli_epi32(a.v, n); }
INL I shl(I a, int n) { return _mm512_slli_epi32(a.v, n); }
INL M operator==(I a, I b) { return _mm512_cmpeq_epi32_mask(a.v, b.v); }
INL M operator<(I a, I b) { return _mm512_cmplt_epi32_mask(a.v, b.v); }
INL I sel(M m, I a, I b) { return _mm512_mask_blend_epi32(m.m, b.v, a.v); }
INL F tof(I a) { return _mm512_cvtepi32_ps(a.v); }
INL I toi(F a) { return _mm512_cvttps_epi32(a.v); }
INL I imin(I a, I b) { return _mm512_min_epi32(a.v, b.v); }
INL I imax(I a, I b) { return _mm512_max_epi32(a.v, b.v); }

INL F fmin(F a, F b) { return _mm512_min_ps(a.v, b.v); }
INL F fmax(F a, F b) { return _mm512_max_ps(a.v, b.v); }
INL F clampf(F x, F a, F b) { return fmin(fmax(x, a), b); }
INL F sat(F x) { return clampf(x, 0.f, 1.f); }
INL F fabsf_(F a) { return _mm512_abs_ps(a.v); }
INL F ffloor(F a) { return _mm512_roundscale_ps(a.v, _MM_FROUND_TO_NEG_INF | _MM_FROUND_NO_EXC); }
INL F fract(F a) { return a - ffloor(a); }
INL F fsqrt(F a) { return _mm512_sqrt_ps(_mm512_max_ps(a.v, _mm512_setzero_ps())); }
INL F rsqrt(F a) { __m512 y = _mm512_rsqrt14_ps(a.v); __m512 h = _mm512_mul_ps(_mm512_set1_ps(0.5f), a.v);
  return _mm512_mul_ps(y, _mm512_fnmadd_ps(_mm512_mul_ps(h, y), y, _mm512_set1_ps(1.5f))); }
INL F mix(F a, F b, F t) { return a + (b - a) * t; }
INL F sstep(F a, F b, F x) { F t = sat((x - a) / (b - a)); return t * t * (F(3.f) - F(2.f) * t); }
INL F sq(F a) { return a * a; }
INL F madd(F a, F b, F c) { return _mm512_fmadd_ps(a.v, b.v, c.v); }

INL F fexp(F x) {
  x = clampf(x, -87.f, 88.f);
  F n = _mm512_roundscale_ps((x * F(1.44269504088896341f)).v, _MM_FROUND_TO_NEAREST_INT | _MM_FROUND_NO_EXC);
  F r = x - n * F(0.693359375f) - n * F(-2.12194440e-4f);
  F y = 1.9875691500e-4f;
  y = madd(y, r, 1.3981999507e-3f); y = madd(y, r, 8.3334519073e-3f); y = madd(y, r, 4.1665795894e-2f);
  y = madd(y, r, 1.6666665459e-1f); y = madd(y, r, 5.0000001201e-1f); y = madd(y, r, 1.f); y = madd(y, r, 1.f);
  return _mm512_scalef_ps(y.v, n.v);
}
INL F flog(F x) {
  x = fmax(x, 1e-30f);
  F e = _mm512_getexp_ps(x.v), m = _mm512_getmant_ps(x.v, _MM_MANT_NORM_1_2, _MM_MANT_SIGN_zero);
  M big = m > F(1.41421356f); m = sel(big, m * F(0.5f), m); e = sel(big, e + F(1.f), e);
  F f = m - F(1.f), s = f / (F(2.f) + f), z = s * s;
  F R = z * (F(0.66666669f) + z * (F(0.40000972f) + z * (F(0.28498787f) + z * F(0.24279079f))));
  return s * (F(2.f) + R) + e * F(0.69314718f);
}
INL F fpow(F a, F b) { return fexp(b * flog(a)); }

INL void sincos(F x, F& s, F& c) {
  F q = _mm512_roundscale_ps((x * F(0.636619772f)).v, _MM_FROUND_TO_NEAREST_INT | _MM_FROUND_NO_EXC);
  F r = x - q * F(1.5703125f) - q * F(4.837512969970703125e-4f) - q * F(7.549789948768648e-8f);
  I iq = _mm512_cvtps_epi32(q.v);
  F z = r * r;
  F ps = r + r * z * (F(-1.6666654611e-1f) + z * (F(8.3321608736e-3f) + z * F(-1.9515295891e-4f)));
  F pc = F(1.f) - F(0.5f) * z + z * z * (F(4.166664568298827e-2f) + z * (F(-1.388731625493765e-3f) + z * F(2.443315711809948e-5f)));
  M swap = (iq & I(1)) == I(1);
  F s0 = sel(swap, pc, ps), c0 = sel(swap, ps, pc);
  s = _mm512_xor_ps(s0.v, _mm512_castsi512_ps(shl(iq & I(2), 30).v));
  c = _mm512_xor_ps(c0.v, _mm512_castsi512_ps(shl((iq + I(1)) & I(2), 30).v));
}
INL F fsin(F x) { F s, c; sincos(x, s, c); return s; }
INL F fcos(F x) { F s, c; sincos(x, s, c); return c; }
INL F fatan2(F y, F x) {
  F ax = fabsf_(x), ay = fabsf_(y);
  F mx = fmax(ax, ay), mn = fmin(ax, ay);
  F a = mn / fmax(mx, 1e-20f), s = a * a;
  F r = a * (F(0.99997726f) + s * (F(-0.33262347f) + s * (F(0.19354346f) + s * (F(-0.11643287f) + s * (F(0.05265332f) + s * F(-0.01172120f))))));
  r = sel(ay > ax, F(1.57079637f) - r, r);
  r = sel(x < F(0.f), F(3.14159274f) - r, r);
  return sel(y < F(0.f), -r, r);
}

INL F gather(const float* base, I idx) { return _mm512_i32gather_ps(idx.v, base, 4); }

struct V3 { F x, y, z; INL V3() {} INL V3(F a) : x(a), y(a), z(a) {} INL V3(F a, F b, F c) : x(a), y(b), z(c) {} };
INL V3 operator+(V3 a, V3 b) { return V3(a.x + b.x, a.y + b.y, a.z + b.z); }
INL V3 operator-(V3 a, V3 b) { return V3(a.x - b.x, a.y - b.y, a.z - b.z); }
INL V3 operator*(V3 a, V3 b) { return V3(a.x * b.x, a.y * b.y, a.z * b.z); }
INL V3 operator*(V3 a, F s) { return V3(a.x * s, a.y * s, a.z * s); }
INL V3 operator*(F s, V3 a) { return a * s; }
INL V3 operator-(V3 a) { return V3(-a.x, -a.y, -a.z); }
INL F dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
INL V3 cross(V3 a, V3 b) { return V3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
INL F len(V3 a) { return fsqrt(dot(a, a)); }
INL V3 norm(V3 a) { return a * rsqrt(fmax(dot(a, a), 1e-20f)); }
INL V3 mix(V3 a, V3 b, F t) { return a + (b - a) * t; }
INL V3 sel(M m, V3 a, V3 b) { return V3(sel(m, a.x, b.x), sel(m, a.y, b.y), sel(m, a.z, b.z)); }

// Per-grain random numbers: the same grain always gets the same value, on every frame.
INL I hash1(I x) { x = (x ^ I(61)) ^ shr(x, 16); x = x * I(9); x = x ^ shr(x, 4); x = x * I(0x27d4eb2d); return x ^ shr(x, 15); }
INL I hash3(I x, I y, I z) {
  I h = x * I(374761393) + y * I(668265263) + z * I(1440662683);
  h = (h ^ shr(h, 13)) * I(1274126177); return h ^ shr(h, 16);
}
INL F unorm(I h) { return tof(shr(h, 8)) * F(1.f / 16777216.f); }
INL F rnd(I i, int k) { return unorm(hash1(i + I((int)(k * 0x9E3779B9u)))); }

// Value noise in [0,1] and gradient noise in about [-1,1].
INL F vnoise(V3 p) {
  F fx = ffloor(p.x), fy = ffloor(p.y), fz = ffloor(p.z);
  I x = toi(fx), y = toi(fy), z = toi(fz);
  F u = p.x - fx, v = p.y - fy, w = p.z - fz;
  u = u * u * u * (u * (u * F(6.f) - F(15.f)) + F(10.f));
  v = v * v * v * (v * (v * F(6.f) - F(15.f)) + F(10.f));
  w = w * w * w * (w * (w * F(6.f) - F(15.f)) + F(10.f));
  I o = 1;
  F a = mix(unorm(hash3(x, y, z)), unorm(hash3(x + o, y, z)), u);
  F b = mix(unorm(hash3(x, y + o, z)), unorm(hash3(x + o, y + o, z)), u);
  F c = mix(unorm(hash3(x, y, z + o)), unorm(hash3(x + o, y, z + o)), u);
  F d = mix(unorm(hash3(x, y + o, z + o)), unorm(hash3(x + o, y + o, z + o)), u);
  return mix(mix(a, b, v), mix(c, d, v), w);
}
INL F gdot(I h, F x, F y, F z) {
  h = h & I(15);
  F u = sel(h < I(8), x, y);
  F v = sel(h < I(4), y, sel((h == I(12)) | (h == I(14)), x, z));
  u = _mm512_xor_ps(u.v, _mm512_castsi512_ps(shl(h & I(1), 31).v));
  v = _mm512_xor_ps(v.v, _mm512_castsi512_ps(shl(h & I(2), 30).v));
  return u + v;
}
INL F pnoise(V3 p) {
  F fx = ffloor(p.x), fy = ffloor(p.y), fz = ffloor(p.z);
  I x = toi(fx), y = toi(fy), z = toi(fz);
  F X = p.x - fx, Y = p.y - fy, Z = p.z - fz, o = 1.f;
  F u = X * X * X * (X * (X * F(6.f) - F(15.f)) + F(10.f));
  F v = Y * Y * Y * (Y * (Y * F(6.f) - F(15.f)) + F(10.f));
  F w = Z * Z * Z * (Z * (Z * F(6.f) - F(15.f)) + F(10.f));
  I q = 1;
  F a = mix(gdot(hash3(x, y, z), X, Y, Z), gdot(hash3(x + q, y, z), X - o, Y, Z), u);
  F b = mix(gdot(hash3(x, y + q, z), X, Y - o, Z), gdot(hash3(x + q, y + q, z), X - o, Y - o, Z), u);
  F c = mix(gdot(hash3(x, y, z + q), X, Y, Z - o), gdot(hash3(x + q, y, z + q), X - o, Y, Z - o), u);
  F d = mix(gdot(hash3(x, y + q, z + q), X, Y - o, Z - o), gdot(hash3(x + q, y + q, z + q), X - o, Y - o, Z - o), u);
  return mix(mix(a, b, v), mix(c, d, v), w);
}
INL F fbm(V3 p, int oct) {
  F s = 0.f; float a = 0.5f;
  for (int i = 0; i < oct; i++) { s += F(a) * pnoise(p); p = V3(p.y, p.z, p.x) * F(2.03f) + V3(17.1f, 3.7f, 9.2f); a *= 0.5f; }
  return s;
}

// Scalar vector maths for cameras and per-frame setup.
struct v3 { float x, y, z; };
inline v3 operator+(v3 a, v3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
inline v3 operator-(v3 a, v3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
inline v3 operator*(v3 a, float s) { return {a.x * s, a.y * s, a.z * s}; }
inline float dot(v3 a, v3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline v3 cross(v3 a, v3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline float len(v3 a) { return std::sqrt(dot(a, a)); }
inline v3 norm(v3 a) { float l = len(a); return l > 1e-20f ? a * (1.f / l) : a; }
inline v3 lerp(v3 a, v3 b, float t) { return a + (b - a) * t; }
inline float lerp(float a, float b, float t) { return a + (b - a) * t; }
inline float satf(float x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
inline float ss(float a, float b, float x) { float t = satf((x - a) / (b - a)); return t * t * (3 - 2 * t); }
inline float sss(float a, float b, float x) { float t = satf((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); }
INL V3 splat(v3 a) { return V3(F(a.x), F(a.y), F(a.z)); }
