// 链接识别与时区换算的测试。
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeLink, extractUrl, navigationLinks } from '../src/engine/links.ts';
import { dateIn, tzOffsetForDate, tzOffsetMin } from '../src/engine/tz.ts';
import { dayLight, formatClock } from '../src/engine/light.ts';
import { BROOKLYN, GOLDEN_GATE } from '../src/data/spots.ts';

test('平台识别：美国常用社交与视频平台、国内平台、地图与点评，均按域名识别', () => {
  const cases: [string, string][] = [
    ['https://www.instagram.com/reel/Cxyz123/', 'instagram'],
    ['https://vm.tiktok.com/ZMabc/', 'tiktok'],
    ['https://www.tiktok.com/@someone/video/7300000000000000000', 'tiktok'],
    ['https://youtube.com/shorts/abcDEF', 'youtube'],
    ['https://youtu.be/abcDEF', 'youtube'],
    ['https://pin.it/3xYz', 'pinterest'],
    ['https://www.reddit.com/r/nyc/comments/abc/best_photo_spot/', 'reddit'],
    ['https://x.com/someone/status/1', 'x'],
    ['https://www.threads.net/@someone/post/abc', 'threads'],
    ['https://www.xiaohongshu.com/explore/abc', 'xiaohongshu'],
    ['https://maps.app.goo.gl/AbCdEf', 'google-maps'],
    ['https://www.google.com/maps/place/Pier+1/@40.70,-73.99,17z', 'google-maps'],
    ['https://maps.apple.com/?ll=40.7,-73.99', 'apple-maps'],
    ['https://www.yelp.com/biz/brooklyn-bridge-park', 'yelp'],
  ];
  for (const [url, id] of cases) assert.equal(analyzeLink(url)?.platform?.id, id, url);
  assert.equal(analyzeLink('https://www.google.com/search?q=pier')?.platform, null, 'Google 搜索不是地图');
  assert.equal(analyzeLink('https://example.com/a')?.platform, null);
  assert.equal(analyzeLink('不是链接'), null);
});

test('分享文案：从夹着标题和表情的文本中取出链接', () => {
  const text = '纽约必拍机位！布鲁克林大桥公园日落 https://www.instagram.com/p/ABC123/?igsh=xyz 快去打卡～';
  assert.equal(extractUrl(text), 'https://www.instagram.com/p/ABC123/?igsh=xyz');
  assert.equal(analyzeLink(text)?.platform?.id, 'instagram');
});

test('Google 地图：地点标记坐标（!3d!4d）优先于视野中心（@）', () => {
  const url = 'https://www.google.com/maps/place/Battery+Spencer/@37.8301,-122.4850,16z/data=!4m6!3m5!1s0x0:0x0!8m2!3d37.8293!4d-122.4826';
  const r = analyzeLink(url)!;
  assert.deepEqual(r.coords, { at: { lat: 37.8293, lng: -122.4826 }, precision: 'pin' });
  const viewOnly = analyzeLink('https://www.google.com/maps/@40.7013,-73.9978,18z')!;
  assert.deepEqual(viewOnly.coords, { at: { lat: 40.7013, lng: -73.9978 }, precision: 'viewport' });
  const query = analyzeLink('https://www.google.com/maps/search/?api=1&query=40.7013%2C-73.9978')!;
  assert.deepEqual(query.coords, { at: { lat: 40.7013, lng: -73.9978 }, precision: 'query' });
});

test('Apple 地图坐标；短链接标记为需要展开；越界坐标不接受', () => {
  assert.deepEqual(analyzeLink('https://maps.apple.com/?ll=37.8293,-122.4826&q=Battery%20Spencer')!.coords, {
    at: { lat: 37.8293, lng: -122.4826 },
    precision: 'query',
  });
  const short = analyzeLink('https://maps.app.goo.gl/AbCdEf')!;
  assert.equal(short.shortMapLink, true);
  assert.equal(short.coords, null);
  assert.equal(analyzeLink('https://maps.apple.com/?ll=137.8,-122.4')!.coords, null);
});

test('导航链接：Google 与 Apple 地图步行导航到机位', () => {
  const n = navigationLinks({ lat: 40.7013, lng: -73.9978 });
  assert.equal(n.google, 'https://www.google.com/maps/dir/?api=1&destination=40.701300,-73.997800&travelmode=walking');
  assert.equal(n.apple, 'https://maps.apple.com/?daddr=40.701300,-73.997800&dirflg=w');
});

test('时区：纽约冬令时 -300、夏令时 -240 分钟，上海全年 +480', () => {
  assert.equal(tzOffsetMin('America/New_York', Date.UTC(2026, 11, 4, 17)), -300);
  assert.equal(tzOffsetMin('America/New_York', Date.UTC(2026, 6, 4, 17)), -240);
  assert.equal(tzOffsetMin('Asia/Shanghai', Date.UTC(2026, 6, 4, 17)), 480);
  assert.equal(tzOffsetForDate('America/Los_Angeles', { y: 2026, m: 3, d: 8 }), -420, '夏令时切换当天按切换后的偏移');
  assert.deepEqual(dateIn('America/Los_Angeles', Date.UTC(2026, 11, 5, 3)), { y: 2026, m: 12, d: 4 }, 'UTC 次日凌晨仍是当地前一天晚上');
});

test('日出日落按当地时间显示：纽约 12 月初约 7 点日出、16:30 前后日落；旧金山 6 月日落在 20 点之后', () => {
  const ny = { y: 2026, m: 12, d: 4 };
  const off = tzOffsetForDate(BROOKLYN.timeZone, ny);
  const d = dayLight(BROOKLYN.center, ny, off);
  const rise = formatClock(d.sunriseMs!, off);
  const set = formatClock(d.sunsetMs!, off);
  assert.ok(rise >= '06:50' && rise <= '07:15', rise);
  assert.ok(set >= '16:20' && set <= '16:40', set);
  const sf = { y: 2026, m: 6, d: 21 };
  const off2 = tzOffsetForDate(GOLDEN_GATE.timeZone, sf);
  assert.ok(formatClock(dayLight(GOLDEN_GATE.center, sf, off2).sunsetMs!, off2) > '20:00');
});
