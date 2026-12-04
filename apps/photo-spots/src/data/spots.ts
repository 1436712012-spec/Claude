// 演示打卡点与机位卡。机位卡由编辑手工编写；画面上的目标人形、地平线、拍摄时间窗都由引擎根据参数推导。
// 坐标取自公开地图的近似值，现场使用前需实地复核站位点（景区 GPS 误差常有数米）。
import type { LatLng } from '../engine/geo.ts';
import { bearingDeg, destination } from '../engine/geo.ts';
import type { LightIntent, WindowKind } from '../engine/light.ts';
import type { ShotSpec } from '../engine/shot.ts';

export interface ShotCard {
  id: string;
  title: string;
  tagline: string;
  spec: ShotSpec;
  stand: { at: LatLng; radiusM: number; hint: string };
  light: { intent: LightIntent; windows: WindowKind[]; note: string };
  phone: { exposureEV: number; mode: string; tips: string[] };
  poseTips: string[];
  /** 为什么这样拍好看：给用户的一句话解释 */
  why: string;
  source: { kind: 'editorial' | 'imported'; label: string; link?: string };
}

export interface Spot {
  id: string;
  name: string;
  area: string;
  intro: string;
  center: LatLng;
  tzOffsetMin: number;
  /** 磁偏角（度，东偏为正），手机罗盘读数是磁北，需加上它换算到真北。数值为近似值，以官方地磁模型为准 */
  declination: number;
  landmark: { name: string; at: LatLng; heightM: number };
  cards: ShotCard[];
}

const STAND: LatLng = { lat: 31.2386, lng: 121.4903 };
const TOWER: LatLng = { lat: 31.2397, lng: 121.4997 };
/** 从站位点看塔的方位角：所有机位的朝向都以它为基准微调构图 */
export const TOWER_BEARING = bearingDeg(STAND, TOWER);

export const BUND: Spot = {
  id: 'bund',
  name: '外滩观景平台',
  area: '上海 · 黄浦江西岸',
  intro: '隔江正对陆家嘴天际线。下午到傍晚太阳在身后，对岸被照亮；清晨太阳从对岸楼群后升起，适合拍剪影。',
  center: STAND,
  tzOffsetMin: 480,
  declination: -6,
  landmark: { name: '东方明珠', at: TOWER, heightM: 468 },
  cards: [
    {
      id: 'skyline',
      title: '江风天际线',
      tagline: '人在左三分线，塔在右侧，傍晚顺光',
      spec: {
        heading: TOWER_BEARING + 6,
        pitch: 4,
        lens: 1,
        orientation: 'landscape',
        phoneHeight: 'chest',
        subject: { distance: 5, offset: -1.4, pose: 'stand' },
      },
      stand: { at: STAND, radiusM: 15, hint: '观景平台临江栏杆内侧，正对对岸电视塔' },
      light: { intent: 'front', windows: ['golden-pm'], note: '太阳在身后，对岸楼群和人脸都被暖光照亮' },
      phone: { exposureEV: 0, mode: '照片', tips: ['横拍', '点一下人物脸部对焦', '开启 HDR 保留天空层次'] },
      poseTips: ['身体微侧 30°，重心放在后脚', '手自然垂下或轻扶栏杆'],
      why: '人物和电视塔分别落在左右两条三分线上，画面左右平衡；镜头齐胸、稍微上仰，天际线不会被栏杆挡住。',
      source: { kind: 'editorial', label: '编辑精选' },
    },
    {
      id: 'long-legs',
      title: '大长腿 · 塔尖入画',
      tagline: '蹲在 TA 面前用 0.5x 仰拍，脚踩画面底边',
      spec: {
        heading: TOWER_BEARING + 22,
        pitch: 10,
        lens: 0.5,
        orientation: 'portrait',
        phoneHeight: 'squat',
        subject: { distance: 1.1, offset: 0.2, pose: 'stride' },
      },
      stand: { at: destination(STAND, 200, 12), radiusM: 15, hint: '平台南段，第二根灯柱旁' },
      light: { intent: 'any', windows: ['golden-pm', 'blue-pm'], note: '傍晚蓝调时刻对岸亮灯，天空还有颜色' },
      phone: { exposureEV: -0.3, mode: '照片（0.5x 超广角）', tips: ['竖拍', '切到 0.5x', '蹲下，手机齐膝', '让脚落在画面最下沿'] },
      poseTips: ['站在离镜头约一米的地方', '朝镜头迈一步，前脚脚尖朝向镜头', '后脚踮起，腿会显得更长'],
      why: '超广角越靠近画面边缘拉伸越强：镜头放低、上仰，让腿落在画面下半部的边缘区域，腿在画面里的占比会明显超过真实比例；塔尖同时进入画面左侧。',
      source: { kind: 'editorial', label: '编辑精选' },
    },
    {
      id: 'sunrise',
      title: '日出剪影',
      tagline: '2x 长焦压缩背景，人和塔都成剪影',
      spec: {
        heading: TOWER_BEARING,
        pitch: 3,
        lens: 2,
        orientation: 'landscape',
        phoneHeight: 'waist',
        subject: { distance: 14, offset: -2.2, pose: 'open-arms' },
      },
      stand: { at: destination(STAND, 0, 20), radiusM: 20, hint: '平台北段台阶上方，让同伴站到下方江边步道' },
      light: { intent: 'silhouette', windows: ['golden-am'], note: '太阳贴着对岸楼顶升起，逆光成剪影' },
      phone: { exposureEV: -1.7, mode: '照片（2x）', tips: ['横拍', '切到 2x', '点按天空亮处测光，再把曝光往下拉'] },
      poseTips: ['侧身张开双臂，手指张开', '轮廓要清楚：手臂不要贴着身体'],
      why: '长焦把远处的楼群「拉近」到人物身后；对着亮天空曝光，人和建筑只剩轮廓，干净有氛围。',
      source: { kind: 'editorial', label: '编辑精选' },
    },
  ],
};

export const SPOTS: Spot[] = [BUND];

export function findCard(cardId: string): { spot: Spot; card: ShotCard } | null {
  for (const spot of SPOTS) {
    const card = spot.cards.find((c) => c.id === cardId);
    if (card) return { spot, card };
  }
  return null;
}
