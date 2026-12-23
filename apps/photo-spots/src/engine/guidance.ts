// 取景引导：把「机位卡的目标」和「此刻的观测」比较，给出各分项得分、总分和唯一一条下一步指令。
// 设计原则：
// 1. 一次只说一件事。外行同时看到「右转、抬头、摆正」会手足无措，所以按固定优先级挑最该先做的那一条。
// 2. 指令带具体的量：「往你右手边挪约 40 厘米」比「往右一点」更容易照做；距离由人物在画面中的大小反推。
// 3. 每条指令同时给出结构化动作（action），模拟器里的虚拟游客照着动作执行，用来验证引导能否闭环收敛。
import { DEG, RAD, angleDiff, clamp } from './angles.ts';
import type { AlignResult } from './align.ts';
import type { FrameOrientation, Lens } from './camera.ts';
import { LENS_LONG_FOV, focalY, horizonYAtCenter } from './camera.ts';
import type { PoseName } from './body.ts';
import { POSE_LABEL } from './body.ts';
import type { Attitude } from './orientation.ts';
import type { Landmark, SubjectMetrics } from './pose.ts';
import { limbName, poseSimilarity, subjectMetrics } from './pose.ts';

export type PhoneHeight = 'squat' | 'waist' | 'chest' | 'overhead';

/** 各档手机高度对应的离地高度（米），按 1.65 米身高的成年人估算 */
export const PHONE_HEIGHT_M: Record<PhoneHeight, number> = { squat: 0.5, waist: 1.0, chest: 1.3, overhead: 1.85 };
export const PHONE_HEIGHT_LABEL: Record<PhoneHeight, string> = {
  squat: '蹲下，手机齐膝',
  waist: '手机齐腰',
  chest: '手机齐胸',
  overhead: '手机举过头顶',
};
/** 推算镜头高度时假设的人物身高（米）：只影响「手机举多高」的换算，不影响站位与构图 */
export const SUBJECT_HEIGHT_M = 1.65;

export interface ShotTarget {
  heading: number;
  /**
   * 参考图没有朝向信息（用户导入的照片）：heading 只是占位的 0，不能与罗盘读数相减。
   * 必须等画面与参考轮廓对上、算出「罗盘读数与参考方向的差」以后，方向才有意义。缺省表示朝向是真实的。
   */
  headingUnknown?: true;
  /**
   * 罗盘不可信、方向还没确定时，靠什么确定。缺省为比对参考轮廓。
   * - landmark：没有轮廓可比，但知道地标方位：请用户对准地标校准罗盘（需要陀螺仪）；
   * - photo：什么都比不了，只能由用户对照参考图判断，因此不自动连拍。
   */
  aimCue?: { kind: 'landmark'; name: string } | { kind: 'photo' };
  pitch: number;
  /** 参考图里找不到地平线，俯仰无从换算：pitch 只是占位的 0，同样要等画面对齐后才有意义 */
  pitchUnknown?: true;
  orientation: FrameOrientation;
  lens: Lens;
  phoneHeight: PhoneHeight;
  subject: {
    cx: number;
    top: number;
    bottom: number;
    /** 参考姿势的关键点（已放到目标位置），null 表示不比较姿势 */
    pose: Landmark[] | null;
    poseName: PoseName | null;
  } | null;
  /** 参考图中地平线的 y（无横滚时），用于画面对齐时推算实时地平线 */
  horizonY: number | null;
  tolerance: Tolerance;
}

export interface Tolerance {
  heading: number;
  pitch: number;
  roll: number;
  /** 人物中线的横向偏差（画面宽度的比例） */
  position: number;
  /** 人物大小的相对偏差 */
  size: number;
  /** 镜头高度偏差（米） */
  height: number;
  /** 姿势相似度下限 */
  pose: number;
}

export const DEFAULT_TOLERANCE: Tolerance = {
  heading: 3,
  pitch: 3,
  roll: 2,
  position: 0.05,
  size: 0.1,
  height: 0.25,
  pose: 0.82,
};

