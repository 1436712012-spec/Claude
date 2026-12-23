// 前后端接口约定。服务端与页面都从这里引入类型和常量，任何一方不得另写一份。
// 本文件由 Claude 维护：实现时发现不够用，在 PR 的「需要 Claude 决策」里提出，不要直接改。
import type { ShotCard, Spot } from '../data/spots.ts';
import type { FactorKey } from '../engine/guidance.ts';

export const API_PREFIX = '/v1';

// ———————————————— 内容 ————————————————

/** 机位参数的可信程度。sketch：编辑按地图推算的示例；verified：有人在现场按它拍成过 */
export interface Evidence {
  level: 'sketch' | 'verified';
  /** 复核日期 YYYY-MM-DD；sketch 时为 null */
  verifiedAt: string | null;
}

export type ContentCard = ShotCard & { revision: number; evidence: Evidence };
/** 结构上兼容 Spot，页面和引擎不需要知道数据来自内置还是服务端 */
export type ContentSpot = Omit<Spot, 'cards'> & { cards: ContentCard[] };

export interface ContentBundle {
  /** 结构版本：页面遇到不认识的版本时继续用手里的内容 */
  schema: 1;
  /** 内容指纹：spots 规范化 JSON 的 SHA-256 前 16 位十六进制，同时用作 ETag */
  version: string;
  publishedAt: string;
  spots: ContentSpot[];
}

// ———————————————— 现场结果与机位洞察 ————————————————

/**
 * 一次现场取景的结果，只有数字。不含照片、账号、设备标识、经纬度与精确时间。
 * 字段是白名单：服务端遇到多余字段必须拒绝，避免以后有人顺手多传。
 */
export interface OutcomeReport {
  /** 页面生成的随机 UUID，只用于去重（弱网重发），不跨次复用 */
  id: string;
  cardId: string;
  cardRevision: number;
  device: 'ios' | 'android' | 'other';
  /** shot：全部到位后拍成；left：没拍成就离开 */
  result: 'shot' | 'left';
  /** 从第一条指令到拍成或离开的秒数 */
  seconds: number;
  /** 每一项占用的秒数：该项是当前指令的时间总和 */
  stuck: Partial<Record<FactorKey, number>>;
  /** 复盘得分 0~100；没拍成时为 null */
  score: number | null;
  /** 实际站位相对机位标记点的偏移（米，取整）；定位精度差于 20 米或没有定位时为 null */
  standOffset: { e: number; n: number } | null;
}

export interface OutcomeAccepted {
  accepted: true;
  /** 同一个 id 重复提交时为 true，不重复计数 */
  duplicate: boolean;
}

export interface CardInsight {
  cardId: string;
  tries: number;
  /** 样本数达到 LIMITS.insightMinTries 才给结论，否则下面各项都是 null */
  enough: boolean;
  /** 拍成的比例 0~1 */
  shotRate: number | null;
  medianSeconds: number | null;
  /** 占用时间最多的一项，share 是它占全部取景时间的比例 0~1 */
  stuck: { factor: FactorKey; share: number } | null;
  /** 拍成的人实际站位的中位偏移（米）；说明标记点可能标偏了，给编辑参考 */
  standShift: { e: number; n: number } | null;
}

// ———————————————— 攻略检索 ————————————————

export interface GuideItem {
  id: string;
  platform: 'youtube';
  title: string;
  author: string;
  url: string;
  thumbnailUrl: string | null;
  publishedAt: string;
}

export interface GuideList {
  spotId: string;
  items: GuideItem[];
  fetchedAt: string;
}

// ———————————————— 编辑 ————————————————

export interface CardDraft {
  cardId: string;
  spotId: string;
  /** 草稿基于哪个已发布版本；0 表示全新的机位 */
  baseRevision: number;
  card: ShotCard;
  evidence: Evidence;
  updatedAt: string;
}

export interface AdminCard {
  cardId: string;
  spotId: string;
  title: string;
  /** 已发布版本号，从未发布为 0 */
  revision: number;
  hasDraft: boolean;
  evidence: Evidence;
}

