/** Puts the picture together: eye, sheets, everything that lives between them, film. */
import * as THREE from 'three';
import { Gfx, clamp } from './gfx';
import { Post } from './post';
import { CAM_Z, Sheets, VIEW, type Light } from './sheets';
import { SdfBaker } from './papercut/sdf';

export class Lightbox {
  gfx: Gfx; post: Post; sheets: Sheets; baker: SdfBaker;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(53, 16 / 9, 0.5, 400);
  /** half size of the visible part of the play plane; at least 16:9 always fits */
  half = { w: VIEW.w / 2, h: VIEW.h / 2 };
  eye = { x: 0, y: 0 };
  shake = { x: 0, y: 0, power: 0 };
  lights: Light[] = [];
  scale = 1;
  private cssW = 1; private cssH = 1;

  constructor(canvas: HTMLCanvasElement, o: { sheets?: number; holes?: number; stars?: number } = {}) {
    this.gfx = new Gfx(canvas); this.post = new Post(this.gfx); this.baker = new SdfBaker(this.gfx);
    this.sheets = new Sheets(this.gfx, o.sheets ?? 10, o.holes ?? 1024, o.stars ?? 2048);
    this.scene.add(this.sheets.root);
    this.scene.matrixAutoUpdate = false;
  }

  resize(cssW: number, cssH: number, pixelRatio: number, scale = this.scale) {
    this.cssW = cssW; this.cssH = cssH; this.scale = scale;
    const w = Math.max(2, Math.round(cssW * pixelRatio)), h = Math.max(2, Math.round(cssH * pixelRatio));
    this.gfx.renderer.setPixelRatio(1); this.gfx.renderer.setSize(w, h, false);
    this.post.resize(Math.max(2, Math.round(w * scale)), Math.max(2, Math.round(h * scale)));
    const a = cssW / cssH, b = VIEW.w / VIEW.h;
    this.half = a >= b ? { w: (VIEW.h / 2) * a, h: VIEW.h / 2 } : { w: VIEW.w / 2, h: VIEW.w / 2 / a };
  }
  /** css pixels ↔ play plane */
  toPlane(px: number, py: number): [number, number] { return [(px / this.cssW * 2 - 1) * this.half.w, (1 - py / this.cssH * 2) * this.half.h]; }
  toCss(x: number, y: number, z = 0): [number, number] {
    const k = CAM_Z / (CAM_Z - z), sx = this.eye.x + (x - this.eye.x) * k, sy = this.eye.y + (y - this.eye.y) * k;
    return [(sx / this.half.w + 1) / 2 * this.cssW, (1 - sy / this.half.h) / 2 * this.cssH];
  }

  private aim() {
    const n = this.camera.near, f = this.camera.far, k = n / CAM_Z, { w, h } = this.half;
    const ex = this.eye.x + this.shake.x, ey = this.eye.y + this.shake.y;
    // the play plane stays glued to the screen, the depth behind it moves: a window, not a picture
    this.camera.position.set(ex, ey, CAM_Z); this.camera.rotation.set(0, 0, 0); this.camera.updateMatrixWorld();
    this.camera.projectionMatrix.makePerspective((-w - this.eye.x) * k, (w - this.eye.x) * k, (h - this.eye.y) * k, (-h - this.eye.y) * k, n, f, THREE.WebGLCoordinateSystem);
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    this.sheets.camX = ex; this.sheets.camY = ey; this.sheets.halfW = w / CAM_Z; this.sheets.halfH = h / CAM_Z; this.sheets.pixels = this.post.height;
  }

  update(dt: number, time: number) {
    const s = this.shake; s.power *= Math.exp(-dt * 7);
    s.x = Math.sin(time * 71) * s.power * 0.5 + Math.sin(time * 47 + 2) * s.power * 0.5; s.y = Math.sin(time * 63 + 1) * s.power * 0.5 + Math.sin(time * 39) * s.power * 0.5;
    this.sheets.update(dt, time); this.post.time = time;
  }

  render(out: THREE.WebGLRenderTarget | null = null) {
    const r = this.gfx.renderer; r.info.reset();
    this.aim(); this.sheets.setLights(this.lights); this.sheets.prepare();
    const m = this.sheets.curtain.uniforms.uMoon.value as THREE.Vector4, d = CAM_Z;
    this.post.source.set(clamp((this.eye.x * 0 + m.x * d) / this.half.w * 0.5 + 0.5, -0.2, 1.2), clamp(m.y * d / this.half.h * 0.5 + 0.5, -0.2, 1.2));
    r.setRenderTarget(this.post.scene); r.setClearColor(0x000000, 0); r.clear(true, true, false);
    r.render(this.scene, this.camera);
    this.post.finish(out);
  }
}