export interface Observation {
  /** 镜头姿态；null 表示没有传感器（桌面浏览器、拒绝授权） */
  attitude: Attitude | null;
  /** 罗盘朝向是否可信（已校准或系统给出绝对朝向）；不可信时朝向只用画面对齐 */
  headingTrusted: boolean;
  /** 实时画面宽高比 w/h */
  frameAspect: number;
  /** 实时画面长边视场角；未知时按机位卡的镜头典型值 */
  longFov?: number;
  pose: Landmark[] | null;
  align: AlignResult | null;
  /** 现场模式下与机位的距离；演示/模拟模式为 null */
  toStand: { meters: number; bearing: number; accuracy: number; radius: number } | null;
  /**
   * 就地练习：人不在景点，背景本来就和参考不同，不要求取景方向对上参考；
   * 有传感器时仍检查俯仰（低角度仰拍这类角度练的就是它），没有传感器时方向一项不参与评估。
   */
  practice?: boolean;
}

export type FactorKey = 'orientation' | 'arrive' | 'aim' | 'level' | 'subject' | 'place' | 'size' | 'height' | 'pose';

export const FACTOR_LABEL: Record<FactorKey, string> = {
  orientation: '横竖',
  arrive: '站位',
  aim: '取景方向',
  level: '水平',
  subject: '人物入画',
  place: '人物位置',
  size: '人物大小',
  height: '手机高度',
  pose: '姿势',
};

export interface Factor {
  key: FactorKey;
  /** 0~1 */
  score: number;
  ok: boolean;
  /** 当前观测能否评估这一项（例如没有传感器时无法判断水平） */
  available: boolean;
  /** 偏差的数值描述，复盘页展示用 */
  detail: string;
}

export type ActionKind =
  | 'orientation'
  | 'walk'
  | 'turn'
  | 'tilt'
  | 'roll'
  | 'find-subject'
  | 'move-subject'
  | 'subject-distance'
  | 'height'
  | 'pose'
  | 'hold';

export interface Action {
  kind: ActionKind;
  /**
   * 带符号的量：turn 度（正=向右）、tilt 度（正=抬头）、roll 度（正=顺时针转手机）、
   * walk 米、move-subject 米（正=往拍摄者右手边）、subject-distance 米（正=离镜头更远）、height 米（正=举高）
   */
  amount: number;
  /** walk 的方位角；pose 的目标姿势 */
  bearing?: number;
  pose?: PoseName;
}

export interface Instruction {
  /** 稳定标识：同一类指令方向不变时 key 不变，用于防抖与语音去重 */
  key: string;
  factor: FactorKey | 'ready';
  text: string;
  detail: string;
  /** 语音播报用的短句 */
  speech: string;
  /** 0~1，界面上箭头的长短 */
  magnitude: number;
  action: Action;
}

export type Stage = 'arrive' | 'frame' | 'subject' | 'ready';

export interface Assessment {
  factors: Factor[];
  total: number;
  stage: Stage;
  ready: boolean;
  instruction: Instruction;
  /** 此刻所有仍需执行的指令（按优先级），instruction 是其中第一条；全部达标时为空 */
  pending: Instruction[];
  subject: SubjectMetrics | null;
  /** 实时画面中的地平线 y（无横滚时），无法判断时为 null */
  horizonY: number | null;
  /** 手机横滚（度），没有传感器时为 null；复盘对照时据此把实测地平线画成照片里的倾斜角度 */
  roll: number | null;
  /** 由地平线穿过人物的位置推算的镜头离地高度（米） */
  cameraHeight: number | null;
  /** 朝向、俯仰误差（度，目标 - 当前），无法判断时为 null */
  aimError: { heading: number; pitch: number; source: 'align' | 'sensor' } | null;
}

const WEIGHTS: Record<FactorKey, number> = {
  orientation: 0,
  arrive: 0,
  aim: 0.36,
  level: 0.14,
  subject: 0,
  place: 0.16,
  size: 0.12,
  height: 0.12,
  pose: 0.1,
};

/** 误差在容差内满分，超出后线性下降，到 4 倍容差时为 0 */
const factorScore = (err: number, tol: number) => clamp(1 - (Math.abs(err) - tol) / (3 * tol), 0, 1);

