// 景点的示意场景描述：渲染器只认这份数据，换一个景点不需要改绘制代码。
// 坐标统一为以观景点为原点的东-北-天（米）；z = 0 是观景点脚下的地面，水面在 z = -elevation。
import type { LatLng } from '../engine/geo.ts';
import { destination, toLocalEN } from '../engine/geo.ts';

export type BuildingKind = 'box' | 'taper' | 'opener' | 'pagoda' | 'pyramid';

export type SceneObject =
  | { kind: BuildingKind; e: number; n: number; height: number; width: number; tone: number }
  /** 球体串联的电视塔（东方明珠式） */
  | { kind: 'pearl-tower'; e: number; n: number; height: number }
  /** 切角方锥体 + 天线（世贸一号楼式）：四个立面由三角形切面组成 */
  | { kind: 'spire'; e: number; n: number; height: number; width: number; antenna: number }
  /** 悬索桥：两座主塔、主缆、吊索与桥面；style 决定主塔造型 */
  | {
      kind: 'suspension-bridge';
      a: { e: number; n: number };
      b: { e: number; n: number };
      towerHeight: number;
      deckHeight: number;
      width: number;
      sideSpan: number;
      style: 'gothic' | 'deco';
      color: string;
      cableColor: string;
    };

export interface SkylineGroup {
  seed: number;
  count: number;
  bearing: [number, number];
  dist: [number, number];
  height: [number, number];
  /** 高度分布的偏斜：越大越多矮楼、少数高楼 */
  skew?: number;
}

export interface HillRange {
  seed: number;
  bearing: [number, number];
  dist: number;
  /** 山脊离水面的最高高度（米） */
  height: number;
  tone: 'green' | 'gold' | 'blue';
}

export interface SceneSpec {
  /** 近景朝向：地面、栏杆、岸线按这个方位摆放 */
  facing: number;
  /** 观景点地面离水面的高度（米） */
  elevation: number;
  ground: { edge: number; surface: 'stone' | 'gravel' };
  railing: { forward: number; height: number; style: 'steel' | 'wood' } | null;
  /** 对岸：从水边多远开始是陆地；null 表示水面一直延伸到天边（海峡、海湾） */
  farShore: number | null;
  skyline: SkylineGroup[];
  hills: HillRange[];
  landmarks: SceneObject[];
  /** 大气能见度（米）：远处物体按距离向天空色褪去 */
  visibility: number;
}

/** 方位角 + 距离 → 本地坐标 */
export function polar(bearing: number, dist: number): { e: number; n: number } {
  const r = (bearing * Math.PI) / 180;
  return { e: Math.sin(r) * dist, n: Math.cos(r) * dist };
}

/** 经纬度 → 以 origin 为原点的本地坐标 */
export function localOf(origin: LatLng, p: LatLng): { e: number; n: number } {
  return toLocalEN(origin, p);
}

export { destination };
