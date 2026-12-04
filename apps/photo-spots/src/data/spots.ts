// 演示打卡点与机位卡。机位卡由编辑手工编写；画面上的目标人形、地平线、拍摄时间窗都由引擎根据参数推导。
// 坐标取自公开地图的近似值，磁偏角为近似值（以 NOAA 等官方地磁模型为准），现场使用前需实地复核站位点。
import type { LatLng } from '../engine/geo.ts';
import { bearingDeg, destination, distanceM } from '../engine/geo.ts';
import type { LightIntent, WindowKind } from '../engine/light.ts';
import type { ShotSpec } from '../engine/shot.ts';
import type { SceneSpec } from './scene-spec.ts';
import { localOf, polar } from './scene-spec.ts';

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
  nameEn: string;
  area: string;
  intro: string;
  center: LatLng;
  /** IANA 时区名：夏令时由 Intl 换算 */
  timeZone: string;
  /** 磁偏角（度，东偏为正），手机罗盘读数是磁北，需加上它换算到真北。数值为近似值，以官方地磁模型为准 */
  declination: number;
  landmark: { name: string; at: LatLng; heightM: number };
  scene: SceneSpec;
  cards: ShotCard[];
}

// ———————————————— 纽约 · 布鲁克林大桥公园 ————————————————

const PIER1: LatLng = { lat: 40.7013, lng: -73.9978 };
const ONE_WTC: LatLng = { lat: 40.7127, lng: -74.0134 };
const BB_BROOKLYN_TOWER: LatLng = { lat: 40.7038, lng: -73.995 };
const BB_MANHATTAN_TOWER: LatLng = { lat: 40.7069, lng: -73.999 };
const WTC_BEARING = bearingDeg(PIER1, ONE_WTC);
const BB_TOWER_BEARING = bearingDeg(PIER1, BB_MANHATTAN_TOWER);