/** 对齐结果可信的置信度下限 */
export const ALIGN_MIN_CONFIDENCE = 0.35;

const r1 = (v: number) => Math.round(Math.abs(v));
const cm = (m: number) => (Math.abs(m) >= 1 ? `${Math.abs(m).toFixed(1)} 米` : `${Math.max(10, Math.round(Math.abs(m) * 10) * 10)} 厘米`);

export function assess(target: ShotTarget, obs: Observation): Assessment {
  const tol = target.tolerance;
  const aspect = obs.frameAspect;
  const longFov = obs.longFov ?? LENS_LONG_FOV[target.lens];
  const f = focalY({ aspect, longFov });
  const factors = new Map<FactorKey, Factor>();
  const put = (key: FactorKey, score: number, ok: boolean, available: boolean, detail: string) =>
    factors.set(key, { key, score, ok, available, detail });

  // —— 横竖 ——
  const isPortrait = aspect < 1;
  const orientationOk = (target.orientation === 'portrait') === isPortrait;
  put('orientation', orientationOk ? 1 : 0, orientationOk, true, isPortrait ? '竖拍' : '横拍');

  // —— 站位 ——
  if (obs.toStand) {
    const { meters, radius } = obs.toStand;
    const ok = meters <= radius;
    put('arrive', ok ? 1 : clamp(1 - (meters - radius) / 50, 0, 1), ok, true, `距机位 ${Math.round(meters)} 米`);
  } else {
    put('arrive', 1, true, false, '未定位');
  }

  // —— 取景方向：画面对齐优先，其次可信的罗盘 + 陀螺仪 ——
  let aimError: Assessment['aimError'] = null;
  const align = !obs.practice && obs.align && obs.align.confidence >= ALIGN_MIN_CONFIDENCE ? obs.align : null;
  if (obs.practice) {
    if (obs.attitude && !target.pitchUnknown) aimError = { heading: 0, pitch: target.pitch - obs.attitude.pitch, source: 'sensor' };
  } else if (align) {
    // 参考内容偏右（dx>0）说明镜头偏左了，要向右转；偏下（dy>0）说明镜头抬得太高，要低头
    aimError = {
      heading: Math.atan((align.dx * aspect) / f) * RAD,
      pitch: -Math.atan(align.dy / f) * RAD,
      source: 'align',
    };
  } else if (obs.attitude && obs.headingTrusted) {
    aimError = {
      heading: angleDiff(target.heading, obs.attitude.heading),
      pitch: target.pitch - obs.attitude.pitch,
      source: 'sensor',
    };
  }
  if (aimError) {
    const s = Math.min(factorScore(aimError.heading, tol.heading), factorScore(aimError.pitch, tol.pitch));
    const ok = Math.abs(aimError.heading) <= tol.heading && Math.abs(aimError.pitch) <= tol.pitch;
    put('aim', s, ok, true, obs.practice ? `练习俯仰：差 ${r1(aimError.pitch)}°` : `左右差 ${r1(aimError.heading)}°，上下差 ${r1(aimError.pitch)}°`);
  } else {
    put('aim', 0, false, false, obs.practice ? '就地练习不比对方向' : '无法判断');
  }

  // —— 水平 ——
  if (obs.attitude) {
    const roll = obs.attitude.roll;
    put('level', factorScore(roll, tol.roll), Math.abs(roll) <= tol.roll, true, `歪 ${r1(roll)}°`);
  } else {
    put('level', 0, false, false, '无传感器');
  }

  // —— 地平线：优先用参考图的地平线 + 对齐偏移，其次用俯仰角换算 ——
  let horizonY: number | null = null;
  if (align && target.horizonY !== null) horizonY = 0.5 + align.scale * (target.horizonY - 0.5) + align.dy;
  else if (obs.attitude) horizonY = horizonYAtCenter({ pitch: obs.attitude.pitch, aspect, longFov });

  // —— 人物 ——
  const subject = target.subject ? subjectMetrics(obs.pose, aspect) : null;
  let cameraHeight: number | null = null;
  if (target.subject) {
    const t = target.subject;
    put('subject', subject ? 1 : 0, !!subject, true, subject ? '已识别' : '未识别到人物');
    if (subject) {
      const dx = subject.cx - t.cx;
      put('place', factorScore(dx, tol.position), Math.abs(dx) <= tol.position, true,
        `${dx > 0 ? '偏右' : '偏左'} ${Math.round(Math.abs(dx) * 100)}%`);
      const want = t.bottom - t.top;
      const ratio = subject.height / want;
      const sizeErr = ratio - 1;
      put('size', factorScore(sizeErr, tol.size), Math.abs(sizeErr) <= tol.size, true,
        `${sizeErr > 0 ? '偏大' : '偏小'} ${Math.round(Math.abs(sizeErr) * 100)}%`);
      // 地平线位置等价于俯仰角：horizonY = 0.5 + tan(p)·f
      const h = horizonY !== null && subject.height > 0.05
        ? estimateCameraHeight(subject.feetBottom, subject.headTop, Math.atan((horizonY - 0.5) / f) * RAD, f)
        : null;
      if (h !== null) {
        cameraHeight = h;
        const hErr = cameraHeight - PHONE_HEIGHT_M[target.phoneHeight];
        put('height', factorScore(hErr, tol.height), Math.abs(hErr) <= tol.height, true, `约 ${cameraHeight.toFixed(1)} 米`);
      } else {
        put('height', 0, false, false, '无法判断');
      }
      if (t.pose) {
        const sim = poseSimilarity(obs.pose!, t.pose, aspect);
        put('pose', sim.score, sim.score >= tol.pose, true, `相似度 ${Math.round(sim.score * 100)}%`);
      } else {
        put('pose', 1, true, false, '不限姿势');
      }
    } else {
      for (const k of ['place', 'size', 'height', 'pose'] as const) put(k, 0, false, true, '未识别到人物');
    }
  }

  // —— 总分：只计入能评估的分项，权重重新归一化 ——
  let wsum = 0;
  let total = 0;
  for (const fct of factors.values()) {
    // 现场必须对准方向：还没确定时按 0 分计入，否则手机端平就会显示 100 分。练习与只能靠人眼判断方向时不计
    const undecided = fct.key === 'aim' && !obs.practice && !aimByEye(target, obs);
    if ((!fct.available && !undecided) || !WEIGHTS[fct.key]) continue;
    wsum += WEIGHTS[fct.key];
    total += WEIGHTS[fct.key] * fct.score;
  }
  total = wsum ? total / wsum : 0;
  // 横竖错误或没到机位时，其他分项再好也拍不出参考效果
  if (!orientationOk) total *= 0.5;
  if (obs.toStand && !factors.get('arrive')!.ok) total *= 0.6;

  const get = (k: FactorKey) => factors.get(k);
  const essentialOk =
    orientationOk &&
    get('arrive')!.ok &&
    // 练习时没有传感器就无从判断方向，也不该因此永远拍不了；现场则必须对上
    (get('aim')!.available ? get('aim')!.ok : !!obs.practice) &&
    (!get('level')!.available || get('level')!.ok) &&
    (!target.subject || (['subject', 'place', 'size', 'pose'] as const).every((k) => get(k)!.ok)) &&
    (!get('height')?.available || get('height')!.ok);
  const ready = essentialOk && total >= 0.85;

  const pending = collectInstructions(target, obs, factors, aimError, subject, cameraHeight, aspect, f);
  const instruction = pending[0] ?? holdInstruction(ready);
  const stage: Stage = ready
    ? 'ready'
    : instruction.factor === 'arrive'
      ? 'arrive'
      : ['orientation', 'aim', 'level'].includes(instruction.factor)
        ? 'frame'
        : 'subject';

  return {
    factors: [...factors.values()],
    total,
    stage,
    ready,
    instruction,
    pending,
    subject,
    horizonY,
    roll: obs.attitude ? obs.attitude.roll : null,
    cameraHeight,
    aimError,
  };
}

