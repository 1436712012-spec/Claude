/**
 * Synthetic hand puppet.
 *
 * Poses the rigged WebXR "generic-hand" mesh with forward kinematics so that we can film a
 * virtual player doing finger-gun gestures in front of a virtual webcam. Because every pose is
 * generated, the exact aim point and the exact trigger times are known, which turns gesture
 * tuning into a measurement instead of guesswork.
 *
 * Rest frame of the right-hand rig: fingers along -Y, palm normal -X, thumb side -Z.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface HandPose {
  /** flexion per finger, 0 = straight, 1 = fully curled: index, middle, ring, pinky */
  curl: [number, number, number, number];
  /** 0 = thumb pressed onto the index finger, 1 = thumb cocked straight up */
  thumb: number;
  /** thumb folded across the palm (used by the fist) */
  thumbTuck?: number;
  /** finger spread, radians */
  spread?: number;
}

const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;
const F = new THREE.Vector3(0, -1, 0);
const P = new THREE.Vector3(-1, 0, 0);
const R = new THREE.Vector3(0, 0, -1);

export class HandPuppet {
  root = new THREE.Group();
  private inner = new THREE.Group();
  private bones = new Map<string, THREE.Bone>();
  private rest = new Map<string, THREE.Matrix4>();
  private posed = new Map<string, THREE.Matrix4>();
  mesh!: THREE.SkinnedMesh;
  /** the left hand is the mirrored right-hand rig */
  constructor(public left: boolean) {}

