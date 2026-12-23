// 取景引导：实时画面 + 一次一条的指令 + 达标自动连拍。
// 三种模式共用同一条流水线：画面来源（模拟器 / 摄像头）→ 人体关键点 → 画面对齐 → 方向融合 → 评估 → 会话防抖 → 语音/震动/连拍。
import { RAD, Smoother } from '../../engine/angles.ts';
import { sharpness } from '../../engine/align.ts';
import { LENS_LONG_FOV, focalY } from '../../engine/camera.ts';
import type { Lens } from '../../engine/camera.ts';
import type { FusionState } from '../../engine/fusion.ts';
import type { Action, Assessment, FactorKey, Instruction, Observation, ShotTarget } from '../../engine/guidance.ts';
import { FACTOR_LABEL } from '../../engine/guidance.ts';
import { GuidePipeline, type StepInput } from '../../engine/pipeline.ts';
import { TraceWriter, parseTrace, type StepShown } from '../../engine/trace.ts';
import { quantizeGray } from '../../engine/vision.ts';
import { bearingDeg, distanceM } from '../../engine/geo.ts';
import type { LightIntent, LightRelation } from '../../engine/light.ts';
import { lightRelation } from '../../engine/light.ts';
import type { Landmark } from '../../engine/pose.ts';
import { targetFromReference } from '../../engine/reference.ts';
import { adaptSpecForLens, buildTarget } from '../../engine/shot.ts';
import type { ShotSpec } from '../../engine/shot.ts';
import { sunPosition } from '../../engine/sun.ts';
import type { ShotCard, Spot } from '../../data/spots.ts';
import { findCard } from '../../data/spots.ts';
import { CameraError, openCamera } from '../../platform/camera.ts';
import type { CameraHandle } from '../../platform/camera.ts';
import { Feedback } from '../../platform/feedback.ts';
import { CameraKeeper, WakeLockKeeper, type CameraStatus, type WakeLockApi } from '../../platform/keepalive.ts';
import { coverCrop, grabGray, snapshot } from '../../platform/frames.ts';
import type { FrameSource } from '../../platform/frames.ts';
import { LocationWatcher } from '../../platform/location.ts';
import { PoseClient } from '../../platform/pose-client.ts';
import { VisionClient } from '../../platform/vision.ts';
import { deliverFile, formatSize, gzip, type TraceFile } from '../../platform/trace-io.ts';
import { findDrill, judgeDrill } from '../../engine/drill.ts';
import { replayTrace } from '../../engine/replay.ts';
import { saveRun } from '../../platform/field-store.ts';
import { OrientationSensor, requestOrientationPermission } from '../../platform/sensors.ts';
import { Simulator } from '../../sim/simulator.ts';
import { referenceEdges, renderShot } from '../../sim/reference.ts';
import { clock, query } from '../clock.ts';
import { h, mount, s } from '../dom.ts';
import { localClock, localDay, nextGoodWindow, windowText } from '../lightinfo.ts';
import type { SessionReference, Shot } from '../state.ts';
import { findImported, setSession } from '../state.ts';
import { COLOR, drawHeadingTape, drawOverlay } from '../widgets.ts';
import { notFound } from './browse.ts';

type Mode = 'sim' | 'demo' | 'site';

interface Plan {
  title: string;
  back: string;
  spot: Spot | null;
  card: ShotCard | null;
  /** 换算镜头后实际使用的机位参数：复盘时按它渲染参考示意图，与引导时的目标一致 */
  spec: ShotSpec | null;
  target: ShotTarget;
  refEdges: Float32Array | null;
  /** 网页相机做不到的镜头：大于 1 时数码裁切 */
  zoom: number;
  lens: Lens;
  notes: string[];
  lightIntent: LightIntent;
  stand: { lat: number; lng: number } | null;
  standRadius: number;
}

function makePlan(id: string, mode: Mode): Plan | null {
  const found = findCard(id);
  if (found) {
    const { spot, card } = found;
    const notes: string[] = [];
    let spec = card.spec;
    let zoom = 1;
    if (mode !== 'sim' && spec.lens === 0.5) {
      spec = adaptSpecForLens(spec, 1);
      notes.push('网页相机无法切换到 0.5x 超广角：已换算成 1x，同伴需要站远一些，拉长效果会减弱。');
    } else if (mode !== 'sim' && spec.lens > 1) {
      zoom = spec.lens;
      notes.push(`网页相机按 ${spec.lens}x 数码裁切取景，画质会比系统相机的长焦镜头差一些。`);
    }
    // 编辑精选机位的参考轮廓来自示意场景，只在模拟器里与画面一致；真实摄像头下不拿它比对，以免误导
    const refEdges = mode === 'sim' ? referenceEdges(spot, spec, refTimeFor(spot, card)) : null;
    return {
      title: card.title,
      back: `#/card/${card.id}`,
      spot,
      card,
      spec,
      // 现场没有轮廓可比：罗盘不可信时（iPhone 只给相对朝向）请用户对准地标校准
      target: mode === 'site' ? { ...buildTarget(spec), aimCue: { kind: 'landmark', name: spot.landmark.name } } : buildTarget(spec),
      refEdges,
      zoom,
      lens: spec.lens,
      notes,
      lightIntent: card.light.intent,
      stand: card.stand.at,
      standRadius: card.stand.radiusM,
    };
  }
  const imp = findImported(id);
  if (!imp) return null;
  const analysis = { ...imp.analysis, sceneEdges: new Float32Array(imp.analysis.sceneEdges) };
  const zoom = imp.lens > 1 ? imp.lens : 1;
  // 就地练习时背景本来就和参考图不同，比对轮廓没有意义，只在现场比对
  const refEdges = mode === 'site' && analysis.sceneEdges.length >= 40 ? analysis.sceneEdges : null;
  const target = targetFromReference(analysis, imp.lens === 0.5 ? 1 : imp.lens);
  return {
    title: imp.title,
    back: '#/import',
    spot: null,
    card: null,
    spec: null,
    target: refEdges ? target : { ...target, aimCue: { kind: 'photo' } },
    refEdges,
    zoom,
    lens: imp.lens,
    notes:
      mode === 'site'
        ? refEdges
          ? ['导入的参考图没有朝向信息：慢慢左右转动手机，画面和参考轮廓对上后方向会自动锁定。']
          : ['这张参考图的背景轮廓太少，无法自动比对方向：请对照参考图取景，其他项目到位后自己按快门。']
        : ['就地练习：不比对背景，只练人物位置、大小、姿势和手机角度。到了现场再用「到现场照着拍」。'],
    lightIntent: 'any',
    stand: imp.stand,
    standRadius: 20,
  };
}