function holdInstruction(ready: boolean): Instruction {
  return {
    key: ready ? 'hold' : 'almost',
    factor: 'ready',
    text: ready ? '别动，马上拍' : '差一点点，稳住手机',
    detail: ready ? '对齐后会自动连拍' : '各项都在范围内，等画面稳定',
    speech: ready ? '别动' : '稳住',
    magnitude: 0,
    action: { kind: 'hold', amount: 0 },
  };
}

/** 方向无从自动判断、只能由用户对照参考图：没有轮廓可比，又没有可以用地标校准的陀螺仪 */
function aimByEye(target: ShotTarget, obs: Observation): boolean {
  return !!target.aimCue && !(target.aimCue.kind === 'landmark' && obs.attitude);
}

/**
 * 按优先级列出此刻所有仍需执行的「原子指令」（每条只调整一个量），第一条就是要显示的指令。
 * 返回完整清单而不只是第一条，是为了让会话判断「屏幕上那条旧指令是否已经过时」：
 * 不在清单里了就立刻撤下，否则用户会照着过时的提示继续转，转过头后又被要求转回来。
 */
function collectInstructions(
  target: ShotTarget,
  obs: Observation,
  factors: Map<FactorKey, Factor>,
  aimError: Assessment['aimError'],
  subject: SubjectMetrics | null,
  cameraHeight: number | null,
  aspect: number,
  f: number,
): Instruction[] {
  const tol = target.tolerance;
  const get = (k: FactorKey) => factors.get(k)!;
  const out: Instruction[] = [];

  if (!get('orientation').ok) {
    const want = target.orientation === 'portrait' ? '竖' : '横';
    out.push({
      key: 'orientation',
      factor: 'orientation',
      text: `把手机${want}过来`,
      detail: `这张是${want}拍构图`,
      speech: `手机${want}过来`,
      magnitude: 1,
      action: { kind: 'orientation', amount: 0 },
    });
  }

  if (obs.toStand && !get('arrive').ok) {
    const { meters, bearing } = obs.toStand;
    const dir = compass8(bearing);
    out.push({
      key: `walk-${dir}`,
      factor: 'arrive',
      text: `向${dir}走 ${Math.round(meters)} 米`,
      detail: '走到机位卡标注的站位点',
      speech: `向${dir}走${Math.round(meters)}米`,
      magnitude: clamp(meters / 100, 0.2, 1),
      action: { kind: 'walk', amount: meters, bearing },
    });
  }

  // 取景方向拆成左右、上下两条；偏得多的（按各自容差归一化）排在前面
  const aim = aimError ? aimInstructions(aimError, tol) : [];
  // 大幅偏离时先粗对准，再摆正，再精对准：歪着的画面里很难判断左右
  const coarse = !!aimError && (Math.abs(aimError.heading) > tol.heading * 3 || Math.abs(aimError.pitch) > tol.pitch * 3);
  if (coarse) out.push(...aim);
  // 没有轮廓可比时不能再提示「贴合参考轮廓」：用户照做也永远对不上。没有陀螺仪时地标校准也无从谈起
  const byEye = !aimError && !obs.practice && aimByEye(target, obs);
  if (!aimError && !obs.practice && !byEye) {
    const landmark = target.aimCue?.kind === 'landmark' ? target.aimCue.name : null;
    out.push(
      landmark
        ? {
            key: 'aim-calibrate',
            factor: 'aim',
            text: `把画面中心对准${landmark}，再点下方「以此为准」`,
            detail: '手机没有给出可靠的朝向，用地标校准一次即可',
            speech: `对准${landmark}，点以此为准`,
            magnitude: 0.5,
            action: { kind: 'turn', amount: 0 },
          }
        : {
            key: 'aim-search',
            factor: 'aim',
            text: '慢慢转动手机，让画面贴合参考轮廓',
            detail: obs.attitude ? (target.headingUnknown ? '参考图没有朝向信息：以画面比对为准' : '罗盘未校准：以画面比对为准') : '没有方向传感器：转动中比对画面，确认对上后锁定',
            speech: '慢慢转动，对上参考轮廓',
            magnitude: 0.5,
            action: { kind: 'turn', amount: 0 },
          },
    );
  }
  if (get('level').available && !get('level').ok) {
    const roll = obs.attitude!.roll;
    // 手机顺时针歪了（roll>0）就逆时针转回来
    out.push({
      key: roll > 0 ? 'roll-ccw' : 'roll-cw',
      factor: 'level',
      text: `手机${roll > 0 ? '逆时针' : '顺时针'}转一点，把画面摆正`,
      detail: `现在歪了 ${r1(roll)}°`,
      speech: '把手机摆正',
      magnitude: clamp(Math.abs(roll) / 15, 0.15, 1),
      action: { kind: 'roll', amount: -roll },
    });
  }
  if (!coarse) out.push(...aim);

  if (target.subject) {
    const t = target.subject;
    if (!subject) {
      out.push({
        key: 'find-subject',
        factor: 'subject',
        text: '请 TA 走进画面，站到虚线人形的位置',
        detail: '要能看到肩膀和腰',
        speech: '请人物走到虚线位置',
        magnitude: 0.6,
        action: { kind: 'find-subject', amount: 0 },
      });
      return out;
    }
    // 人物离镜头的距离：画面中人高 h（以画面高为 1）对应的距离 ≈ 焦距 × 真实身高 / h
    const distance = (f * SUBJECT_HEIGHT_M) / Math.max(0.05, subject.height);
    const placeInstruction = (): Instruction => {
      const dx = t.cx - subject.cx; // 正值：人物需要往画面右侧移
      const meters = (dx * aspect * distance) / f;
      const side = dx > 0 ? '右' : '左';
      return {
        key: `subject-${side}`,
        factor: 'place',
        text: `让 TA 往你的${side}手边挪约 ${cm(meters)}`,
        detail: '对齐画面上的虚线人形',
        speech: `请人物往${side}挪一点`,
        magnitude: clamp(Math.abs(dx) / 0.3, 0.15, 1),
        action: { kind: 'move-subject', amount: meters },
      };
    };
    // 顺序：手机高度 → 粗调左右 → 远近 → 细调左右。
    // 手机高度先调：蹲下会改变整个透视，人物的位置和大小都会跟着变。
    // 远近排在细调左右之前：画面中的横向位置 ≈ 横向偏移 / 距离，距离一变，左右位置也跟着变；
    // 但人离画面边缘很远时要先往中间挪，否则沿直线走近会走出画面。
    const placeCoarse = !get('place').ok && Math.abs(t.cx - subject.cx) > tol.position * 3;
    if (get('height').available && !get('height').ok && cameraHeight !== null) {
      const goal = PHONE_HEIGHT_M[target.phoneHeight];
      const lower = cameraHeight > goal;
      out.push({
        key: lower ? 'height-lower' : 'height-raise',
        factor: 'height',
        text: `手机${lower ? '放低' : '举高'}一些：${PHONE_HEIGHT_LABEL[target.phoneHeight]}`,
        detail: `现在约 ${cameraHeight.toFixed(1)} 米，目标约 ${goal.toFixed(1)} 米`,
        speech: lower ? '手机再放低一点' : '手机再举高一点',
        magnitude: clamp(Math.abs(cameraHeight - goal) / 1, 0.15, 1),
        action: { kind: 'height', amount: goal - cameraHeight },
      });
    }
    if (placeCoarse) out.push(placeInstruction());
    if (!get('size').ok) {
      const want = t.bottom - t.top;
      // 画面中的大小与距离成反比：想要的距离 = 当前距离 × 当前大小 / 目标大小
      const delta = distance * (subject.height / want) - distance;
      const farther = delta > 0;
      out.push({
        key: farther ? 'subject-back' : 'subject-forward',
        factor: 'size',
        text: farther ? `让 TA 往后退约 ${cm(delta)}` : `让 TA 往前走约 ${cm(delta)}`,
        detail: farther ? '人在画面里太大了' : '人在画面里太小了',
        speech: farther ? '请人物后退一点' : '请人物走近一点',
        magnitude: clamp(Math.abs(subject.height / want - 1) / 0.5, 0.15, 1),
        action: { kind: 'subject-distance', amount: delta },
      });
    }
    if (!get('place').ok && !placeCoarse) out.push(placeInstruction());
    if (get('pose').available && !get('pose').ok && t.pose) {
      const sim = poseSimilarity(obs.pose!, t.pose, aspect);
      const label = t.poseName ? POSE_LABEL[t.poseName] : '参考姿势';
      out.push({
        key: 'pose',
        factor: 'pose',
        text: `姿势：${label}`,
        detail: sim.worstLimb !== null ? `注意${limbName(sim.worstLimb)}，对照虚线人形` : '对照虚线人形',
        speech: label,
        magnitude: clamp(1 - sim.score, 0.15, 1),
        action: { kind: 'pose', amount: 0, pose: t.poseName ?? undefined },
      });
    }
  }
  // 其余能判断的都到位了，才轮到请用户确认方向
  if (byEye)
    out.push({
      key: 'aim-confirm',
      factor: 'aim',
      text: '对照参考图确认方向，满意就按快门',
      detail: '这里无法自动判断朝向，不会自动连拍',
      speech: '方向请对照参考图，满意就按快门',
      magnitude: 0,
      action: { kind: 'hold', amount: 0 },
    });
  return out;
}