export const BROOKLYN: Spot = {
  id: 'brooklyn',
  name: '布鲁克林大桥公园',
  nameEn: 'Brooklyn Bridge Park · Pier 1',
  area: '纽约 · 东河东岸',
  intro: '隔东河正对曼哈顿下城，右手边是布鲁克林大桥。清晨太阳在身后，整片天际线被照亮；夏季傍晚太阳落在楼群后面，适合拍剪影。',
  center: PIER1,
  timeZone: 'America/New_York',
  declination: -13,
  landmark: { name: '世贸一号楼', at: ONE_WTC, heightM: 541 },
  scene: {
    facing: WTC_BEARING,
    elevation: 3,
    ground: { edge: 14, surface: 'stone' },
    railing: { forward: 14, height: 1.1, style: 'steel' },
    farShore: 520,
    skyline: [
      { seed: 1101, count: 95, bearing: [276, 350], dist: [600, 2400], height: [25, 230], skew: 2.4 },
      { seed: 1102, count: 9, bearing: [290, 335], dist: [900, 1900], height: [190, 300], skew: 1 },
    ],
    hills: [{ seed: 1103, bearing: [270, 345], dist: 9000, height: 70, tone: 'blue' }],
    landmarks: [
      { kind: 'spire', ...localOf(PIER1, ONE_WTC), height: 417, width: 61, antenna: 124 },
      { kind: 'box', ...polar(WTC_BEARING + 3.2, 2000), height: 329, width: 52, tone: 0.2 },
      {
        kind: 'suspension-bridge',
        a: localOf(PIER1, BB_BROOKLYN_TOWER),
        b: localOf(PIER1, BB_MANHATTAN_TOWER),
        towerHeight: 84,
        deckHeight: 41,
        width: 26,
        sideSpan: 286,
        style: 'gothic',
        color: '#b9a891',
        cableColor: '#4a4f57',
      },
    ],
    visibility: 9000,
  },
  cards: [
    {
      id: 'manhattan-morning',
      title: '曼哈顿晨光',
      tagline: '人在左三分线，世贸一号楼在右侧，清晨顺光',
      spec: {
        heading: WTC_BEARING + 6,
        pitch: 4,
        lens: 1,
        orientation: 'landscape',
        phoneHeight: 'chest',
        subject: { distance: 5, offset: -1.4, pose: 'stand' },
      },
      stand: { at: PIER1, radiusM: 15, hint: 'Pier 1 临河步道栏杆内侧，正对世贸一号楼' },
      light: { intent: 'front', windows: ['golden-am'], note: '太阳从身后升起，对岸玻璃幕墙一片金色' },
      phone: { exposureEV: 0, mode: '照片', tips: ['横拍', '点一下人物脸部对焦', '开启 HDR 保留天空层次'] },
      poseTips: ['身体微侧 30°，重心放在后脚', '手自然垂下或轻扶栏杆'],
      why: '人物和世贸一号楼分别落在左右两条三分线上；镜头齐胸、稍微上仰，天际线高出栏杆，不会被横杆切断。',
      source: { kind: 'editorial', label: '编辑精选' },
    },
    {
      id: 'bridge-legs',
      title: '大长腿 · 大桥塔楼',
      tagline: '蹲在 TA 面前用 0.5x 仰拍，大桥在身后延伸',
      spec: {
        heading: BB_TOWER_BEARING - 12,
        pitch: 10,
        lens: 0.5,
        orientation: 'portrait',
        phoneHeight: 'squat',
        subject: { distance: 1.1, offset: 0.2, pose: 'stride' },
      },
      stand: { at: destination(PIER1, 20, 30), radiusM: 15, hint: 'Pier 1 北端草坪边，大桥在右前方' },
      light: { intent: 'any', windows: ['golden-pm', 'blue-pm'], note: '傍晚蓝调时刻大桥亮灯，天空还有颜色' },
      phone: { exposureEV: -0.3, mode: '照片（0.5x 超广角）', tips: ['竖拍', '切到 0.5x', '蹲下，手机齐膝', '让脚落在画面最下沿'] },
      poseTips: ['站在离镜头约一米的地方', '朝镜头迈一步，前脚脚尖朝向镜头', '后脚踮起，腿会显得更长'],
      why: '超广角越靠近画面边缘拉伸越强：镜头放低、上仰，让腿落在画面下半部的边缘区域，腿在画面里的占比明显超过真实比例；桥塔同时进入画面上方。',
      source: { kind: 'editorial', label: '编辑精选' },
    },
    {
      id: 'sunset-silhouette',
      title: '天际线日落剪影',
      tagline: '2x 长焦压缩，人和楼群一起成剪影',
      spec: {
        heading: WTC_BEARING - 8,
        pitch: 3,
        lens: 2,
        orientation: 'landscape',
        phoneHeight: 'waist',
        subject: { distance: 14, offset: -2.2, pose: 'open-arms' },
      },
      stand: { at: destination(PIER1, 200, 40), radiusM: 20, hint: 'Pier 1 南侧台阶上方，同伴站到下方水边' },
      light: { intent: 'silhouette', windows: ['golden-pm'], note: '春夏太阳落在曼哈顿楼群后方，逆光成剪影；冬季日落偏南，不在这个方向' },
      phone: { exposureEV: -1.7, mode: '照片（2x）', tips: ['横拍', '切到 2x', '点按天空亮处测光，再把曝光往下拉'] },
      poseTips: ['侧身张开双臂，手指张开', '轮廓要清楚：手臂不要贴着身体'],
      why: '长焦把远处的楼群「拉近」到人物身后；对着亮天空曝光，人和建筑只剩轮廓，干净有氛围。',
      source: { kind: 'editorial', label: '编辑精选' },
    },
  ],
};

// ———————————————— 旧金山 · 金门大桥 Battery Spencer ————————————————

const SPENCER: LatLng = { lat: 37.8293, lng: -122.4826 };
const GG_NORTH_TOWER: LatLng = { lat: 37.8256, lng: -122.4789 };
const GG_SOUTH_TOWER: LatLng = { lat: 37.8141, lng: -122.4776 };
const GG_BEARING = bearingDeg(SPENCER, GG_NORTH_TOWER);