function refTimeFor(spot: Spot, card: ShotCard): number {
  const nw = nextGoodWindow(spot, card, clock.now());
  return nw ? (nw.window.startMs + nw.window.endMs) / 2 : clock.now();
}

// ———————————————— 指令图标 ————————————————

function glyph(a: Action): SVGSVGElement {
  const arrow = 'M12 4 L20 12 L12 20 M20 12 H4';
  let d = arrow;
  let rot = 0;
  switch (a.kind) {
    case 'turn':
      rot = a.amount >= 0 ? 0 : 180;
      if (a.amount === 0) d = 'M4 12 a8 8 0 1 1 3 6 M4 18 V12 H10';
      break;
    case 'tilt':
      rot = a.amount >= 0 ? -90 : 90;
      break;
    case 'roll':
      d = a.amount >= 0 ? 'M6 8 a8 8 0 1 1 -1 8 M6 3 V8 H11' : 'M18 8 a8 8 0 1 0 1 8 M18 3 V8 H13';
      break;
    case 'height':
      d = 'M9 7 h6 v12 h-6 z M12 2 V5';
      rot = a.amount >= 0 ? 0 : 180;
      break;
    case 'move-subject':
    case 'subject-distance':
    case 'find-subject':
      d = 'M12 4 a2.5 2.5 0 1 1 0 0.01 M12 8 V15 M8 11 H16 M12 15 L9 21 M12 15 L15 21';
      break;
    case 'orientation':
      d = 'M8 3 h8 v18 h-8 z M3 12 a9 9 0 0 1 4 -7';
      break;
    case 'walk':
      d = 'M12 3 L19 21 L12 17 L5 21 Z';
      break;
    case 'pose':
      d = 'M12 3 a2.5 2.5 0 1 1 0 0.01 M12 8 V14 M4 7 L12 10 L20 7 M12 14 L8 21 M12 14 L16 21';
      break;
    case 'hold':
      d = 'M12 3 a9 9 0 1 1 0 18 a9 9 0 1 1 0 -18 M8 12 L11 15 L16 9';
      break;
  }
  return s('svg', { viewBox: '0 0 24 24', class: 'glyph' }, s('path', { d, transform: `rotate(${rot} 12 12)` }));
}

const FACTOR_ORDER: FactorKey[] = ['orientation', 'arrive', 'aim', 'level', 'subject', 'place', 'size', 'height', 'pose'];
const STAGES: [Assessment['stage'], string][] = [
  ['arrive', '到位'],
  ['frame', '取景'],
  ['subject', '人物'],
  ['ready', '拍'],
];

const FUSION_LABEL: Record<FusionState, string> = {
  locked: '画面已对齐',
  searching: '寻找参考轮廓',
  'sensor-only': '陀螺仪',
  'align-only': '画面比对',
  none: '无方向信息',
};

/** 现场记录的上限：约 6 帧/秒的 96 像素灰度图加每帧输入，2 分钟约 5 MB（压缩前） */
const RECORD_MAX_MS = 120_000;
const RECORD_MAX_BYTES = 24 << 20;

// ———————————————— 页面 ————————————————