function aimInstructions(err: NonNullable<Assessment['aimError']>, tol: Tolerance): Instruction[] {
  const list: { weight: number; ins: Instruction }[] = [];
  if (Math.abs(err.heading) > tol.heading) {
    const right = err.heading > 0;
    list.push({
      weight: Math.abs(err.heading) / tol.heading,
      ins: {
        key: right ? 'turn-right' : 'turn-left',
        factor: 'aim',
        text: `向${right ? '右' : '左'}转 ${r1(err.heading)}°`,
        detail: err.source === 'align' ? '按参考轮廓比对' : '按罗盘方向',
        speech: `向${right ? '右' : '左'}转`,
        magnitude: clamp(Math.abs(err.heading) / 40, 0.12, 1),
        action: { kind: 'turn', amount: err.heading },
      },
    });
  }
  if (Math.abs(err.pitch) > tol.pitch) {
    const up = err.pitch > 0;
    list.push({
      weight: Math.abs(err.pitch) / tol.pitch,
      ins: {
        key: up ? 'tilt-up' : 'tilt-down',
        factor: 'aim',
        text: up ? `镜头抬高 ${r1(err.pitch)}°` : `镜头压低 ${r1(err.pitch)}°`,
        detail: up ? '手机上沿往后仰' : '手机上沿往前倾',
        speech: up ? '镜头抬高一点' : '镜头压低一点',
        magnitude: clamp(Math.abs(err.pitch) / 30, 0.12, 1),
        action: { kind: 'tilt', amount: err.pitch },
      },
    });
  }
  return list.sort((a, b) => b.weight - a.weight).map((x) => x.ins);
}

