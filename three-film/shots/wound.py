"""The bite: four small holes and three scratches. Everything here is built on the bind pose and rides on the forearm bone."""
from .s07a_drop import *
from kino import human

human.CAST.setdefault('you_tee', dict(seed=1, gender='male', weight='average', top='tee', bottom='trousers', hair='messy', cols=dict(top=(.25, .25, .24), bottom=(.07, .075, .09))))
RED = (.115, .006, .005)


def m4(M, b): X = np.eye(4); X[:3] = M[BI[b]][:3]; return X


class Arm:
    """Finds the skin of the right forearm that faces `toward` in a given pose and puts things on it."""

    def __init__(s, body, M, toward):
        f, b = BODY[body]['f0'], BODY[body]['b0'].astype(int); X = m4(M, 'RightForeArm'); s.E, s.W = BODY[body]['head'][BI['RightForeArm']], BODY[body]['head'][BI['RightHand']]; s.d = nrm(s.W - s.E); s.L = np.linalg.norm(s.W - s.E)
        s.n = X[:3, :3].T @ np.asarray(toward, float); s.n = nrm(s.n - s.d * (s.n @ s.d)); s.m = np.cross(s.d, s.n); k = f[:, 12:16][np.arange(len(f))[:, None], np.arange(4)]; on = ((b == BI['RightForeArm']) * k).sum(1) > .45; s.V = f[on, :3]
        q = s.V - s.E; s.a, r = q @ s.d, q - np.outer(q @ s.d, s.d); s.phi = np.arctan2(r @ s.m, r @ s.n); s.r = np.linalg.norm(r, axis=1)

    def at(s, u, phi, up=0.):
        """Point on the skin: u from elbow (0) to wrist (1), phi round the arm (0 = towards the camera)."""
        dp = (s.phi - phi + np.pi) % (2 * np.pi) - np.pi; w = np.exp(-((s.a - u * s.L) / .012) ** 2 - (dp / .22) ** 2) + 1e-9; r = (w * s.r).sum() / w.sum() + up; return s.E + s.d * u * s.L + (s.n * np.cos(phi) + s.m * np.sin(phi)) * r


def wound(K, arm, wet=True, name='wound'):
    m = Mesh(); k = 1. if wet else .62; c = np.array(RED) * (1. if wet else 1.5) + (0 if wet else .02); mt = (0, .16 if wet else .5, 0, 0); r = np.random.default_rng(6)
    for row, (p, u0, u1) in enumerate(((-.42, .46, .74), (.02, .51, .69), (.46, .43, .77))):              # 三
        us = np.linspace(u0, u1, 15); m.tube([arm.at(u, p + .05 * np.sin(u * 17 + row), .0002) for u in us], [.0014 * k * np.sin(np.pi * np.clip((i + .6) / 15, 0, 1)) ** .5 * r.uniform(.8, 1.15) for i in range(15)], c, mt, 8)
    for u, p in ((.845, -.22), (.905, -.20), (.840, .26), (.900, .30)): m.sphere(arm.at(u, p, -.0009), .0026 * k, c * .7, mt, 12)
    K.add_set(name, m.done())
    if wet:
        b = Mesh()
        for u, p0, p1, w in ((.60, .46, 1.75, .0013), (.70, .46, 1.35, .0009), (.84, .26, 1.15, .0008)): b.tube([arm.at(u + .012 * np.sin(q * 5), q, -.0004) for q in np.linspace(p0, p1, 18)], [w * (1.0 - .35 * i / 17) for i in range(18)], RED, mt, 8)
        K.add_set('blood', b.done())


def foam(K, arm, n=6):
    r = np.random.default_rng(11)
    for g in range(n):
        m = Mesh()
        for _ in range(9): u, p = r.uniform(.38, .96), r.normal(.0, .60); q = r.uniform(.007, .013); m.sphere(arm.at(u, p, -q * .35), q, (.74, .76, .78), (0, .55, 0, 0), 12, (r.uniform(.9, 1.5), .8, 1.))
        for _ in range(230): u, p = r.uniform(.34, 1.0), r.normal(.0, .72); q = .0006 + .0026 * r.random() ** 2.2; m.sphere(arm.at(u, p, .004 * r.random() + q * .5), q, (.80, .82, .84), (0, .16, 0, 0), 6)
        K.add_set(f'foam{g}', m.done())
    s = Mesh(); s.box((0, 0, 0), (.066, .020, .042), (.62, .56, .40), (0, .30, 0, 0), None, .010); K.add_set('soap', s.done())