export const GOLDEN_GATE: Spot = {
  id: 'golden-gate',
  name: '金门大桥 · 斯潘塞炮台',
  nameEn: 'Golden Gate Bridge · Battery Spencer',
  area: '旧金山 · 马林岬角',
  intro: '海峡北岸的山顶观景台，比桥面还高，能俯看北塔和整座桥，远处是旧金山市区。傍晚低角度阳光把桥照成暖橙色；冬季日出时太阳从城市后方升起。',
  center: SPENCER,
  timeZone: 'America/Los_Angeles',
  declination: 13,
  landmark: { name: '金门大桥北塔', at: GG_NORTH_TOWER, heightM: 227 },
  scene: {
    facing: GG_BEARING,
    elevation: 95,
    // 观景台边缘很近：再往前就是陡坡，站在栏杆边能看到下方的海峡
    ground: { edge: 10, surface: 'gravel' },
    railing: { forward: 9.5, height: 1.0, style: 'wood' },
    farShore: null,
    skyline: [{ seed: 2101, count: 70, bearing: [110, 133], dist: [7000, 9400], height: [30, 190], skew: 2.6 }],
    hills: [
      { seed: 2102, bearing: [66, 108], dist: 9500, height: 240, tone: 'blue' },
      { seed: 2103, bearing: [138, 205], dist: 3800, height: 110, tone: 'green' },
      { seed: 2104, bearing: [40, 96], dist: 380, height: 70, tone: 'green' },
      { seed: 2105, bearing: [176, 255], dist: 420, height: 150, tone: 'gold' },
    ],
    landmarks: [
      { kind: 'pyramid', ...polar(118.4, 7960), height: 260, width: 52, tone: 0.9 },
      { kind: 'taper', ...polar(120.6, 8700), height: 326, width: 50, tone: 0.5 },
      {
        kind: 'suspension-bridge',
        a: localOf(SPENCER, GG_NORTH_TOWER),
        b: localOf(SPENCER, GG_SOUTH_TOWER),
        towerHeight: 227,
        deckHeight: 67,
        width: 27,
        sideSpan: 343,
        style: 'deco',
        color: '#c0362c',
        cableColor: '#a8322a',
      },
    ],
    visibility: 14000,
  },
  cards: [
    {
      id: 'golden-hour-bridge',
      title: '黄昏金门',
      tagline: '人在左侧，北塔在右三分线，傍晚暖光',
      spec: {
        heading: GG_BEARING + 4,
        pitch: 2,
        lens: 1,
        orientation: 'landscape',
        phoneHeight: 'chest',
        subject: { distance: 5, offset: -1.5, pose: 'stand' },
      },
      stand: { at: SPENCER, radiusM: 20, hint: '炮台南侧观景平台木栏杆内侧' },
      light: { intent: 'any', windows: ['golden-pm'], note: '日落前后桥身被低角度阳光照成暖橙色；海雾大时改拍雾中桥塔' },
      phone: { exposureEV: -0.3, mode: '照片', tips: ['横拍', '曝光略降，保住桥身的橙红色', '风大时双手握稳'] },
      poseTips: ['背靠栏杆，身体朝向大桥一侧', '回头看镜头，或看向远处的城市'],
      why: '从高处俯看，桥面的斜线从右下伸向远方，引导视线穿过画面；人物占左侧，和北塔形成一高一低的呼应。',
      source: { kind: 'editorial', label: '编辑精选' },
    },
    {
      id: 'tower-portrait',
      title: '桥塔竖构图 · 全身',
      tagline: '竖拍齐腰，人在左侧，北塔在右肩后方升起',
      spec: {
        heading: GG_BEARING - 8,
        pitch: 6,
        lens: 1,
        orientation: 'portrait',
        phoneHeight: 'waist',
        subject: { distance: 3.2, offset: -0.45, pose: 'stand' },
      },
      stand: { at: destination(SPENCER, 120, 10), radiusM: 15, hint: '观景平台东侧，北塔在正前方' },
      light: { intent: 'any', windows: ['day', 'golden-pm'], note: '白天到傍晚都可以；中午顶光时让人物侧身，避免眼窝阴影' },
      phone: { exposureEV: 0, mode: '照片', tips: ['竖拍', '手机齐腰、稍微上仰', '人物头顶留出一点天空'] },
      poseTips: ['站直，一只脚在前，膝盖微弯', '手插口袋或轻抓外套'],
      why: '齐腰高度拍全身，身材比例自然；桥塔正好在人物肩后升起，竖画幅同时容纳人和塔的高度。',
      source: { kind: 'editorial', label: '编辑精选' },
    },
    {
      id: 'sunrise-city',
      title: '日出 · 城市剪影',
      tagline: '2x 对准市区，人和城市一起成剪影',
      spec: {
        heading: 122,
        pitch: 2,
        lens: 2,
        orientation: 'landscape',
        phoneHeight: 'waist',
        subject: { distance: 8, offset: -1.2, pose: 'open-arms' },
      },
      stand: { at: destination(SPENCER, 60, 15), radiusM: 20, hint: '炮台东侧观景点，同伴站到栏杆前约 8 米处' },
      light: { intent: 'silhouette', windows: ['golden-am'], note: '秋冬季太阳从市区方向升起，逆光成剪影' },
      phone: { exposureEV: -1.7, mode: '照片（2x）', tips: ['横拍', '切到 2x', '点按天空亮处测光，再把曝光往下拉'] },
      poseTips: ['侧身张开双臂，手指张开', '轮廓要清楚：手臂不要贴着身体'],
      why: '长焦把十公里外的市区拉到人物身后；对着朝阳曝光，人和城市只剩轮廓。',
      source: { kind: 'editorial', label: '编辑精选' },
    },
  ],
};