function compass8(bearing: number): string {
  const names = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
  return names[Math.round((((bearing % 360) + 360) % 360) / 45) % 8];
}

/**
 * 由脚底、头顶在画面中的位置和镜头俯仰，精确解出镜头离地高度（米）。
 * 设人物竖直站在同一地面上、水平距离为 D，镜头高 h；某点仰角 e 与画面 y 的关系为 y = 0.5 - f·tan(e - p)。
 * 脚底：tan(eF) = -h/D；头顶：tan(eH) = (H-h)/D；两式相除消去 D，得 h = H·(-tan eF)/(tan eH - tan eF)。
 * 俯仰为 0 时退化为「地平线在人身上的比例 × 身高」。
 */
export function estimateCameraHeight(feetY: number, headY: number, pitchDeg: number, f: number, bodyHeight = SUBJECT_HEIGHT_M): number | null {
  const p = pitchDeg * DEG;
  const eF = p - Math.atan((feetY - 0.5) / f);
  const eH = p - Math.atan((headY - 0.5) / f);
  const denom = Math.tan(eH) - Math.tan(eF);
  if (!(denom > 1e-6) || eH >= Math.PI / 2 || eF <= -Math.PI / 2) return null;
  return (bodyHeight * -Math.tan(eF)) / denom;
}

