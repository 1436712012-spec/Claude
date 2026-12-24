"""Sixteen balls on a frictionless 9-foot table, simulated twice in 160-digit arithmetic:
once alone, once with the gravity of a single electron at the edge of the observable universe.
Prints after how many impacts of the cue ball the two histories part, and what a bystander's gravity does.
usage: billiards.py <out.npz> [seed]"""
import sys, numpy as np
from mpmath import mp, mpf, sqrt
mp.dps = 160
R = mpf('0.028575'); W, H = mpf('2.54'), mpf('1.27')           # ball radius, playing surface (m)
G = mpf('6.67430e-11'); ME = mpf('9.1093837e-31'); DU = mpf('4.40e26')  # electron mass, radius of the observable universe
def rack(seed):
    r = np.random.default_rng(seed); foot = (W * 3 / 4, H / 2); gap = mpf('1e-4'); P = [(W / 4, H / 2 + mpf(str(round(float(r.uniform(-.03, .03)), 6))))]; d = 2 * R + gap
    for i in range(5):
        for j in range(i + 1): P.append((foot[0] + i * d * sqrt(mpf(3)) / 2 + mpf(str(round(float(r.uniform(-1, 1)) * 2e-5, 9))), foot[1] + (j - mpf(i) / 2) * d + mpf(str(round(float(r.uniform(-1, 1)) * 2e-5, 9)))))
    V = [(mpf(4), mpf(str(round(float(r.uniform(-.05, .05)), 6))))] + [(mpf(0), mpf(0))] * 15
    return [list(p) for p in P], [list(v) for v in V]
def run(P, V, acc, tmax):
    """Event-driven: exact elastic impacts. acc = [ax, ay], a uniform tide-free pull acting on ball 0 only (the smallest possible change)."""
    n = len(P); t = mpf(0); hits = [0] * n; T0 = [mpf(0)] * n; log = [(mpf(0), [tuple(p) for p in P], [tuple(v) for v in V], -1, -1)]
    # the pull is applied as a velocity kick accumulated over the first free flight, enough because everything after it is amplification
    first = True; soon = {}
    def pair(i, j):
        dx, dy = P[j][0] - P[i][0], P[j][1] - P[i][1]; vx, vy = V[j][0] - V[i][0], V[j][1] - V[i][1]; b = dx * vx + dy * vy
        if b >= 0: return None
        v2 = vx * vx + vy * vy; c = dx * dx + dy * dy - 4 * R * R; D = b * b - v2 * c
        if D <= 0: return None
        return (-b - sqrt(D)) / v2
    def wall(i):
        best = None
        for k, L in ((0, W), (1, H)):
            v = V[i][k]
            if v > 0: q = (L - R - P[i][k]) / v
            elif v < 0: q = (R - P[i][k]) / v
            else: continue
            if best is None or q < best[0]: best = (q, k)
        return best
    while t < tmax:
        ev = None
        for i in range(n):
            w = wall(i)
            if w and (ev is None or w[0] < ev[0]): ev = (w[0], i, -1 - w[1])
            for j in range(i + 1, n):
                # float pre-test keeps the expensive roots rare
                q = pair(i, j)
                if q is not None and q > -mpf('1e-60') and (ev is None or q < ev[0]): ev = (q, i, j)
        dt, i, j = ev
        for k in range(n): P[k][0] += V[k][0] * dt; P[k][1] += V[k][1] * dt
        if first: P[0][0] += acc[0] * dt * dt / 2; P[0][1] += acc[1] * dt * dt / 2; V[0][0] += acc[0] * dt; V[0][1] += acc[1] * dt; first = False
        t += dt
        if j < 0: V[i][-1 - j] = -V[i][-1 - j]
        else:
            nx, ny = (P[j][0] - P[i][0]) / (2 * R), (P[j][1] - P[i][1]) / (2 * R); u = (V[i][0] - V[j][0]) * nx + (V[i][1] - V[j][1]) * ny
            V[i][0] -= u * nx; V[i][1] -= u * ny; V[j][0] += u * nx; V[j][1] += u * ny; hits[i] += 1; hits[j] += 1
        log.append((t, [tuple(p) for p in P], [tuple(v) for v in V], i, j))
    return log
def at(log, ts):
    out = []; k = 0
    for q in ts:
        while k + 1 < len(log) and log[k + 1][0] <= q: k += 1
        t, P, V, *_ = log[k]; out.append([[P[i][0] + V[i][0] * (q - t), P[i][1] + V[i][1] * (q - t)] for i in range(len(P))])
    return out
def compare(L0, L1):
    """first event at which the histories differ by more than one ball radius: (event, seconds, ball-ball impacts so far, impacts per ball)"""
    b = 0
    for k in range(min(len(L0), len(L1))):
        A, B = L0[k], L1[k]; b += A[4] >= 0
        d = max(sqrt((A[1][i][0] - B[1][i][0]) ** 2 + (A[1][i][1] - B[1][i][1]) ** 2) for i in range(16))
        if d > R or A[3] != B[3] or A[4] != B[4]: return k, float(A[0]), b, 2 * b / 16
    return None
def chain(L0, k):
    """longest causal chain of impacts from the cue ball's first disturbance up to event k: how often it has been handed on and magnified"""
    d = [0] + [None] * 15; seq = [0]
    for e in L0[1:k + 1]:
        i, j = e[3], e[4]
        if j >= 0 and not (d[i] is None and d[j] is None): m = max(x for x in (d[i], d[j]) if x is not None) + 1; d[i] = d[j] = m
        seq.append(max(x for x in d if x is not None))
    return seq
def pack(L): return np.array([float(e[0]) for e in L]), np.array([[[float(c) for c in p] for p in e[1]] for e in L]), np.array([[[float(c) for c in p] for p in e[2]] for e in L]), np.array([[e[3], e[4]] for e in L])
if __name__ == '__main__':
    out = sys.argv[1]; seed = int(sys.argv[2]) if len(sys.argv) > 2 else 7; tmax = mpf(float(sys.argv[3]) if len(sys.argv) > 3 else 60)
    P, V = rack(seed); go = lambda a: run([p[:] for p in P], [v[:] for v in V], (mpf(0), a), tmax); L0 = go(mpf(0))
    person = G * 70 / mpf(1) ** 2; electron = G * ME / DU ** 2; res = {}
    for name, a in (('person', person), ('electron', electron)):
        L1 = go(a); r = compare(L0, L1); res[name] = (L1, r)
        print('%-9s pull %s m/s2 ->' % (name, mp.nstr(a, 3)), 'no split before %.0f s' % float(tmax) if r is None else 'split at t=%.1f s, %d impacts on the table, %.1f per ball' % (r[1], r[2], r[3]) + ', chain of %d' % chain(L0, r[0])[-1])
    L1, r = res['electron']; r = r or (len(L0) - 1, float(tmax), 0, 0); t0, p0, v0, e0 = pack(L0); t1, p1, v1, e1 = pack(L1); L2, r2 = res['person']; t2, p2, v2, e2 = pack(L2)
    np.savez_compressed(out, chain=np.array(chain(L0, len(L0) - 1)), r=float(R), sep=r[0], tsep=r[1], nsep=r[2], sep_person=r2[0], tsep_person=r2[1], nsep_person=r2[2], t0=t0, p0=p0, v0=v0, e0=e0, t1=t1, p1=p1, v1=v1, e1=e1, t2=t2, p2=p2, v2=v2, e2=e2)
