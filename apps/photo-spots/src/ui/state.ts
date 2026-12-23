// 页面之间传递的状态：刚拍完的一组照片（交给复盘页）、用户导入的参考图机位。
// 照片只在内存里；导入的机位存 sessionStorage，刷新页面不丢，关掉标签页即清除，不上传任何地方。
import type { Capture } from '../engine/review.ts';
import type { LightIntent } from '../engine/light.ts';
import type { ShotTarget } from '../engine/guidance.ts';
import type { ReferenceAnalysis } from '../engine/reference.ts';
import type { Lens } from '../engine/camera.ts';
import type { TraceFile } from '../platform/trace-io.ts';
import type { Landmark } from '../engine/pose.ts';

export interface Shot extends Capture {
  image: string;
  /** 拍下这张时检测到的人体关键点（归一化到照片画面），复盘对照时画出实际姿势 */
  pose?: Landmark[] | null;
}

/** 复盘对照用的参考图：编辑精选机位是按机位卡渲染的示意图，导入的机位是用户自己的参考照片 */
export interface SessionReference {
  image: string;
  kind: 'sketch' | 'photo';
}

export interface Session {
  cardId: string;
  title: string;
  target: ShotTarget;
  lightIntent: LightIntent;
  nextWindowText: string | null;
  shots: Shot[];
  mode: string;
  /** 这一组连拍时正在进行的现场记录（连拍时自动结束），复盘页提供导出 */
  trace?: TraceFile | null;
  reference?: SessionReference | null;
}

export let lastSession: Session | null = null;
export function setSession(s: Session | null) {
  lastSession = s;
}

export interface ImportedCard {
  id: string;
  title: string;
  image: string;
  link: string | null;
  platform: string | null;
  lens: Lens;
  analysis: Omit<ReferenceAnalysis, 'sceneEdges'> & { sceneEdges: number[] };
  stand: { lat: number; lng: number } | null;
  /** 真机实测的定标照：拍下那一刻的罗盘读数；没有绝对朝向时 truthHeading 为 null */
  field?: { truthHeading: number | null; lead: number; /** 由地平线推算的仰角 − 重力测得的仰角；任一缺失时为 null */ pitchError: number | null };
}

const KEY = 'photo-spots.imported';

export function loadImported(): ImportedCard[] {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as ImportedCard[];
  } catch {
    return [];
  }
}

export function saveImported(card: ImportedCard): boolean {
  const list = [card, ...loadImported().filter((c) => c.id !== card.id)].slice(0, 6);
  try {
    sessionStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function findImported(id: string): ImportedCard | null {
  return loadImported().find((c) => c.id === id) ?? null;
}

/** 最近一张定标照 */
export const latestFieldRef = (): ImportedCard | null => loadImported().find((c) => c.field) ?? null;
