// 拍后复盘：从连拍里挑最好的一张，逐项对照机位卡，只给一条最值得改进的建议。
// 只给一条，是因为外行一次记不住五条意见；挑「失分最多」的那一项说透即可。
import type { Assessment, FactorKey, PhoneHeight, ShotTarget } from './guidance.ts';
import { FACTOR_LABEL, PHONE_HEIGHT_LABEL, PHONE_HEIGHT_M } from './guidance.ts';
import { POSE_LABEL } from './body.ts';
import type { LightIntent, LightRelation } from './light.ts';
import { INTENT_LABEL } from './light.ts';

export interface Capture {
  /** 拍摄时刻（UTC 毫秒） */
  at: number;
  assessment: Assessment;
  /** 方差拉普拉斯清晰度 */
  sharpness: number;
  /** 拍摄时的光线关系；无法判断（没有朝向或太阳已落）时为 null */
  light: LightRelation | null;
}

export type Status = 'good' | 'fair' | 'poor' | 'na';

export interface ReviewItem {
  key: FactorKey | 'light' | 'sharp';
  label: string;
  status: Status;
  detail: string;
}

export interface Review {
  best: number;
  /** 0~100 */
  score: number;
  items: ReviewItem[];
  /** 唯一的改进建议 */
  tip: string;
  summary: string;
}

const statusOf = (score: number): Status => (score >= 0.9 ? 'good' : score >= 0.6 ? 'fair' : 'poor');

/**
 * 选片：综合引导总分与清晰度。清晰度按这一组里的最大值归一化——
 * 同一组连拍的场景一样，相对清晰度足以区分手抖糊掉的那张。
 */
export function pickBest(captures: Capture[]): number {
  if (!captures.length) return -1;
  const maxSharp = Math.max(...captures.map((c) => c.sharpness), 1e-9);
  let best = 0;
  let bestScore = -Infinity;
  captures.forEach((c, i) => {
    const s = c.assessment.total * 0.7 + (c.sharpness / maxSharp) * 0.3;
    if (s > bestScore) {
      bestScore = s;
      best = i;
    }
  });
  return best;
}

export interface ReviewContext {
  target: ShotTarget;
  lightIntent: LightIntent;
  /** 下一次合适的拍摄时间窗文案，如「今天 17:42–18:20」，用于光线建议 */
  nextWindowText: string | null;
}

export function reviewShot(captures: Capture[], ctx: ReviewContext): Review | null {
  const best = pickBest(captures);
  if (best < 0) return null;
  const cap = captures[best];
  const a = cap.assessment;
  const items: ReviewItem[] = [];

  for (const f of a.factors) {
    if (f.key === 'orientation' || f.key === 'arrive' || f.key === 'subject') continue;
    items.push({ key: f.key, label: FACTOR_LABEL[f.key], status: f.available ? statusOf(f.score) : 'na', detail: f.detail });
  }

  const lightMatches =
    ctx.lightIntent === 'any' ||
    cap.light === null ||
    (ctx.lightIntent === 'silhouette' ? cap.light === 'back' : cap.light === ctx.lightIntent);
  const relationLabel: Record<LightRelation, string> = { front: '顺光', side: '侧光', back: '逆光', none: '无直射光' };
  items.push({
    key: 'light',
    label: '光线',
    status: cap.light === null ? 'na' : lightMatches ? 'good' : 'fair',
    detail: cap.light === null ? '无法判断' : `${relationLabel[cap.light]}（推荐${INTENT_LABEL[ctx.lightIntent]}）`,
  });

  const maxSharp = Math.max(...captures.map((c) => c.sharpness));
  const relSharp = maxSharp > 0 ? cap.sharpness / maxSharp : 1;
  // 绝对清晰度阈值以 160 像素宽的缩略图计；真机需要按实际分辨率复核
  const blurry = cap.sharpness < 60;
  items.push({
    key: 'sharp',
    label: '清晰度',
    status: blurry ? 'poor' : relSharp >= 0.85 ? 'good' : 'fair',
    detail: blurry ? '有些模糊' : '清晰',
  });

  const score = Math.round(a.total * 100);
  const tip = pickTip(cap, ctx, blurry, lightMatches);
  const good = items.filter((i) => i.status === 'good').map((i) => i.label);
  const weak = items.filter((i) => i.status === 'poor' || i.status === 'fair').map((i) => i.label);
  const summary =
    weak.length === 0
      ? `${score} 分：各项都到位了`
      : `${score} 分：${good.slice(0, 3).join('、') || '多数项目'}到位，${weak.slice(0, 2).join('、')}还能更好`;
  return { best, score, items, tip, summary };
}

