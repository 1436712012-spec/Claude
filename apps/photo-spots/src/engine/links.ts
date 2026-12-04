// 链接识别：用户粘贴的攻略链接来自哪个平台；地图链接里有没有坐标；生成「用地图 App 步行导航到机位」的链接。
// 只解析用户主动粘贴的链接文本本身，不抓取页面内容：社交平台的内容受各自服务条款约束，
// 本应用只保存链接与用户自己标注的机位参数。
import type { LatLng } from './geo.ts';

export type PlatformKind = 'video' | 'social' | 'map' | 'review';

export interface Platform {
  id: string;
  name: string;
  kind: PlatformKind;
}

/** 按域名后缀匹配；先列更具体的域名 */
const PLATFORMS: { hosts: string[]; path?: RegExp; p: Platform }[] = [
  { hosts: ['maps.app.goo.gl'], p: { id: 'google-maps', name: 'Google 地图', kind: 'map' } },
  { hosts: ['goo.gl'], path: /^\/maps/, p: { id: 'google-maps', name: 'Google 地图', kind: 'map' } },
  { hosts: ['maps.google.com'], p: { id: 'google-maps', name: 'Google 地图', kind: 'map' } },
  { hosts: ['google.com'], path: /^\/maps/, p: { id: 'google-maps', name: 'Google 地图', kind: 'map' } },
  { hosts: ['maps.apple.com', 'maps.apple'], p: { id: 'apple-maps', name: 'Apple 地图', kind: 'map' } },
  { hosts: ['yelp.com'], p: { id: 'yelp', name: 'Yelp', kind: 'review' } },
  { hosts: ['tripadvisor.com'], p: { id: 'tripadvisor', name: 'Tripadvisor', kind: 'review' } },
  { hosts: ['instagram.com', 'instagr.am'], p: { id: 'instagram', name: 'Instagram', kind: 'social' } },
  { hosts: ['tiktok.com'], p: { id: 'tiktok', name: 'TikTok', kind: 'video' } },
  { hosts: ['youtube.com', 'youtu.be'], p: { id: 'youtube', name: 'YouTube', kind: 'video' } },
  { hosts: ['pinterest.com', 'pin.it'], p: { id: 'pinterest', name: 'Pinterest', kind: 'social' } },
  { hosts: ['reddit.com', 'redd.it'], p: { id: 'reddit', name: 'Reddit', kind: 'social' } },
  { hosts: ['x.com', 'twitter.com'], p: { id: 'x', name: 'X', kind: 'social' } },
  { hosts: ['facebook.com', 'fb.watch'], p: { id: 'facebook', name: 'Facebook', kind: 'social' } },
  { hosts: ['threads.net', 'threads.com'], p: { id: 'threads', name: 'Threads', kind: 'social' } },
  { hosts: ['lemon8-app.com'], p: { id: 'lemon8', name: 'Lemon8', kind: 'social' } },
  { hosts: ['xiaohongshu.com', 'xhslink.com'], p: { id: 'xiaohongshu', name: '小红书', kind: 'social' } },
  { hosts: ['douyin.com'], p: { id: 'douyin', name: '抖音', kind: 'video' } },
  { hosts: ['bilibili.com', 'b23.tv'], p: { id: 'bilibili', name: '哔哩哔哩', kind: 'video' } },
];

export interface LinkInfo {
  url: string;
  host: string;
  platform: Platform | null;
  /** 地图链接中解析出的坐标 */
  coords: MapCoords | null;
  /** 地图短链接：坐标藏在跳转后的地址里，需要用户在浏览器打开后复制完整地址 */
  shortMapLink: boolean;
}

export interface MapCoords {
  at: LatLng;
  /** pin：地点标记（最准）；query：查询参数里的坐标；viewport：只是地图视野中心（可能偏离地点） */
  precision: 'pin' | 'query' | 'viewport';
}

/** 从粘贴的整段文本里找出第一个链接（分享文案里常夹着标题和表情） */
export function extractUrl(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s<>"'，。！？、）)]+/i);
  return m ? m[0] : null;
}

export function analyzeLink(text: string): LinkInfo | null {
  const raw = extractUrl(text.trim()) ?? (/^[\w.-]+\.[a-z]{2,}\//i.test(text.trim()) ? `https://${text.trim()}` : null);
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\.|^m\.|^mobile\./, '');
  const hit = PLATFORMS.find((e) => e.hosts.some((h) => host === h || host.endsWith(`.${h}`)) && (!e.path || e.path.test(u.pathname)));
  const platform = hit?.p ?? null;
  const isMap = platform?.kind === 'map';
  const shortMapLink = isMap && (host === 'maps.app.goo.gl' || host === 'goo.gl');
  return { url: u.href, host, platform, coords: isMap ? parseMapCoords(u) : null, shortMapLink };
}

const validLatLng = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

function pair(s: string | null): LatLng | null {
  if (!s) return null;
  const m = s.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return validLatLng(lat, lng) ? { lat, lng } : null;
}

/**
 * Google 地图链接里坐标的几种写法：
 * - 地点详情页的数据段 !3d<纬度>!4d<经度>：地点标记本身的位置，最准；
 * - 查询参数 q / query / destination / ll = 纬度,经度；
 * - 路径里的 @纬度,经度,缩放：只是当前地图视野的中心。
 * Apple 地图：ll、q、daddr、coordinate 参数。
 */
export function parseMapCoords(u: URL): MapCoords | null {
  const decoded = decodeURIComponent(u.pathname + u.search);
  const pin = decoded.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (pin && validLatLng(Number(pin[1]), Number(pin[2]))) return { at: { lat: Number(pin[1]), lng: Number(pin[2]) }, precision: 'pin' };
  for (const key of ['q', 'query', 'destination', 'daddr', 'll', 'coordinate', 'sll']) {
    const at = pair(u.searchParams.get(key));
    if (at) return { at, precision: 'query' };
  }
  const view = decoded.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,|$)/);
  if (view && validLatLng(Number(view[1]), Number(view[2]))) return { at: { lat: Number(view[1]), lng: Number(view[2]) }, precision: 'viewport' };
  return null;
}

const fmt = (v: number) => v.toFixed(6);

/** 步行导航到机位的地图链接：Google 地图用官方 Maps URLs（api=1），Apple 地图用 daddr + dirflg=w。格式以各自官方文档为准 */
export function navigationLinks(at: LatLng): { google: string; apple: string } {
  const ll = `${fmt(at.lat)},${fmt(at.lng)}`;
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=walking`,
    apple: `https://maps.apple.com/?daddr=${ll}&dirflg=w`,
  };
}