  async load(url: string, skin: THREE.ColorRepresentation) {
    const gltf = await new GLTFLoader().loadAsync(url);
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) this.mesh = o as THREE.SkinnedMesh;
    });
    for (const b of this.mesh.skeleton.bones) {
      this.bones.set(b.name, b);
      this.rest.set(b.name, b.matrixWorld.clone());
      b.matrixAutoUpdate = false;
    }
    const mat = new THREE.MeshPhysicalMaterial({
      color: skin, roughness: 0.55, sheen: 0.4, sheenRoughness: 0.6,
      sheenColor: new THREE.Color(0.9, 0.35, 0.25), side: THREE.DoubleSide,
    });
    this.mesh.material = mat;
    this.mesh.frustumCulled = false;
    this.inner.add(gltf.scene);

    // forearm, so the wrist is not a floating stump
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.027, 0.26, 8, 24), mat);
    const w = this.pos('wrist');
    arm.position.set(w.x, w.y + 0.15, w.z);
    arm.scale.set(0.85, 1, 1.15);
    this.inner.add(arm);
    const sleeve = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.04, 0.24, 8, 24),
      new THREE.MeshStandardMaterial({ color: this.left ? 0x32405a : 0x2f3a52, roughness: 0.9 }),
    );
    sleeve.position.set(w.x, w.y + 0.25, w.z);
    this.inner.add(sleeve);

    // put the index knuckle at the origin of root: that is what the pose driver positions
    const k = this.pos('index-finger-phalanx-proximal');
    this.inner.position.copy(k).negate();
    this.root.add(this.inner);
    if (this.left) this.root.scale.set(1, 1, 1);
    return this;
  }

  private pos(name: string) {
    return new THREE.Vector3().setFromMatrixPosition(this.rest.get(name)!);
  }

  private spin(center: THREE.Vector3, axis: THREE.Vector3, angle: number) {
    const m = new THREE.Matrix4().makeTranslation(center.x, center.y, center.z);
    m.multiply(new THREE.Matrix4().makeRotationAxis(axis, angle));
    m.multiply(new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z));
    return m;
  }

  setPose(p: HandPose) {
    const M = new Map<string, THREE.Matrix4>();
    const I = new THREE.Matrix4();
    M.set('wrist', I);
    FINGERS.forEach((f, i) => {
      const c = p.curl[i];
      const n = (s: string) => `${f}-finger-${s}`;
      M.set(n('metacarpal'), I);
      const splay = (p.spread ?? 0) * [1, 0.15, -0.6, -1.3][i];
      const m1 = this.spin(this.pos(n('phalanx-proximal')), P, splay)
        .multiply(this.spin(this.pos(n('phalanx-proximal')), R, c * 1.46));
      const m2 = m1.clone().multiply(this.spin(this.pos(n('phalanx-intermediate')), R, c * 1.86));
      const m3 = m2.clone().multiply(this.spin(this.pos(n('phalanx-distal')), R, c * 1.12));
      M.set(n('phalanx-proximal'), m1);
      M.set(n('phalanx-intermediate'), m2);
      M.set(n('phalanx-distal'), m3);
      M.set(n('tip'), m3);
    });
    // thumb: every segment gets its own direction so that the pressed thumb really touches the index
    const cmc = this.pos('thumb-metacarpal');
    const mcp = this.pos('thumb-phalanx-proximal');
    const ip = this.pos('thumb-phalanx-distal');
    const metaRest = mcp.clone().sub(cmc).normalize();
    const phalRest = this.pos('thumb-tip').sub(mcp).normalize();
    const frp = (f: number, r: number, q: number) =>
      new THREE.Vector3().addScaledVector(F, f).addScaledVector(R, r).addScaledVector(P, q).normalize();
    const seg = (rest: THREE.Vector3, up: THREE.Vector3, down: THREE.Vector3, tuck: THREE.Vector3) => {
      const q = new THREE.Quaternion().setFromUnitVectors(rest, down)
        .slerp(new THREE.Quaternion().setFromUnitVectors(rest, up), p.thumb);
      if (p.thumbTuck) q.slerp(new THREE.Quaternion().setFromUnitVectors(rest, tuck), p.thumbTuck);
      return q;
    };
    const q1 = seg(metaRest, frp(0.5, 0.82, 0.22), frp(0.88, 0.42, 0.2), frp(0.62, 0.2, 0.75));
    const q2 = seg(phalRest, frp(0.12, 0.98, 0.05), frp(0.98, -0.1, -0.12), frp(0.5, -0.75, 0.43));
    const about = (c: THREE.Vector3, rot: THREE.Quaternion) =>
      new THREE.Matrix4().makeTranslation(c.x, c.y, c.z)
        .multiply(new THREE.Matrix4().makeRotationFromQuaternion(rot))
        .multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
    const t1 = about(cmc, q1);
    const t2 = t1.clone().multiply(about(mcp, q1.clone().invert().multiply(q2)));
    const bendAxis = new THREE.Vector3().crossVectors(phalRest, P).normalize();
    const t3 = t2.clone().multiply(this.spin(ip, bendAxis, 0.06 + 0.3 * (p.thumbTuck ?? 0)));
    M.set('thumb-metacarpal', t1);
    M.set('thumb-phalanx-proximal', t2);
    M.set('thumb-phalanx-distal', t3);
    M.set('thumb-tip', t3);

    for (const [name, bone] of this.bones) {
      const m = (M.get(name) ?? I).clone().multiply(this.rest.get(name)!);
      this.posed.set(name, m);
      bone.matrix.copy(m);
      bone.matrixWorldNeedsUpdate = true;
    }
  }

  /**
   * Place the hand: `knuckle` is the index knuckle in camera space, `dir` the pointing direction,
   * `up` where the thumb side should face.
   */
  place(knuckle: THREE.Vector3, dir: THREE.Vector3, up: THREE.Vector3, distScale = 1) {
    const f = dir.clone().normalize();
    const r = up.clone().addScaledVector(f, -up.dot(f)).normalize();
    // right hand: p = r x f ; the left hand mirrors the palm normal
    const p = new THREE.Vector3().crossVectors(r, f);
    if (this.left) p.negate();
    // columns map rest axes (F,P,R) onto (f,p,r)
    const rest = new THREE.Matrix4().makeBasis(F, P, R);
    const tgt = new THREE.Matrix4().makeBasis(f, p, r);
    const m = tgt.multiply(rest.transpose());
    m.scale(new THREE.Vector3(distScale, distScale, distScale));
    m.setPosition(knuckle);
    this.root.matrixAutoUpdate = false;
    this.root.matrix.copy(m);
    this.root.updateMatrixWorld(true);
  }

  joint(name: string) {
    const v = new THREE.Vector3().setFromMatrixPosition(this.posed.get(name)!);
    return v.add(this.inner.position).applyMatrix4(this.root.matrix);
  }
}

export const POSES = {
  gun: { curl: [0.04, 0.96, 0.98, 1], thumb: 1 } as HandPose,
  fire: { curl: [0.06, 0.96, 0.98, 1], thumb: 0 } as HandPose,
  palm: { curl: [0.03, 0.02, 0.04, 0.06], thumb: 0.85, spread: 0.16 } as HandPose,
  fist: { curl: [1, 1, 1, 1], thumb: 0.1, thumbTuck: 0.9 } as HandPose,
  sword: { curl: [0.03, 0.03, 0.98, 1], thumb: 0.15, thumbTuck: 0.7 } as HandPose,
  relaxed: { curl: [0.28, 0.36, 0.42, 0.45], thumb: 0.5 } as HandPose,
};

export function mixPose(a: HandPose, b: HandPose, t: number): HandPose {
  const l = (x: number, y: number) => x + (y - x) * t;
  return {
    curl: [0, 1, 2, 3].map((i) => l(a.curl[i], b.curl[i])) as HandPose['curl'],
    thumb: l(a.thumb, b.thumb),
    thumbTuck: l(a.thumbTuck ?? 0, b.thumbTuck ?? 0),
    spread: l(a.spread ?? 0, b.spread ?? 0),
  };
}