function pickTip(cap: Capture, ctx: ReviewContext, blurry: boolean, lightMatches: boolean): string {
  if (blurry) return '照片有点糊：双手握稳手机，手肘贴住身体，按下快门时屏住呼吸；或者让自动连拍帮你挑最清楚的一张。';
  const a = cap.assessment;
  const factor = (k: FactorKey) => a.factors.find((f) => f.key === k);
  // 按因果顺序挑第一项没做好的，而不是挑得分最低的：站着拍蹲拍机位时，「人物偏大」得分最低，
  // 但根因是手机太高（镜头升高后近处的人显得更大），建议应该说根因。顺序与引导时的指令顺序一致
  const order: FactorKey[] = ['aim', 'height', 'size', 'place', 'level', 'pose'];
  let worst: { key: FactorKey; score: number } | null = null;
  for (const k of order) {
    const f = factor(k);
    if (f && f.available && f.score < 0.9) {
      worst = { key: k, score: f.score };
      break;
    }
  }
  if (!worst) {
    if (!lightMatches && ctx.nextWindowText) {
      return `构图已经到位。这张的光线不是推荐的${INTENT_LABEL[ctx.lightIntent]}，${ctx.nextWindowText}再来，效果会更接近参考图。`;
    }
    return '这张已经很接近参考机位了。可以换一个姿势再拍一组，或者试试同一机位的其他时间段。';
  }
  const t = ctx.target;
  switch (worst.key) {
    case 'aim':
      return '取景方向还有偏差：先让画面上的参考轮廓和实景重合，再让人物就位，最后才按快门。';
    case 'height': {
      const goal = PHONE_HEIGHT_M[t.phoneHeight];
      const lower = (a.cameraHeight ?? goal) > goal;
      return `手机高度是这张照片的关键：下次${lower ? '再放低' : '再举高'}一些，做到「${PHONE_HEIGHT_LABEL[t.phoneHeight]}」。${heightReason(t.phoneHeight)}`;
    }
    case 'size':
      return (a.subject?.height ?? 0) > (t.subject ? t.subject.bottom - t.subject.top : 0)
        ? '人物在画面里偏大：让 TA 往后退一步，身后的风景就能露出更多。'
        : '人物在画面里偏小：让 TA 往前走一步，人和景的主次会更清楚。';
    case 'place':
      return '人物位置还可以更准：让 TA 站到虚线人形上，人和景物分别落在两条三分线附近，画面更平衡。';
    case 'level':
      return '画面有点歪：按快门前看一眼屏幕上的水平线，变成金色再拍。';
    case 'pose':
      return `姿势再做到位一些：「${t.subject?.poseName ? POSE_LABEL[t.subject.poseName] : '参考姿势'}」，对照屏幕上的虚线人形调整手臂和腿。`;
    default:
      return '对照机位卡再拍一组。';
  }
}

function heightReason(h: PhoneHeight): string {
  switch (h) {
    case 'squat':
      return '镜头越低，腿在画面里越长。';
    case 'overhead':
      return '举高俯拍能让脸显小、背景更干净。';
    default:
      return '镜头和人物的高度关系决定了身材比例。';
  }
}