export function guidePage(root: HTMLElement, id: string, params: URLSearchParams): () => void {
  const mode = (params.get('mode') ?? 'sim') as Mode;
  const plan = makePlan(id, mode);
  if (!plan) {
    notFound(root);
    return () => undefined;
  }
  const { target } = plan;
  /** 从真机实测台进来：按剧本自动记录、判定，结束后回到实测台，不进复盘页 */
  const drill = mode === 'site' ? findDrill(params.get('drill')) : null;
  const feedback = new Feedback();
  /** 融合 → 评估 → 会话防抖，与离线回放共用（engine/pipeline.ts）；开始现场记录时换一个新的，保证回放从同样的初始状态出发 */
  const newPipeline = () => new GuidePipeline(target, { practice: mode === 'demo' });
  let pipeline = newPipeline();
  let disposed = false;
  let autopilot = false;
  const cleanups: (() => void)[] = [];

  // —— 版面 ——
  const stage = h('div', { class: 'g-stage' });
  const overlay = h('canvas', { class: 'g-overlay' });
  const flash = h('div', { class: 'g-flash' });
  const toast = h('div', { class: 'g-toast' });
  /** 摄像头被打断时盖在取景框上的提示 */
  const interruptText = h('p', null, '');
  const interruptRetry = h('button', { class: 'btn small' }, '重新打开摄像头');
  const interrupt = h('div', { class: 'g-interrupt', hidden: true }, h('i', { class: 'spin' }), interruptText, interruptRetry);
  const recClock = h('span', null, '00:00');
  const recBadge = h('div', { class: 'g-rec', hidden: true }, h('i'), 'REC ', recClock);
  const tape = h('canvas', { class: 'g-tape', height: 34 });
  const instrText = h('div', { class: 'instr-text' }, '准备中…');
  const instrDetail = h('div', { class: 'instr-detail' });
  const instrGlyph = h('div', { class: 'instr-glyph' });
  const magnitude = h('div', { class: 'instr-mag' }, h('i'));
  const chips = h('div', { class: 'f-chips' });
  const stages = h('ol', { class: 'stages' }, ...STAGES.map(([k, label]) => h('li', { 'data-stage': k }, label)));
  const badge = h('span', { class: 'badge' });
  const scoreNum = h('span', { class: 'score-num' }, '0');
  const ringArc = s('circle', { cx: 40, cy: 40, r: 34, class: 'ring-arc', 'stroke-dasharray': '213.6', 'stroke-dashoffset': '213.6' });
  const holdArc = s('circle', { cx: 40, cy: 40, r: 28, class: 'ring-hold', 'stroke-dasharray': '175.9', 'stroke-dashoffset': '175.9' });
  const blades = s('g', { class: 'blades' }, ...Array.from({ length: 6 }, (_, i) => s('path', { d: 'M40 40 L40 12 A28 28 0 0 1 64.2 26 Z', transform: `rotate(${i * 60} 40 40)` })));
  const shutter = h(
    'button',
    { class: 'shutter', 'aria-label': '手动拍照' },
    s('svg', { viewBox: '0 0 80 80' }, s('circle', { cx: 40, cy: 40, r: 34, class: 'ring-bg' }), ringArc, holdArc, blades),
    scoreNum,
  );
  const voiceBtn = h('button', { class: 'icon-btn', 'aria-label': '语音开关' }, feedback.voice ? '语音 开' : '语音 关');
  voiceBtn.addEventListener('click', () => {
    feedback.setVoice(!feedback.voice);
    voiceBtn.textContent = feedback.voice ? '语音 开' : '语音 关';
  });
  const side = h('aside', { class: 'g-side' });
  const page = h(
    'main',
    { class: `guide mode-${mode}` },
    h('header', { class: 'g-top' }, h('a', { class: 'icon-btn', href: plan.back }, '‹'), h('div', { class: 'g-title' }, h('strong', null, plan.title), badge), voiceBtn),
    tape,
    h('div', { class: 'g-view' }, stage),
    h(
      'section',
      { class: 'g-panel' },
      stages,
      h('div', { class: 'instr' }, instrGlyph, h('div', null, instrText, instrDetail, magnitude)),
      h('div', { class: 'g-bottom' }, chips, shutter),
      side,
    ),
  );
  mount(root, page);
  if (plan.notes.length) side.append(h('div', { class: 'notes' }, ...plan.notes.map((n) => h('p', null, n))));

  // —— 画面来源 ——
  let sim: Simulator | null = null;
  let cam: CameraHandle | null = null;
  let sensor: OrientationSensor | null = null;
  let location: LocationWatcher | null = null;
  /** 人体检测：在 Worker 里跑（见 platform/pose-client.ts）；地址加 ?pose=inline 强制在主线程，用于对比 */
  let poseClient: PoseClient | null = null;
  let keeper: CameraKeeper | null = null;
  let wake: WakeLockKeeper | null = null;
  const analysis = document.createElement('canvas');
  let lastPose: Landmark[] | null = null;
  let lastPoseAt = 0;
  let lastAlignAt = 0;
  /**
   * 对齐与画面位移在 Worker 里算（见 platform/vision.ts），主线程只取帧和用结果，画面与指令不随计算量卡顿。
   * 地址加 ?vision=inline 强制在主线程计算：用来对比两种方式的流畅度，也是 Worker 出问题时的退路。
   */
  const vision = new VisionClient(query.get('vision') === 'inline' ? () => null : undefined);
  vision.setRef(plan.refEdges);
  cleanups.push(() => vision.dispose());
  /** 现场记录：进行中时每一步的输入、送去视觉计算的帧、重置事件都写进去，可离线回放（engine/trace.ts） */
  let recorder: TraceWriter | null = null;
  let finishedTrace: TraceFile | null = null;
  vision.onFallback = () => recorder?.control(performance.now(), 'vision-fallback');
  /** 流畅度统计：主线程每帧耗时、视觉计算耗时（最近约 4 秒） */
  const perf = { step: [] as number[], vision: [] as number[], pose: [] as number[], shownAt: 0 };

  const frameAspect = () => (sim ? sim.aspect : cam ? cam.aspect() : 4 / 3);
  const longFov = () => (sim ? sim.world.camera.longFov : LENS_LONG_FOV[plan.lens === 0.5 ? 1 : plan.lens]);

  function sizeStage() {
    const a = frameAspect();
    const box = stage.parentElement!.getBoundingClientRect();
    let w = box.width;
    let hh = w / a;
    if (hh > box.height) {
      hh = box.height;
      w = hh * a;
    }
    stage.style.width = `${Math.floor(w)}px`;
    stage.style.height = `${Math.floor(hh)}px`;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (overlay.width !== Math.floor(w * dpr)) {
      overlay.width = Math.floor(w * dpr);
      overlay.height = Math.floor(hh * dpr);
    }
    const tw = tape.getBoundingClientRect().width;
    if (tape.width !== Math.floor(tw * dpr)) {
      tape.width = Math.floor(tw * dpr);
      tape.height = Math.floor(34 * dpr);
    }
  }
  const onResize = () => sizeStage();
  window.addEventListener('resize', onResize);
  cleanups.push(() => window.removeEventListener('resize', onResize));

  function show(msg: string, ms = 2200) {
    toast.textContent = msg;
    toast.classList.add('on');
    setTimeout(() => toast.classList.remove('on'), ms);
  }

  // —— 模式初始化 ——
  if (mode === 'sim' && plan.spot && plan.card) {
    const spot = plan.spot;
    sim = new Simulator(spot, target, { timeMs: refTimeFor(spot, plan.card) });
    const seed = Number(params.get('seed') ?? query.get('seed') ?? 0);
    if (seed) sim.seed(seed);
    sim.canvas.classList.add('g-source');
    stage.append(sim.canvas, overlay, flash, toast, recBadge);
    cleanups.push(sim.bindPointer(stage));
    side.append(simPanel(sim, spot));
    badge.textContent = '模拟现场';
    if ((params.get('auto') ?? query.get('auto')) === '1') setAutopilot(true);
    start();
  } else {
    stage.append(overlay, flash, toast, interrupt, recBadge);
    badge.textContent = mode === 'site' ? '现场' : '就地练习';
    const gate = h(
      'div',
      { class: 'gate' },
      h('h2', null, mode === 'site' ? '我在现场' : '就地练习'),
      h('p', null, '需要使用摄像头' + (mode === 'site' ? '、定位' : '') + '和方向传感器。画面只在本机分析，不会上传。'),
      h('button', { class: 'btn', onclick: () => void begin() }, '开始'),
    );
    stage.append(gate);
    // 舞台尺寸平时在每帧里按画面比例更新；摄像头打开前还没有帧循环，
    // 不先按默认 4:3 定好尺寸，舞台是 0×0，「开始」按钮会被裁掉，手机上点不到
    sizeStage();
    const onResize = () => sizeStage();
    window.addEventListener('resize', onResize);
    cleanups.push(() => window.removeEventListener('resize', onResize));
    async function begin() {
      gate.querySelector('button')!.setAttribute('disabled', '');
      // iOS 的方向传感器权限必须在点击事件里申请
      const orientationOk = await requestOrientationPermission();
      try {
        cam = await openCamera();
      } catch (e) {
        gate.querySelector('p')!.textContent = e instanceof CameraError ? e.message : String(e);
        gate.querySelector('button')!.removeAttribute('disabled');
        return;
      }
      if (disposed) return cam.stop();
      cam.video.classList.add('g-source');
      if (plan!.zoom > 1) cam.video.style.transform = `scale(${plan!.zoom})`;
      stage.prepend(cam.video);
      gate.remove();
      cleanups.push(() => cam?.stop());
      // 现场对准要几十秒，不能让屏幕熄灭；切回前台时由 WakeLockKeeper 重新申请
      const nav = navigator as Navigator & { wakeLock?: WakeLockApi };
      wake = new WakeLockKeeper(nav.wakeLock ?? null, document);
      void wake.acquire();
      cleanups.push(() => wake?.dispose());
      keeper = new CameraKeeper(cam, {
        open: () => openCamera(),
        onReplace: (next) => {
          next.video.classList.add('g-source');
          if (plan!.zoom > 1) next.video.style.transform = `scale(${plan!.zoom})`;
          cam!.video.replaceWith(next.video);
          cam = next;
          discontinuity();
        },
        onStatus: showInterrupt,
      });
      cleanups.push(() => keeper?.dispose());
      if (orientationOk) {
        sensor = new OrientationSensor(plan!.spot?.declination ?? 0);
        sensor.start();
        cleanups.push(() => sensor?.stop());
      }
      if (mode === 'site' && plan!.stand) {
        location = new LocationWatcher();
        location.start();
        cleanups.push(() => location?.stop());
        // 放在最前：iPhone 上这是确定方向的唯一途径，不能被记录面板挤出屏幕
        if (plan!.spot) side.prepend(calibratePanel(plan!.spot));
      }
      show('正在加载人体识别模型…', 2600);
      const pc = new PoseClient(query.get('pose') === 'inline' ? { spawn: () => null } : {});
      poseClient = pc;
      pc.onState = (st) => {
        page.dataset.pose = `${st}:${pc.where}`;
        if (st === 'ready') show(`人体识别已就绪（${pc.delegate}${pc.where === 'worker' ? ' · 后台线程' : ''}）`, 1600);
        if (st === 'failed') show('人体识别模型加载失败：人物相关引导不可用', 4000);
      };
      cleanups.push(() => pc.dispose());
      start();
      if (drill) startDrill();
    }
  }

  function calibratePanel(spot: Spot) {
    return h(
      'div',
      { class: 'calib' },
      h('p', null, `罗盘不准？把画面中心对准${spot.landmark.name}，点一下：`),
      h('button', {
        class: 'btn small',
        onclick: () => {
          sensor?.calibrate(bearingDeg(plan!.stand ?? spot.center, spot.landmark.at));
          resetFusion();
          show('已按地标校准方向');
        },
      }, '以此为准'),
    );
  }

  // —— 画面中断：切到后台、摄像头被打断 ——
  /**
   * 画面不再连续时，基于旧画面的状态都要作废：融合的样本与锁定（人可能已经换了位置）、
   * 视觉里程计的累计位移、达标保持的计时（否则回来的第一帧就可能按旧计时连拍）。
   */
  function discontinuity() {
    // 记录的顺序与执行顺序一致，回放才能复现
    const t = performance.now();
    recorder?.control(t, 'discontinuity');
    pipeline.discontinuity();
    recorder?.control(t, 'vision-reset');
    vision.reset();
    poseClient?.reset();
    lastPose = null;
    lastAlignAt = 0;
  }

  /** 方向基准变了（手动校准、切换罗盘偏差）：融合重新开始 */
  function resetFusion() {
    recorder?.control(performance.now(), 'fusion-reset');
    pipeline.resetFusion();
  }

  function showInterrupt(status: CameraStatus, reason: string) {
    page.dataset.camera = status;
    interrupt.hidden = status === 'live';
    interrupt.classList.toggle('failed', status === 'failed');
    interruptText.textContent = status === 'failed' ? `${reason}，没能自动恢复。关掉占用摄像头的应用后再试。` : `${reason}，正在重新打开…`;
    if (status === 'live') {
      show('摄像头已恢复', 1400);
      // 下一帧按新画面重新出指令
      shown = null;
      return;
    }
    // 中断期间不分析，下方那条指令是中断前的，换成等待提示，免得用户照着旧指令继续操作
    instrText.textContent = '等摄像头恢复';
    instrDetail.textContent = reason;
    instrGlyph.replaceChildren();
    page.classList.remove('is-ready');
  }
  interruptRetry.addEventListener('click', () => void keeper?.recover('用户重试'));

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      // 后台不说话：用户已经去做别的事了
      if ('speechSynthesis' in window) speechSynthesis.cancel();
      return;
    }
    discontinuity();
    keeper?.resumed();
  };
  document.addEventListener('visibilitychange', onVisibility);
  cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));

  // —— 现场记录 ——
  const recBtn = h('button', { class: 'btn small rec-btn' }, '开始记录');
  const recInfo = h('p', { class: 'muted small' }, '把这一次取景的画面与传感器读数存下来，回去后可以离线回放，查看每条指令是怎么来的。');
  const exportBtn = h('button', { class: 'btn small ghost', hidden: true }, '导出记录');
  const diag = h('p', { class: 'diag mono' }, '');
  recBtn.addEventListener('click', () => (recorder ? void stopRecording('已停止记录') : startRecording()));
  exportBtn.addEventListener('click', () => {
    if (!finishedTrace) return;
    const how = deliverFile(finishedTrace);
    show(how === 'shared' ? '已打开分享' : '已开始下载', 1600);
  });
  if (!drill) side.append(h('div', { class: 'rec-panel' }, h('div', { class: 'rec-row' }, h('strong', null, '现场记录'), recBtn, exportBtn), recInfo, diag));

  function startRecording() {
    // 从干净的状态开始：融合锁定、防抖计时、里程计都无法写进文件，回放必须与现场从同一起点出发
    pipeline = newPipeline();
    vision.reset();
    lastAlignAt = 0;
    shown = null;
    finishedTrace = null;
    exportBtn.hidden = true;
    const now = performance.now();
    recorder = new TraceWriter(
      {
        version: 1,
        createdAt: new Date().toISOString(),
        title: plan!.title,
        cardId: id,
        mode,
        practice: mode === 'demo',
        target,
        refEdges: plan!.refEdges ? Array.from(plan!.refEdges) : null,
        userAgent: navigator.userAgent,
        ...(drill ? { drill: { id: drill.id, truthHeading: findImported(id)?.field?.truthHeading ?? null } } : {}),
      },
      now,
    );
    page.classList.add('recording');
    recBadge.hidden = false;
    recBtn.textContent = '停止';
    show('开始记录：引导从头开始，慢慢转动手机', 2200);
  }

  /** 结束记录并压缩好，等用户点「导出」（分享与下载都要由点击触发） */
  async function stopRecording(message: string): Promise<TraceFile | null> {
    const w = recorder;
    if (!w) return null;
    recorder = null;
    page.classList.remove('recording');
    recBadge.hidden = true;
    recBtn.textContent = '开始记录';
    const seconds = Math.round((performance.now() - w.startedAt) / 1000);
    const raw = w.finish();
    const bytes = await gzip(raw);
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
    // 文件名只用 ASCII：部分浏览器遇到中文下载名会退回成「download」
    finishedTrace = { name: `photo-spots-${id}-${stamp}.pstrace`, blob: new Blob([bytes as BlobPart]), seconds, frames: w.frames };
    page.dataset.trace = JSON.stringify({ seconds, frames: w.frames, steps: w.steps, bytes: bytes.length });
    exportBtn.hidden = false;
    exportBtn.textContent = `导出记录（${formatSize(bytes.length)}）`;
    recInfo.textContent = `${seconds} 秒，${w.frames} 帧画面、${w.steps} 步。用 npm run replay 离线回放。`;
    if (drill) void judge(raw, finishedTrace);
    else show(message, 1600);
    return finishedTrace;
  }

  // —— 实测剧本 ——
  const drillClock = h('span', { class: 'mono' }, '');
  const drillDone = h('button', { class: 'btn small', hidden: true, onclick: () => void stopRecording('') }, '做完了');
  const drillBar = h('i');
  if (drill) {
    page.classList.add('drilling');
    page.querySelector('.g-panel')!.prepend(
      h(
        'div',
        { class: 'drill-strip' },
        h('div', { class: 'rec-row' }, h('strong', null, `实测：${drill.title}`), drillClock, drillDone),
        h('div', { class: 'drill-bar' }, drillBar),
        h('ol', null, ...drill.steps.map((t) => h('li', null, t))),
      ),
    );
  }

  /** 摄像头就绪后倒数三秒再开始：留时间把手机举到剧本要求的起始方向 */
  function startDrill() {
    let left = 3;
    const count = () => {
      if (disposed) return;
      if (left > 0) {
        drillClock.textContent = `${left} 秒后开始`;
        show(`举到起始方向，${left} 秒后开始`, 900);
        left--;
        setTimeout(count, 1000);
        return;
      }
      startRecording();
      drillDone.hidden = false;
      feedback.chime();
      const began = performance.now();
      const timer = setInterval(() => {
        const sec = (performance.now() - began) / 1000;
        const rest = drill!.seconds - sec;
        drillClock.textContent = `${Math.max(0, Math.ceil(rest))} 秒`;
        drillBar.style.width = `${Math.min(100, (sec / drill!.seconds) * 100)}%`;
        if (!recorder) clearInterval(timer);
        else if (rest <= 0) void stopRecording('');
      }, 200);
      cleanups.push(() => clearInterval(timer));
    };
    count();
  }

  /** 用回放判定而不是用现场状态：手机上看到的结论与开发机上 npm run regress 得到的是同一套逻辑 */
  async function judge(raw: Uint8Array, file: TraceFile) {
    drillDone.hidden = true;
    drillClock.textContent = '正在判定…';
    await new Promise((r) => setTimeout(r, 60));
    const trace = parseTrace(raw);
    const verdict = judgeDrill(trace.header.drill!, replayTrace(trace))!;
    const reading = sensor?.read();
    try {
      await saveRun({
        id: `run-${Date.now().toString(36)}`,
        at: Date.now(),
        drill: drill!.id,
        name: file.name.replace(`-${id}-`, `-${drill!.id}-`),
        seconds: file.seconds,
        blob: file.blob,
        verdict,
        device: {
          userAgent: navigator.userAgent,
          camera: cam ? `${cam.video.videoWidth}×${cam.video.videoHeight}` : '无',
          heading: reading?.source ?? 'none',
          sensorHz: sensor?.rate() ?? 0,
          wakeLock: wake?.state ?? 'unsupported',
          pitchError: findImported(id)?.field?.pitchError ?? null,
          perf: page.dataset.perf ? (JSON.parse(page.dataset.perf) as Record<string, unknown>) : null,
        },
      });
    } catch {
      show('本机存储空间不足，这一段没能保存', 4000);
      drillClock.textContent = verdict.pass ? '通过（未保存）' : '不通过（未保存）';
      return;
    }
    if (!disposed) location_hash('#/field');
  }

  // —— 模拟器操作面板 ——
  function setAutopilot(on: boolean) {
    autopilot = on;
    if (sim) sim.autopilot = on;
    page.classList.toggle('autopilot', on);
    const el = side.querySelector<HTMLInputElement>('#auto');
    if (el) el.checked = on;
  }

  function simPanel(sm: Simulator, spot: Spot) {
    const day = localDay(spot, sm.timeMs);
    const timeLabel = h('span', { class: 'mono' }, localClock(spot, sm.timeMs));
    const slider = h('input', { type: 'range', min: 0, max: 1440, step: 5, value: Math.round((sm.timeMs - day.light.dayStartMs) / 60000) });
    slider.addEventListener('input', () => {
      sm.timeMs = day.light.dayStartMs + Number(slider.value) * 60000;
      timeLabel.textContent = localClock(spot, sm.timeMs);
    });
    const heightSlider = h('input', { type: 'range', min: 30, max: 210, step: 5, value: Math.round(sm.world.camera.height * 100) });
    heightSlider.addEventListener('input', () => sm.setHeight(Number(heightSlider.value) / 100));
    const auto = h('input', { type: 'checkbox', id: 'auto' });
    auto.addEventListener('change', () => setAutopilot(auto.checked));
    const bias = h('input', { type: 'checkbox', id: 'bias' });
    bias.addEventListener('change', () => {
      sm.world = { ...sm.world, compassBias: bias.checked ? 25 : 0 };
      resetFusion();
    });
    const btn = (label: string, fn: () => void, title?: string) => h('button', { class: 'pad no-drag', onclick: fn, title }, label);
    return h(
      'div',
      { class: 'sim-panel no-drag' },
      h('label', { class: 'switch' }, auto, h('span', null, '虚拟游客照指令操作'), h('em', null, '自动演示')),
      h('label', { class: 'switch' }, bias, h('span', null, '罗盘偏 25°（只能靠画面对齐）')),
      h('div', { class: 'sim-row' }, h('span', null, '时间'), slider, timeLabel),
      h('div', { class: 'sim-row' }, h('span', null, '手机高度'), heightSlider),
      h(
        'div',
        { class: 'pads' },
        btn('横/竖', () => sm.rotatePhone(), 'O'),
        btn('⟲', () => sm.rollBy(-2), 'Q'),
        btn('⟳', () => sm.rollBy(2), 'E'),
        btn('叫同伴', () => sm.callCompanion(), 'C'),
        btn('同伴 ←', () => sm.moveCompanion(-0.3, 0), 'A'),
        btn('同伴 →', () => sm.moveCompanion(0.3, 0), 'D'),
        btn('走近', () => sm.moveCompanion(0, -0.4), 'R'),
        btn('走远', () => sm.moveCompanion(0, 0.4), 'F'),
        btn('换姿势', () => void sm.cyclePose(), 'P'),
      ),
      h('p', { class: 'muted small' }, '拖动画面转动镜头；键盘：方向键转动，Q/E 歪斜，W/S 高度，A/D/R/F 指挥同伴。'),
    );
  }

  // —— 主循环 ——
  let shown: Instruction | null = null;
  let lastA: Assessment | null = null;
  let fusionState: FusionState = 'none';
  /** 融合后的朝向：判断拍摄时的光线关系要用校正过的方向 */
  let lastFused: { heading: number; trusted: boolean } | null = null;
  let lastFrame = performance.now();
  /** 参考轮廓的淡入淡出 */
  const edgeFade = new Smoother(0.12);
  let capturing = false;
  const shots: Shot[] = [];

  function source(): FrameSource | null {
    return sim ? sim.canvas : cam ? cam.video : null;
  }

  function start() {
    sizeStage();
    requestAnimationFrame(tick);
  }

  function tick(now: number) {
    if (disposed) return;
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    // 模拟器 30 帧足够流畅，也给对齐计算留出时间
    if (now - lastFrame < 30) {
      requestAnimationFrame(tick);
      return;
    }
    lastFrame = now;
    if (sim) {
      if (autopilot && shown && !capturing) sim.follow(shown.action, dt);
      const aspectBefore = stage.style.width;
      sim.render();
      if (aspectBefore) sizeStage();
    } else sizeStage();

    const visible = document.visibilityState === 'visible';
    // 后台或摄像头中断时不分析、不出指令：此时的画面是旧的或不存在
    const live = visible && (!keeper || keeper.check(visible));
    const src = live ? source() : null;
    if (src) {
      const t0 = performance.now();
      step(now, src);
      perf.step.push(performance.now() - t0);
      if (now - perf.shownAt > 1000) reportPerf(now);
    }
    requestAnimationFrame(tick);
  }

  /** 把最近的耗时写到页面上（data-perf），端到端测试与诊断面板读取它比较两种计算方式 */
  function reportPerf(now: number) {
    perf.shownAt = now;
    perf.step = perf.step.slice(-120);
    perf.vision = perf.vision.slice(-24);
    perf.pose = perf.pose.slice(-40);
    const q = (v: number[], k: number) => (v.length ? [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(v.length * k))] : 0);
    page.dataset.perf = JSON.stringify({
      vision: vision.mode,
      stepP50: +q(perf.step, 0.5).toFixed(2),
      stepP95: +q(perf.step, 0.95).toFixed(2),
      stepMax: +q(perf.step, 1).toFixed(2),
      visionP50: +q(perf.vision, 0.5).toFixed(2),
      poseP50: +q(perf.pose, 0.5).toFixed(2),
      poseMax: +q(perf.pose, 1).toFixed(2),
      pose: poseClient ? poseClient.where : null,
      frames: perf.step.length,
    });
    if (wake) page.dataset.wake = wake.state;
    if (keeper) page.dataset.recoveries = String(keeper.recoveries);
    const WAKE_LABEL = { held: '常亮', off: '未常亮', denied: '常亮被拒', unsupported: '不支持常亮' };
    diag.textContent = [
      `分析 ${vision.mode === 'worker' ? 'Worker' : '主线程'} ${q(perf.vision, 0.5).toFixed(1)}ms`,
      `每帧 p95 ${q(perf.step, 0.95).toFixed(1)}ms`,
      perf.pose.length ? `人体 ${poseClient?.where === 'worker' ? 'Worker' : '主线程'} ${q(perf.pose, 0.5).toFixed(0)}ms` : null,
      wake ? WAKE_LABEL[wake.state] : null,
      keeper && keeper.recoveries ? `摄像头恢复 ${keeper.recoveries} 次` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    if (recorder) {
      const sec = Math.floor((now - recorder.startedAt) / 1000);
      recClock.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    }
  }

  function step(now: number, src: FrameSource) {
    const aspect = frameAspect();
    const fov = longFov();
    // 人体关键点：模拟器直接给；摄像头每 100ms 截一帧交给 Worker，结果到了就用，忙时跳过
    if (sim) lastPose = sim.pose();
    else if (poseClient) {
      const pr = poseClient.take();
      if (pr) {
        lastPose = pr.landmarks;
        perf.pose.push(pr.ms);
      }
      if (now - lastPoseAt > 100 && poseClient.state === 'ready' && !poseClient.busy) {
        const crop = coverCrop(cam!.video.videoWidth, cam!.video.videoHeight, aspect);
        const zw = crop.w / plan!.zoom;
        const zh = crop.h / plan!.zoom;
        analysis.width = aspect >= 1 ? 480 : Math.round(480 * aspect);
        analysis.height = aspect >= 1 ? Math.round(480 / aspect) : 480;
        analysis.getContext('2d')!.drawImage(cam!.video, crop.x + (crop.w - zw) / 2, crop.y + (crop.h - zh) / 2, zw, zh, 0, 0, analysis.width, analysis.height);
        if (poseClient.submit(analysis, now)) lastPoseAt = now;
      }
    }
    const attitude = sim ? sim.attitude() : sensor?.read()?.attitude ?? null;
    const trusted = sim ? sim.world.compassBias === 0 : sensor?.read()?.trusted ?? false;
    // 画面对齐：每秒约 6 次，Worker 忙时跳过，不排队
    const delivered = plan!.refEdges ? vision.take() : null;
    if (delivered) perf.vision.push(delivered.ms);
    if (plan!.refEdges && now - lastAlignAt > 160 && !vision.busy) {
      const gray = grabGray(src, 96, aspect, plan!.zoom);
      if (gray) {
        // 取整后再算：记录存 8 位，回放才与现场一致。先记录再提交，提交后内存转移给 Worker
        quantizeGray(gray);
        // 模拟器总有姿态数据，用不上画面位移；采集时刻的姿态随帧一起记下，结果晚到也能正确配对
        recorder?.frame(now, attitude, !sim, gray);
        if (vision.submit(gray, { at: now, attitude }, !sim)) lastAlignAt = now;
      }
    }

    let toStand: Observation['toStand'] = null;
    if (mode === 'site' && location?.latest && plan!.stand) {
      const fix = location.latest;
      toStand = { meters: distanceM(fix.at, plan!.stand), bearing: bearingDeg(fix.at, plan!.stand), accuracy: fix.accuracy, radius: Math.max(plan!.standRadius, fix.accuracy) };
    }
    const input: StepInput = { now, attitude, headingTrusted: trusted, aspect, longFov: fov, pose: lastPose, toStand, vision: delivered };
    const { fused, assessment: a, instruction, events } = pipeline.step(input);
    fusionState = fused.state;
    page.dataset.fusion = fused.state;
    page.classList.toggle('need-calib', instruction.key === 'aim-calibrate');
    lastFused = fused.attitude ? { heading: fused.attitude.heading, trusted: fused.headingTrusted } : null;
    lastA = a;
    if (recorder) {
      const shownNow: StepShown = { ins: instruction.key, text: instruction.text, fusion: fused.state, score: Math.round(a.total * 100), burst: events.some((e) => e.type === 'burst') };
      recorder.step(input, shownNow, !!delivered?.lost);
      if (now - recorder.startedAt > RECORD_MAX_MS || recorder.size > RECORD_MAX_BYTES) void stopRecording('已到记录上限，自动停止');
    }
    if (instruction !== shown) renderInstruction(instruction);
    shown = instruction;
    for (const e of events) {
      if (e.type === 'speak' && e.text) feedback.speak(e.text);
      if (e.type === 'armed') {
        feedback.chime();
        feedback.vibrate(20);
      }
      // 实测时连拍就是终点：记录到这一步为止，直接判定
      if (e.type === 'burst' && drill) void stopRecording('');
      else if (e.type === 'burst' && !capturing) void burst(a);
    }
    renderHud(a, fused.attitude, now, aspect, fov);
  }

  function renderInstruction(i: Instruction) {
    instrText.textContent = i.text;
    instrDetail.textContent = i.detail;
    instrGlyph.replaceChildren(glyph(i.action));
    (magnitude.firstChild as HTMLElement).style.width = `${Math.round(i.magnitude * 100)}%`;
    page.dataset.factor = i.factor;
    page.classList.toggle('is-ready', i.factor === 'ready');
  }

  function renderHud(a: Assessment, att: { heading: number; pitch: number; roll: number } | null, now: number, aspect: number, fov: number) {
    const total = Math.round(a.total * 100);
    scoreNum.textContent = String(total);
    ringArc.setAttribute('stroke-dashoffset', String(213.6 * (1 - a.total)));
    const hold = pipeline.session.holdProgress(now);
    holdArc.setAttribute('stroke-dashoffset', String(175.9 * (1 - hold)));
    // 光圈叶片随总分张开：分越高，光圈开得越大
    blades.setAttribute('style', `--open:${a.total.toFixed(3)}`);
    shutter.classList.toggle('ready', a.ready);
    for (const li of stages.children) {
      const k = (li as HTMLElement).dataset.stage;
      const idx = STAGES.findIndex(([x]) => x === k);
      const cur = STAGES.findIndex(([x]) => x === a.stage);
      li.className = idx < cur ? 'done' : idx === cur ? 'cur' : '';
    }
    chips.replaceChildren(
      ...FACTOR_ORDER.map((k) => a.factors.find((f) => f.key === k))
        .filter((f) => f && f.available && !(f.key === 'arrive' && mode !== 'site'))
        .map((f) => h('span', { class: `fchip ${f!.ok ? 'ok' : f!.score > 0.5 ? 'mid' : 'bad'}`, title: f!.detail }, FACTOR_LABEL[f!.key])),
    );
    badge.dataset.fusion = fusionState;
    badge.title = FUSION_LABEL[fusionState];
    page.dataset.fusion = fusionState;

    // 叠加层
    const w = overlay.width;
    const hh = overlay.height;
    const f = focalY({ aspect, longFov: fov });
    const err = a.aimError;
    const aimOk = a.factors.find((x) => x.key === 'aim')?.ok ?? false;
    const off = err ? { dx: (Math.tan(err.heading / RAD) * f) / aspect, dy: -Math.tan(err.pitch / RAD) * f } : null;
    drawOverlay(overlay.getContext('2d')!, w, hh, target, {
      thirds: true,
      ghost: true,
      box: true,
      live: lastPose,
      edges: plan!.refEdges && off && Math.abs(off.dx) < 0.6 && Math.abs(off.dy) < 0.6 ? { pts: plan!.refEdges, dx: off.dx, dy: off.dy, scale: 1 } : null,
      edgeAlpha: edgeFade.push(aimOk ? 0.08 : 0.6),
      aim: off ? { x: 0.5 + off.dx, y: 0.5 + off.dy, r: (Math.tan(target.tolerance.heading / RAD) * f) / aspect } : null,
      roll: att ? att.roll : null,
      rollOk: a.factors.find((x) => x.key === 'level')?.ok,
    });
    // 朝向刻度带
    if (att) {
      const marks: { az: number; color: string; label: string; shape: 'tri' | 'dot' | 'sun' }[] = [];
      if (a.aimError) marks.push({ az: att.heading + a.aimError.heading, color: COLOR.mint, label: '目标', shape: 'tri' });
      if (plan!.spot) {
        const sunT = sim ? sim.timeMs : clock.now();
        const sun = sunPosition(sunT, plan!.spot.center);
        if (sun.elevation > -4) marks.push({ az: sun.azimuth, color: COLOR.gold, label: '太阳', shape: 'sun' });
        if (a.aimError) marks.push({ az: bearingDeg(plan!.spot.center, plan!.spot.landmark.at) + (att.heading + a.aimError.heading - target.heading), color: '#ffffff', label: plan!.spot.landmark.name, shape: 'dot' });
      }
      const labels = target.headingUnknown ? (fusionState === 'locked' ? 'offset' : 'none') : lastFused?.trusted ? 'compass' : 'none';
      drawHeadingTape(tape.getContext('2d')!, tape.width, tape.height, att.heading, marks, labels);
    }
  }

  // —— 连拍 ——
  async function burst(a: Assessment) {
    const src = source();
    if (!src) return;
    capturing = true;
    // 记录到触发连拍的这一步为止：一次完整的取景过程；复盘页提供导出
    const tracePromise = recorder ? stopRecording('记录已随连拍结束') : Promise.resolve(finishedTrace);
    feedback.shutter();
    feedback.vibrate([15, 40, 15]);
    flash.classList.remove('go');
    void flash.offsetWidth;
    flash.classList.add('go');
    const aspect = frameAspect();
    for (let i = 0; i < 5; i++) {
      if (sim) sim.render(1600);
      const img = snapshot(src, aspect, 1600, sim ? 1 : plan!.zoom);
      const gray = grabGray(src, 160, aspect, sim ? 1 : plan!.zoom);
      shots.push({
        at: clock.now(),
        assessment: lastA ?? a,
        sharpness: gray ? sharpness(gray) : 0,
        light: captureLight(),
        image: img.toDataURL('image/jpeg', 0.9),
        pose: lastPose,
      });
      await new Promise((r) => setTimeout(r, 110));
    }
    show(`已连拍 ${shots.length} 张，正在挑选…`, 1200);
    const trace = await tracePromise;
    const card = plan!.card;
    const reference = referenceImage();
    setSession({
      cardId: id,
      title: plan!.title,
      target,
      lightIntent: plan!.lightIntent,
      nextWindowText: plan!.spot && card ? windowText(plan!.spot, nextGoodWindow(plan!.spot, card, clock.now())) : null,
      shots: [...shots],
      mode,
      trace,
      reference,
    });
    setTimeout(() => {
      if (!disposed) location_hash(`#/review`);
    }, 900);
  }

  /**
   * 复盘对照用的参考图。编辑精选机位按机位卡渲染示意图：模拟器里用模拟的时刻，光线与照片一致；
   * 现场与就地练习用下一个好光线窗口，展示「这个机位该有的样子」。导入的机位直接用用户的参考照片。
   */
  function referenceImage(): SessionReference | null {
    const p = plan!;
    if (p.spot && p.card && p.spec) {
      const at = sim ? sim.timeMs : refTimeFor(p.spot, p.card);
      return { image: renderShot(p.spot, p.spec, at, 1200, { person: true }).toDataURL('image/jpeg', 0.86), kind: 'sketch' };
    }
    const imp = findImported(id);
    return imp ? { image: imp.image, kind: 'photo' } : null;
  }

  function captureLight(): LightRelation | null {
    if (!plan!.spot) return null;
    if (sim) {
      const sun = sunPosition(sim.timeMs, plan!.spot.center);
      return lightRelation(sun.azimuth, sun.elevation, sim.world.camera.heading);
    }
    if (!lastFused?.trusted) return null;
    const sun = sunPosition(clock.now(), plan!.spot.center);
    return lightRelation(sun.azimuth, sun.elevation, lastFused.heading);
  }

  shutter.addEventListener('click', () => {
    if (drill) void stopRecording('');
    else if (lastA && !capturing) void burst(lastA);
  });

  // 首次进入时说明这页怎么用
  if (mode === 'sim') show('跟着下方的指令操作；也可以打开「虚拟游客」看它自己照做', 3200);

  return () => {
    disposed = true;
    for (const c of cleanups) c();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  };
}

function location_hash(h: string) {
  window.location.hash = h;
}