// ———————————————— 错误 ————————————————

export const ERROR_STATUS = {
  bad_request: 400,
  unauthorized: 401,
  not_found: 404,
  method_not_allowed: 405,
  /** 草稿基于的版本已经不是最新 */
  conflict: 409,
  too_large: 413,
  /** 字段不合规，field 指出是哪一个 */
  invalid: 422,
  rate_limited: 429,
  internal: 500,
  not_implemented: 501,
  /** 依赖的外部服务失败或没有配置密钥 */
  upstream: 502,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export interface ErrorBody {
  error: { code: ErrorCode; message: string; field?: string };
}

// ———————————————— 接口表与限制 ————————————————

export const ENDPOINTS = {
  /** → ContentBundle；带 If-None-Match 且未变化时 304 */
  bundle: { method: 'GET', path: '/v1/bundle', auth: false },
  /** OutcomeReport → 202 OutcomeAccepted */
  outcomes: { method: 'POST', path: '/v1/outcomes', auth: false },
  /** → CardInsight；机位不存在时 404，没有数据时 tries 为 0 */
  insight: { method: 'GET', path: '/v1/cards/:cardId/insight', auth: false },
  /** → GuideList */
  guides: { method: 'GET', path: '/v1/spots/:spotId/guides', auth: false },
  /** → AdminCard[] */
  adminCards: { method: 'GET', path: '/v1/admin/cards', auth: true },
  /** → CardDraft；没有草稿时由已发布版本生成 */
  adminDraft: { method: 'GET', path: '/v1/admin/cards/:cardId/draft', auth: true },
  /** CardDraft（不含 updatedAt）→ CardDraft */
  adminSave: { method: 'PUT', path: '/v1/admin/cards/:cardId/draft', auth: true },
  /** → 204 */
  adminDiscard: { method: 'DELETE', path: '/v1/admin/cards/:cardId/draft', auth: true },
  /** → AdminCard（revision 已加一） */
  adminPublish: { method: 'POST', path: '/v1/admin/cards/:cardId/publish', auth: true },
} as const;

export const LIMITS = {
  /** 请求体上限（字节） */
  outcomeBytes: 4096,
  draftBytes: 32768,
  /** 取景时长的合理范围（秒），超出按 invalid 拒绝 */
  outcomeSeconds: [1, 1800],
  /** 站位偏移超过这个距离（米）说明不在机位上，页面应传 null，服务端拒绝 */
  standOffsetM: 60,
  /** 少于这么多次就不给结论：样本太小时比例没有意义，也避免反推单个人 */
  insightMinTries: 20,
  /** 每个来源地址每分钟最多提交次数；地址只在内存里计数，不落盘 */
  outcomesPerMinute: 30,
  /** 攻略检索结果的缓存时间（秒） */
  guidesCacheSeconds: 86400,
} as const;

// ———————————————— 示例：同时是测试夹具 ————————————————

export const EXAMPLES = {
  outcome: {
    id: '3f0c2b1e-5a64-4c39-9d3a-0f6f3c0f7a11',
    cardId: 'bridge-legs',
    cardRevision: 1,
    device: 'ios',
    result: 'shot',
    seconds: 48,
    stuck: { aim: 12, height: 21, size: 9, pose: 6 },
    score: 91,
    standOffset: { e: 3, n: -2 },
  } satisfies OutcomeReport,
  insight: {
    cardId: 'bridge-legs',
    tries: 24,
    enough: true,
    shotRate: 0.79,
    medianSeconds: 52,
    stuck: { factor: 'height', share: 0.41 },
    standShift: { e: 2, n: -1 },
  } satisfies CardInsight,
  insightTooFew: { cardId: 'bridge-legs', tries: 3, enough: false, shotRate: null, medianSeconds: null, stuck: null, standShift: null } satisfies CardInsight,
  error: { error: { code: 'invalid', message: '取景时长超出范围', field: 'seconds' } } satisfies ErrorBody,
} as const;