// ———————————————— 上海 · 外滩 ————————————————

const STAND: LatLng = { lat: 31.2386, lng: 121.4903 };
const TOWER: LatLng = { lat: 31.2397, lng: 121.4997 };
/** 从站位点看塔的方位角：外滩各机位的朝向都以它为基准微调构图 */
export const TOWER_BEARING = bearingDeg(STAND, TOWER);

export const BUND: Spot = {
  id: 'bund',
  name: '外滩观景平台',
  nameEn: 'The Bund',
  area: '上海 · 黄浦江西岸',
  intro: '隔江正对陆家嘴天际线。下午到傍晚太阳在身后，对岸被照亮；清晨太阳从对岸楼群后升起，适合拍剪影。',
  center: STAND,
  timeZone: 'Asia/Shanghai',
  declination: -6,
  landmark: { name: '东方明珠', at: TOWER, heightM: 468 },
  scene: {
    facing: TOWER_BEARING,
    elevation: 3,
    ground: { edge: 16, surface: 'stone' },
    railing: { forward: 16, height: 1.1, style: 'steel' },
    farShore: 600,
    skyline: [
      { seed: 3101, count: 46, bearing: [TOWER_BEARING - 38, TOWER_BEARING + 52], dist: [700, 1800], height: [50, 310], skew: 2 },
      { seed: 3102, count: 24, bearing: [TOWER_BEARING - 45, TOWER_BEARING + 55], dist: [640, 700], height: [18, 48], skew: 1 },
    ],
    hills: [],
    landmarks: [
      { kind: 'taper', ...polar(TOWER_BEARING + 9.5, 1500), height: 632, width: 78, tone: 0.3 },
      { kind: 'opener', ...polar(TOWER_BEARING + 12.2, 1420), height: 492, width: 62, tone: 0.6 },
      { kind: 'pagoda', ...polar(TOWER_BEARING + 14.4, 1330), height: 420, width: 54, tone: 0.8 },
      { kind: 'pearl-tower', ...localOf(STAND, TOWER), height: 468 },
    ],
    visibility: 7000,
  },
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

export const SPOTS: Spot[] = [BROOKLYN, GOLDEN_GATE, BUND];

export function findSpot(spotId: string): Spot | null {
  return SPOTS.find((s) => s.id === spotId) ?? null;
}

export function findCard(cardId: string): { spot: Spot; card: ShotCard } | null {
  for (const spot of SPOTS) {
    const card = spot.cards.find((c) => c.id === cardId);
    if (card) return { spot, card };
  }
  return null;
}

/** 从机位到地标的距离，界面上「东方明珠 · 1.2 公里」用 */
export const landmarkDistance = (s: Spot) => distanceM(s.center, s.landmark.at);