// ———————————————— 引导会话：防抖、语音节流、自动连拍 ————————————————

export interface SessionEvent {
  type: 'instruction' | 'speak' | 'armed' | 'burst';
  instruction?: Instruction;
  text?: string;
}

export interface SessionOptions {
  /** 新指令需要持续多久才替换当前指令（毫秒） */
  switchDelay?: number;
  /** 两次语音播报的最小间隔 */
  speechGap?: number;
  /** 同一条指令重复播报的间隔 */
  repeatGap?: number;
  /** 达标后需要保持多久才触发连拍 */
  holdTime?: number;
  /** 连拍后冷却时间：避免同一个姿势连续触发多组 */
  cooldown?: number;
}

/**
 * 有状态的引导会话。为什么需要状态：传感器和人体检测每帧都有抖动，
 * 不防抖的话提示会在「向左」「向右」之间闪烁，语音也会念个不停。
 */
export class GuidanceSession {
  private shown: Instruction | null = null;
  private candidate: { key: string; since: number } | null = null;
  private lastSpeech = { at: -Infinity, key: '' };
  private readySince: number | null = null;
  private cooldownUntil = -Infinity;
  private readonly opt: Required<SessionOptions>;

  constructor(opts: SessionOptions = {}) {
    this.opt = { switchDelay: 350, speechGap: 2200, repeatGap: 6000, holdTime: 600, cooldown: 4000, ...opts };
  }

  /** 输入一帧评估结果，返回本帧应处理的事件 */
  update(a: Assessment, now: number): { instruction: Instruction; events: SessionEvent[] } {
    const events: SessionEvent[] = [];
    const next = a.instruction;
    // 屏幕上那条指令此刻是否仍然需要执行；仍需要时换成最新数值（「还差 12°」→「还差 5°」）
    const fresh = this.shown ? a.pending.find((i) => i.key === this.shown!.key) : undefined;
    if (!this.shown) {
      this.shown = next;
      events.push({ type: 'instruction', instruction: next });
    } else if (next.key === this.shown.key) {
      this.shown = next;
      this.candidate = null;
    } else {
      // 旧指令已经过时（目标达成，或转过头需要反向）就立即换掉；
      // 两条都仍然有效时才防抖，避免提示在「右转」和「抬头」之间闪烁
      const urgent = (next.factor === 'ready' && a.ready) || !fresh;
      if (!this.candidate || this.candidate.key !== next.key) this.candidate = { key: next.key, since: now };
      if (urgent || now - this.candidate.since >= this.opt.switchDelay) {
        this.shown = next;
        this.candidate = null;
        events.push({ type: 'instruction', instruction: next });
      } else {
        this.shown = fresh;
      }
    }

    const shown = this.shown;
    const sinceSpeech = now - this.lastSpeech.at;
    if (
      (shown.key !== this.lastSpeech.key && sinceSpeech >= this.opt.speechGap) ||
      (shown.key === this.lastSpeech.key && sinceSpeech >= this.opt.repeatGap && shown.factor !== 'ready')
    ) {
      this.lastSpeech = { at: now, key: shown.key };
      events.push({ type: 'speak', text: shown.speech });
    }

    if (a.ready && now >= this.cooldownUntil) {
      if (this.readySince === null) {
        this.readySince = now;
        events.push({ type: 'armed' });
      } else if (now - this.readySince >= this.opt.holdTime) {
        events.push({ type: 'burst' });
        this.readySince = null;
        this.cooldownUntil = now + this.opt.cooldown;
      }
    } else if (!a.ready) {
      this.readySince = null;
    }
    return { instruction: shown, events };
  }

  /**
   * 画面中断过（切到后台、摄像头被打断）：达标保持与待替换的指令都作废。
   * 不清掉的话，回来后的第一帧只要达标，就会按切走之前开始的计时立刻连拍——拍下的是一帧还没稳定的画面。
   */
  interrupt(): void {
    this.readySince = null;
    this.candidate = null;
  }

  /** 达标保持的进度 0~1，界面上快门圈用 */
  holdProgress(now: number): number {
    return this.readySince === null ? 0 : clamp((now - this.readySince) / this.opt.holdTime, 0, 1);
  }
}

/** 角度换算辅助：画面上的横向偏移（归一化）对应多少度 */
export function offsetToDegrees(dx: number, aspect: number, longFov: number): number {
  return Math.atan((dx * aspect) / focalY({ aspect, longFov })) * RAD;
}

