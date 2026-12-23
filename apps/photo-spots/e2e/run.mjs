// 端到端验证：真实浏览器（Chromium）+ 伪造摄像头 + CDP 注入方向传感器，跑通四类链路并截图。
//
//   sim-autopilot   全部机位卡在模拟现场里由虚拟游客照指令操作，必须在限定时间内触发连拍、进入复盘
//   site-pan        导入一张真实照片作参考 → 现场模式 → 摄像头画面平移到位：画面对齐 + 视觉里程计锁定方向，
//                   MediaPipe 识别真实人物，自动连拍进入复盘
//   site-off        同一参考，摄像头画面始终偏右（在 12% 与 6% 之间摆动后停在 12%）：锁定后必须提示「向左转」约 9°，且不能连拍
//   site-compass    手机罗盘可信（安卓）：导入的参考图没有朝向，对上轮廓之前只能提示寻找，不能指左右；
//                   编辑精选机位在罗盘不可信（iPhone）时提示对准地标校准，校准后才指左右
//   practice-sensor 同一参考，就地练习：CDP 注入手机姿态，镜头压低时提示抬高，调到位后连拍
//   lifecycle       防息屏、切到后台再回来、摄像头被结束 / 画面冻结 / 被占用时的恢复
//   record-replay   现场记录到连拍为止，从复盘页导出，在 Node 里离线回放，必须与现场逐步一致
//   review-compare  复盘对照台：分割线进场动画、拖动、叠影、键盘调节、切换连拍；拍偏、横竖拍反时标出的差异与实际一致
//   field           真机实测台：定标、按剧本实测、当场判定、导出；导出的记录在 Node 里重新判定，结论必须与手机上一致
//   perf            同一构建下比较「全部在主线程」与「视觉、人体检测都在 Worker」的主线程负担与画面卡顿
//
// 用法：npm run e2e（首次会下载测试照片、用 ffmpeg 生成伪造摄像头视频，存在 e2e/fixtures/，已被 git 忽略）
// 依赖：ffmpeg、curl；Playwright 优先用项目里安装的，没有时用环境变量 PLAYWRIGHT_MODULE 指定的路径。
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { SPOTS } from '../src/data/spots.ts';
import { deviceFromAttitude } from '../src/engine/orientation.ts';
import { focalY } from '../src/engine/camera.ts';
import { summarize } from '../src/engine/regress.ts';
import { replayTrace } from '../src/engine/replay.ts';
import { isGzip, parseTrace } from '../src/engine/trace.ts';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const FIX = join(ROOT, 'e2e/fixtures');
const OUT = join(ROOT, 'e2e/out');
// 测试照片：MediaPipe 官方示例图（海边人物，海天线清晰）
const PHOTO_URL = 'https://storage.googleapis.com/mediapipe-assets/pose.jpg';
const PHOTO = join(FIX, 'photo/pose.jpg');
// 固定「此刻」，让光线时间轴、模拟现场的时间可复现
const NOW = '2026-12-04T15:40:00-05:00';

const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;

async function loadPlaywright() {
  const candidates = ['playwright', process.env.PLAYWRIGHT_MODULE, '/opt/node-tools/node_modules/playwright'].filter(Boolean);
  const req = createRequire(import.meta.url);
  for (const c of candidates) {
    try {
      return req(c);
    } catch {
      // 换下一个候选
    }
  }
  throw new Error('找不到 Playwright：请安装 playwright，或用 PLAYWRIGHT_MODULE 指定路径');
}

/** 伪造摄像头视频：把照片左右镜像外扩，用移动的窗口模拟转动手机。x 为窗口左缘（像素，120 = 正对参考） */
function makeVideo(file, xExpr) {
  if (existsSync(file)) return;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-loop', '1', '-framerate', '30', '-t', '24', '-i', PHOTO,
    '-filter_complex', `[0:v]scale=1000:666,format=yuv444p,pad=1240:666:120:0,fillborders=left=120:right=120:mode=mirror,crop=1000:666:'${xExpr}':0,scale=960:640,format=yuvj420p[v]`,
    '-map', '[v]', '-q:v', '4', '-f', 'mjpeg', file]);
}

function prepareFixtures() {
  mkdirSync(join(FIX, 'photo'), { recursive: true });
  mkdirSync(OUT, { recursive: true });
  if (!existsSync(PHOTO)) execFileSync('curl', ['-fsSL', '--max-time', '60', '-o', PHOTO, PHOTO_URL]);
  // 先偏右 12% 停 2 秒，3 秒内转到正对，然后保持
  makeVideo(join(FIX, 'pan-to-target.mjpeg'), 'if(lt(t,2),240,if(lt(t,5),240-120*(t-2)/3,120))');
  // 始终没对准：在偏右 12% 与偏右 6% 之间摆一次（提供锁定所需的运动，但不进入 ±3° 容差），然后停在偏右 12%。
  // 不能让画面经过正对位置：那样应用会在经过时合理地连拍，测不到「锁定后方向不对」的情形
  makeVideo(join(FIX, 'pan-swing.mjpeg'), 'if(lt(t,2),240,if(lt(t,4.5),240-60*(t-2)/2.5,if(lt(t,7),180+60*(t-4.5)/2.5,240)))');
  // 真机实测「从左边扫过来」：在偏左 12% 停 6 秒（留给倒数），4 秒内转到定标方向，然后保持
  makeVideo(join(FIX, 'field-sweep.mjpeg'), FIELD_X.replaceAll('T', 't'));
}

/** 实测视频的窗口位置（像素），T 为秒；注入罗盘朝向时用同一个式子，保证画面与朝向同步 */
const FIELD_X = 'if(lt(T,6),0,if(lt(T,10),120*(T-6)/4,120))';

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`);
}

/** 轮询取景页状态：当前指令、总分、融合状态、路由 */
async function readGuide(page) {
  return page.evaluate(() => ({
    hash: location.hash,
    text: document.querySelector('.instr-text')?.textContent ?? '',
    score: Number(document.querySelector('.score-num')?.textContent ?? 0),
    fusion: document.querySelector('.guide')?.getAttribute('data-fusion') ?? '',
  }));
}

/** 每 200ms 读一次状态，记录变化，直到 until 返回真或超时；返回时间线 */
async function watch(page, ms, until) {
  const t0 = Date.now();
  const timeline = [];
  let last = '';
  while (Date.now() - t0 < ms) {
    const s = await readGuide(page);
    const key = `${s.text}|${s.fusion}|${s.hash.split('?')[0]}`;
    if (key !== last) timeline.push({ t: (Date.now() - t0) / 1000, ...s });
    last = key;
    if (until(s, timeline)) break;
    await page.waitForTimeout(200);
  }
  return timeline;
}

const fmt = (tl) => tl.map((s) => `${s.t.toFixed(1)}s ${s.hash.startsWith('#/review') ? '[复盘]' : `${s.text}（${s.fusion || '-'}）`}`).join(' → ');

async function withBrowser(pw, video, fn) {
  const args = ['--use-fake-ui-for-media-stream'];
  if (video) args.push('--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video}`);
  const browser = await pw.chromium.launch({ args });
  const ctx = await browser.newContext({ ...pw.devices['Pixel 7'] });
  // 方向事件需要传感器权限，无头浏览器默认不授予，不授予时事件里的角度全是 null
  await ctx.grantPermissions(['camera', 'accelerometer', 'gyroscope', 'magnetometer']);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await fn(page, ctx, errors);
  } finally {
    await browser.close();
  }
  return errors;
}

/** 导入测试照片，返回分析结果里读出的镜头俯仰（度） */
async function importPhoto(page, base) {
  await page.goto(`${base}/?t=${encodeURIComponent(NOW)}#/import`);
  await page.setInputFiles('#ref-file', PHOTO);
  await page.getByRole('button', { name: '到现场照着拍' }).waitFor({ timeout: 60000 });
  const text = await page.locator('.import-work').innerText();
  const horizon = /地平线\s*\n?\s*距顶部 (\d+)%/.exec(text);
  const pitch = /上仰 ([\d.]+)°/.exec(text);
  return { text, horizonPct: horizon ? Number(horizon[1]) : null, pitch: pitch ? Number(pitch[1]) : null };
}

async function simAutopilot(pw, base) {
  const errors = await withBrowser(pw, null, async (page) => {
    let seed = 3;
    for (const spot of SPOTS) {
      for (const card of spot.cards) {
        seed += 4;
        await page.goto(`${base}/?t=${encodeURIComponent(NOW)}#/guide/${card.id}?mode=sim&auto=1&seed=${seed}`);
        let shot = false;
        const tl = await watch(page, 60000, (s, all) => {
          if (!shot && all.length >= 3) shot = true;
          return s.hash.startsWith('#/review');
        });
        const end = tl[tl.length - 1];
        const reached = end?.hash.startsWith('#/review');
        let score = null;
        if (reached) {
          await page.waitForTimeout(600);
          score = Number(await page.locator('.rv-num').innerText());
          if (card.id === 'golden-hour-bridge') await page.screenshot({ path: join(OUT, 'sim-review.png'), fullPage: true });
        }
        record(`sim-autopilot/${card.id}`, !!reached && score >= 80, `${reached ? `${end.t.toFixed(1)}s 进入复盘，得分 ${score}` : '60 秒内未触发连拍'}；指令 ${tl.length - 1} 次切换`);
      }
    }
  });
  record('sim-autopilot/无页面错误', errors.length === 0, errors.join('; ') || '无');
}

async function sitePan(pw, base) {
  const errors = await withBrowser(pw, join(FIX, 'pan-to-target.mjpeg'), async (page) => {
    const imp = await importPhoto(page, base);
    await page.screenshot({ path: join(OUT, 'import.png'), fullPage: true });
    record('site-pan/导入：识别出海天线', imp.horizonPct !== null && Math.abs(imp.horizonPct - 64) <= 3, `地平线距顶部 ${imp.horizonPct}%（照片实测约 64%）`);
    record('site-pan/导入：识别出人物', /人物\s*\n?\s*已识别/.test(imp.text), /占画面高 \d+%/.exec(imp.text)?.[0] ?? '未识别');
    await page.getByRole('button', { name: '到现场照着拍' }).click();
    await page.getByRole('button', { name: '开始', exact: true }).click();
    let shotAt = null;
    const tl = await watch(page, 40000, (s) => {
      if (s.fusion === 'align-only' && !shotAt) shotAt = true;
      return s.hash.startsWith('#/review');
    });
    const sawSearch = tl.some((s) => s.text.includes('贴合参考轮廓'));
    const sawLock = tl.some((s) => s.fusion === 'align-only');
    const reached = tl[tl.length - 1]?.hash.startsWith('#/review');
    record('site-pan/锁定前先寻找，不凭静止画面放行', sawSearch, fmt(tl.slice(0, 3)));
    record('site-pan/转动中锁定方向并连拍', sawLock && !!reached, fmt(tl));
    if (reached) {
      await page.waitForTimeout(800);
      await page.screenshot({ path: join(OUT, 'site-review.png'), fullPage: true });
      const score = Number(await page.locator('.rv-num').innerText());
      record('site-pan/复盘得分', score >= 85, `${score} 分`);
      const legend = await page.locator('.rv-legend').innerText();
      const refAlt = await page.locator('.rv-ref').getAttribute('alt');
      record('site-pan/复盘对照用的是导入的参考照片', refAlt === '你导入的参考照片' && /参考图是你导入的照片/.test(legend), legend.replace(/\n+/g, ' / '));
    }
  });
  record('site-pan/无页面错误', errors.length === 0, errors.join('; ') || '无');
}

async function siteOff(pw, base) {
  const errors = await withBrowser(pw, join(FIX, 'pan-swing.mjpeg'), async (page) => {
    await importPhoto(page, base);
    await page.getByRole('button', { name: '到现场照着拍' }).click();
    await page.getByRole('button', { name: '开始', exact: true }).click();
    let turnAt = null;
    const tl = await watch(page, 22000, (s, all) => {
      if (!turnAt && /向左转/.test(s.text)) turnAt = all.length;
      // 看到转向提示后再观察 4 秒，确认不会连拍
      return s.hash.startsWith('#/review') || (turnAt !== null && all[all.length - 1].t - all[turnAt - 1].t > 4);
    });
    const left = tl.find((s) => /向左转 (\d+)°/.test(s.text));
    const deg = left ? Number(/向左转 (\d+)°/.exec(left.text)[1]) : null;
    const shot = tl.some((s) => s.hash.startsWith('#/review'));
    await page.screenshot({ path: join(OUT, 'site-off.png') });
    // 1x 镜头横拍长边视场约 67°，偏 12% 画面宽 ≈ 9°
    record('site-off/转开后提示向左转约 9°', deg !== null && deg >= 6 && deg <= 12, left ? `${left.t.toFixed(1)}s「${left.text}」` : fmt(tl));
    record('site-off/方向没对上时不连拍', !shot, shot ? '误触发连拍' : '未连拍');
  });
  record('site-off/无页面错误', errors.length === 0, errors.join('; ') || '无');
}

/**
 * 直接派发方向事件：CDP 注入的事件无法选择「绝对 / 相对」，而这里要分别模拟安卓与 iPhone。
 * 持续发送并带一点手抖，与真机一致；角度用引擎自己的换算从期望姿态得到。
 */
async function streamOrientation(page, type, att) {
  const e = deviceFromAttitude(att, 0);
  await page.evaluate(
    ({ type, e }) => {
      clearInterval(window.__ori);
      window.__ori = setInterval(() => {
        const j = () => (Math.random() - 0.5) * 0.1;
        window.dispatchEvent(new DeviceOrientationEvent(type, { alpha: e.alpha + j(), beta: e.beta + j(), gamma: e.gamma + j(), absolute: type === 'deviceorientationabsolute' }));
      }, 50);
    },
    { type, e },
  );
}

async function siteCompass(pw, base) {
  const errors = await withBrowser(pw, join(FIX, 'pan-swing.mjpeg'), async (page) => {
    const imp = await importPhoto(page, base);
    // —— 安卓：绝对朝向，正对 137°。摄像头画面与注入的朝向不同步，融合不会锁定，正好检验「没对上」的阶段 ——
    await page.getByRole('button', { name: '到现场照着拍' }).click();
    await streamOrientation(page, 'deviceorientationabsolute', { heading: 137, pitch: imp.pitch ?? 0, roll: 0 });
    await page.getByRole('button', { name: '开始', exact: true }).click();
    const tl = await watch(page, 9000, () => false);
    await page.screenshot({ path: join(OUT, 'site-compass-imported.png') });
    const wrong = tl.filter((s) => /向[左右]转/.test(s.text) && s.fusion !== 'locked');
    record('site-compass/导入的参考图：对上轮廓前不凭罗盘指左右', tl.some((s) => s.text.includes('贴合参考轮廓')) && !wrong.length, fmt(tl));

    // —— iPhone：只有相对朝向；编辑精选机位在现场没有轮廓可比 ——
    await page.goto(`${base}/?t=${encodeURIComponent(NOW)}#/guide/golden-hour-bridge?mode=site`);
    await page.reload();
    await streamOrientation(page, 'deviceorientation', { heading: 20, pitch: 0, roll: 0 });
    await page.getByRole('button', { name: '开始', exact: true }).click();
    const cal = await watch(page, 9000, (s) => s.text.includes('以此为准'));
    await page.screenshot({ path: join(OUT, 'site-compass-iphone.png') });
    record('site-compass/iPhone 在精选机位现场：提示对准地标校准', !!cal.at(-1)?.text.includes('以此为准') && !cal.some((s) => /贴合参考轮廓|向[左右]转/.test(s.text)), fmt(cal));
    await page.getByRole('button', { name: '以此为准' }).click();
    const after = await watch(page, 4000, (s) => s.fusion === 'sensor-only' && !s.text.includes('以此为准'));
    record('site-compass/校准后罗盘可信，继续引导', after.at(-1)?.fusion === 'sensor-only' && !after.at(-1).text.includes('以此为准'), fmt(after));
  });
  record('site-compass/无页面错误', errors.length === 0, errors.join('; ') || '无');
}

async function practiceSensor(pw, base) {
  const errors = await withBrowser(pw, join(FIX, 'pan-to-target.mjpeg'), async (page, ctx) => {
    const imp = await importPhoto(page, base);
    const targetPitch = imp.pitch ?? 0;
    const cdp = await ctx.newCDPSession(page);
    // 竖屏（屏幕角 0）举着手机；用引擎自己的换算把期望姿态变成 alpha/beta/gamma。
    // 真机静止时也以约 60Hz 持续上报方向事件，而 CDP 只在数值变化时触发一次；
    // 应用把 1 秒没有读数视为「没有传感器」，所以这里每 100ms 带一点手抖重新发送，模拟真机的连续读数
    let pitchNow = targetPitch - 15;
    const stream = setInterval(() => {
      const jitter = () => (Math.random() - 0.5) * 0.1;
      cdp.send('DeviceOrientation.setDeviceOrientationOverride', deviceFromAttitude({ heading: 200 + jitter(), pitch: pitchNow + jitter(), roll: jitter() }, 0)).catch(() => {});
    }, 100);
    const setAttitude = (pitch) => (pitchNow = pitch);
    setAttitude(targetPitch - 15);
    await page.getByRole('button', { name: '先就地练习' }).click();
    await page.getByRole('button', { name: '开始', exact: true }).click();
    const low = await watch(page, 15000, (s) => s.text.includes('镜头抬高'));
    const tilt = low.find((s) => s.text.includes('镜头抬高'));
    await page.screenshot({ path: join(OUT, 'practice-tilt.png') });
    record('practice-sensor/镜头压低 15° 时提示抬高', !!tilt, tilt ? `${tilt.t.toFixed(1)}s「${tilt.text}」` : fmt(low));
    record('practice-sensor/练习模式不要求对参考轮廓', !low.some((s) => s.text.includes('贴合参考轮廓')), '未出现「贴合参考轮廓」');
    setAttitude(targetPitch);
    const tl = await watch(page, 25000, (s) => s.hash.startsWith('#/review'));
    clearInterval(stream);
    const reached = tl[tl.length - 1]?.hash.startsWith('#/review');
    record('practice-sensor/俯仰调到位后连拍', !!reached, fmt(tl));
  });
  record('practice-sensor/无页面错误', errors.length === 0, errors.join('; ') || '无');
}

async function field(pw, base) {
  const downloads = [];
  const errors = await withBrowser(pw, join(FIX, 'field-sweep.mjpeg'), async (page) => {
    page.on('download', (d) => downloads.push(d));
    await page.goto(`${base}/?t=${encodeURIComponent(NOW)}#/field`);
    record('field/未定标时不能开始', (await page.locator('.fd-drill a').count()) === 0 && (await page.locator('.fd-drill').count()) === 4, '四段剧本列出，提示先定标');
    // 安卓罗盘：朝向由当前视频的播放时间推出，与画面同步；罗盘比真实方向偏 6°
    // 仰角 7.2° 与照片里海平线的位置一致；竖直举着时 alpha = −朝向、beta = 90 + 仰角
    await page.evaluate(
      ({ f }) => {
        const x = (t) => (t < 6 ? 0 : t < 10 ? (120 * (t - 6)) / 4 : 120);
        window.__ori = setInterval(() => {
          const v = document.querySelector('video');
          if (!v) return;
          const deg = (Math.atan((((x(v.currentTime % 24) - 120) / 1000) * 1.5) / f) * 180) / Math.PI;
          const heading = 143 + deg + (Math.random() - 0.5) * 0.2;
          window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { alpha: 360 - heading, beta: 97.2, gamma: 0, absolute: true }));
        }, 33);
      },
      { f: focalY({ aspect: 1.5, longFov: 67.3 }) },
    );
    await page.getByRole('button', { name: '打开摄像头体检' }).click();
    // 等画面转到定标方向并停稳
    await page.waitForFunction(() => (document.querySelector('video')?.currentTime ?? 0) > 11, null, { timeout: 20000 });
    const health = await page.locator('.fd-checks').innerText();
    record('field/体检：读出摄像头与罗盘', /960×640/.test(health) && /绝对朝向（罗盘），每秒 \d+ 次/.test(health), health.replace(/\n+/g, ' '));
    await page.screenshot({ path: join(OUT, 'field-check.png'), fullPage: true });
    await page.getByRole('button', { name: '拍下定标照' }).click();
    await page.locator('.fd-drill a').first().waitFor({ timeout: 5000 });
    const ref = await page.locator('.fd-checks').innerText();
    record('field/定标：记下正确方向，地平线与重力核对', /罗盘 14[234]°/.test(ref) && /与重力一致/.test(ref), ref.replace(/\n+/g, ' '));

    const doDrill = async (id) => {
      await page.locator(`[data-drill="${id}"] a`).click();
      await page.getByRole('button', { name: '开始', exact: true }).click();
      await page.waitForTimeout(6500);
      await page.screenshot({ path: join(OUT, `field-${id}.png`) });
      await page.waitForFunction(() => location.hash === '#/field', null, { timeout: 40000 });
      await page.locator(`[data-drill="${id}"] .fd-verdict`).waitFor({ timeout: 5000 });
      return { cls: await page.locator(`[data-drill="${id}"]`).getAttribute('class'), text: (await page.locator(`[data-drill="${id}"] .fd-verdict`).innerText()).replace(/\n+/g, '；') };
    };
    const sweep = await doDrill('sweep');
    record('field/从左边扫过来：判定通过，方向误差可核对', /pass/.test(sweep.cls) && /相差 [\d.]+°/.test(sweep.text), sweep.text);
    // 同一段视频里目标明明在画面中，拿它冒充「背对目标」：判定必须不通过
    const other = await doDrill('elsewhere');
    record('field/没按剧本做（画面里就是目标）：判定不通过', /fail/.test(other.cls) && /误锁定/.test(other.text), other.text);
    await page.screenshot({ path: join(OUT, 'field-done.png'), fullPage: true });

    // 结果要经得起浏览器被系统回收
    await page.reload();
    await page.locator('.fd-summary').waitFor({ timeout: 5000 });
    record('field/刷新后结果仍在', (await page.locator('.fd-verdict').count()) === 2, (await page.locator('.fd-summary').innerText()).split('\n').at(-1));
    await page.getByRole('button', { name: '导出全部记录' }).click();
    for (let i = 0; i < 40 && downloads.length < 3; i++) await page.waitForTimeout(100);
    const files = {};
    for (const d of downloads) {
      const p = join(OUT, d.suggestedFilename());
      await d.saveAs(p);
      files[d.suggestedFilename()] = p;
    }
    const names = Object.keys(files);
    const report = JSON.parse(readFileSync(files['photo-spots-field-report.json'], 'utf8'));
    const same = report.every((r) => {
      let bytes = readFileSync(files[r.name]);
      if (isGzip(bytes)) bytes = gunzipSync(bytes);
      const s = summarize(parseTrace(bytes));
      return s.pass === r.verdict.pass && s.drill === r.drill && s.metrics.switches === r.verdict.metrics.switches;
    });
    record('field/导出的记录离线重新判定，与手机上一致', names.length === 3 && report.length === 2 && same, names.join('、'));
  });
  record('field/无页面错误', errors.length === 0, errors.join('; ') || '无');
}

/**
 * 无头浏览器既不能真正保持屏幕常亮，也不能把页面切到后台。这里装一个按规范行为的替身：
 * 页面隐藏时系统释放常亮锁；getUserMedia 可以按需失败（模拟摄像头被别的应用占用）。
 * 验证的是应用的处理逻辑（重新申请、暂停、重开、重置计时），不是浏览器本身。
 */
const LIFECYCLE_SHIM = () => {
  const sentinels = [];
  window.__wake = { requests: 0, active: 0 };
  const api = {
    async request() {
      window.__wake.requests++;
      const s = new EventTarget();
      s.released = false;
      s.release = async () => {
        if (s.released) return;
        s.released = true;
        window.__wake.active--;
        s.dispatchEvent(new Event('release'));
      };
      window.__wake.active++;
      sentinels.push(s);
      return s;
    },
  };
  Object.defineProperty(navigator, 'wakeLock', { value: api, configurable: true });
  let vis = 'visible';
  Object.defineProperty(document, 'visibilityState', { get: () => vis, configurable: true });
  Object.defineProperty(document, 'hidden', { get: () => vis === 'hidden', configurable: true });
  window.__setVisibility = (v) => {
    vis = v;
    if (v === 'hidden') for (const s of sentinels) void s.release();
    document.dispatchEvent(new Event('visibilitychange'));
  };
  window.__camBlocked = false;
  const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = (c) => (window.__camBlocked ? Promise.reject(new DOMException('Could not start video source', 'NotReadableError')) : gum(c));
};

async function lifecycle(pw, base) {
  const errors = await withBrowser(pw, join(FIX, 'pan-to-target.mjpeg'), async (page, ctx) => {
    await page.addInitScript(LIFECYCLE_SHIM);
    const imp = await importPhoto(page, base);
    const targetPitch = imp.pitch ?? 0;
    const cdp = await ctx.newCDPSession(page);
    let pitchNow = targetPitch - 15;
    const stream = setInterval(() => {
      const jitter = () => (Math.random() - 0.5) * 0.1;
      cdp.send('DeviceOrientation.setDeviceOrientationOverride', deviceFromAttitude({ heading: 200 + jitter(), pitch: pitchNow + jitter(), roll: jitter() }, 0)).catch(() => {});
    }, 100);
    try {
      await page.getByRole('button', { name: '先就地练习' }).click();
      await page.getByRole('button', { name: '开始', exact: true }).click();
      await watch(page, 15000, (s) => s.text.includes('镜头抬高'));
      const attr = (k) => page.evaluate((key) => document.querySelector('.guide')?.dataset[key] ?? null, k);
      const waitAttr = async (k, v, ms) => {
        const t0 = Date.now();
        while (Date.now() - t0 < ms) {
          if ((await attr(k)) === v) return (Date.now() - t0) / 1000;
          await page.waitForTimeout(100);
        }
        return null;
      };
      await page.waitForTimeout(1200);
      const wake0 = await page.evaluate(() => ({ ...window.__wake }));
      record('lifecycle/开始取景后申请屏幕常亮', wake0.requests === 1 && wake0.active === 1 && (await attr('wake')) === 'held', `申请 ${wake0.requests} 次，持有 ${wake0.active}，页面状态 ${await attr('wake')}`);

      // 1. 摄像头被系统结束
      await page.evaluate(() => document.querySelector('video.g-source').srcObject.getVideoTracks()[0].stop());
      const back1 = await waitAttr('recoveries', '1', 6000);
      const text1 = (await readGuide(page)).text;
      record('lifecycle/摄像头被结束后自动重开', back1 !== null && (await attr('camera')) === 'live', back1 !== null ? `${back1.toFixed(1)}s 恢复；之后的指令「${text1}」` : '6 秒内未恢复');

      // 2. 画面停住但 track 仍是 live
      const t2 = Date.now();
      await page.evaluate(() => document.querySelector('video.g-source').pause());
      const back2 = await waitAttr('recoveries', '2', 8000);
      record('lifecycle/画面冻结约 2.5 秒后发现并重开', back2 !== null && back2 >= 2.2, back2 !== null ? `冻结后 ${((Date.now() - t2) / 1000).toFixed(1)}s 内恢复（判定阈值 2.5s）` : '8 秒内未发现');

      // 3. 摄像头被占用：自动重试失败后停下，等用户点重试
      await page.evaluate(() => {
        window.__camBlocked = true;
        document.querySelector('video.g-source').srcObject.getVideoTracks()[0].stop();
      });
      const failedAt = await waitAttr('camera', 'failed', 8000);
      await page.waitForTimeout(300);
      await page.screenshot({ path: join(OUT, 'camera-failed.png') });
      const overlay = await page.locator('.g-interrupt').innerText();
      const waitingText = (await readGuide(page)).text;
      record('lifecycle/重试 3 次仍失败时提示并提供重试按钮', failedAt !== null && /重新打开摄像头/.test(overlay), failedAt !== null ? `${failedAt.toFixed(1)}s 停止自动重试；提示「${overlay.split('\n')[0]}」` : '未进入失败状态');
      record('lifecycle/中断期间撤下旧指令', waitingText === '等摄像头恢复', `指令区「${waitingText}」`);
      await page.evaluate(() => (window.__camBlocked = false));
      await page.getByRole('button', { name: '重新打开摄像头' }).click();
      const back3 = await waitAttr('recoveries', '3', 6000);
      record('lifecycle/点重试后恢复', back3 !== null && (await page.locator('.g-interrupt').isHidden()), back3 !== null ? `${back3.toFixed(1)}s 恢复` : '未恢复');

      // 4. 达标开始计时的瞬间切到后台，2.5 秒后回来
      await page.evaluate(() => {
        const flash = document.querySelector('.g-flash');
        window.__burstAt = null;
        new MutationObserver(() => {
          if (flash.classList.contains('go') && window.__burstAt === null) window.__burstAt = performance.now();
        }).observe(flash, { attributes: true });
      });
      pitchNow = targetPitch;
      await page.evaluate(
        () =>
          new Promise((resolve) => {
            const btn = document.querySelector('.shutter');
            const poll = () => {
              if (btn.classList.contains('ready')) {
                window.__setVisibility('hidden');
                resolve(null);
              } else requestAnimationFrame(poll);
            };
            poll();
          }),
      );
      await page.waitForTimeout(2500);
      const hidden = await page.evaluate(() => ({ burst: window.__burstAt, hash: location.hash, wake: { ...window.__wake } }));
      record('lifecycle/后台期间不连拍、常亮锁被系统释放', hidden.burst === null && hidden.hash.startsWith('#/guide') && hidden.wake.active === 0, `连拍 ${hidden.burst === null ? '无' : '有'}；持有常亮锁 ${hidden.wake.active}`);
      const visibleAt = await page.evaluate(() => {
        window.__setVisibility('visible');
        return performance.now();
      });
      await page.waitForTimeout(200);
      const resumed = await page.evaluate(() => ({ ...window.__wake }));
      record('lifecycle/回到前台重新申请常亮锁', resumed.requests === 2 && resumed.active === 1, `共申请 ${resumed.requests} 次，持有 ${resumed.active}`);
      await watch(page, 10000, (s) => s.hash.startsWith('#/review'));
      const after = await page.evaluate(() => ({ burst: window.__burstAt, wake: { ...window.__wake } }));
      const delay = after.burst === null ? null : after.burst - visibleAt;
      record('lifecycle/回来后重新保持满 600ms 才连拍', delay !== null && delay >= 580, delay !== null ? `回到前台 ${Math.round(delay)}ms 后连拍` : '未连拍');
      record('lifecycle/离开取景页释放常亮锁', after.wake.active === 0, `持有 ${after.wake.active}`);
    } finally {
      clearInterval(stream);
    }
  });
  record('lifecycle/无页面错误', errors.length === 0, errors.join('; ') || '无');
}

/** 从复盘页导出现场记录，在 Node 里离线回放并核对 */
async function exportAndReplay(page, label) {
  const btn = page.getByRole('button', { name: /导出记录/ });
  await btn.waitFor({ timeout: 5000 });
  const [download] = await Promise.all([page.waitForEvent('download'), btn.click()]);
  const file = join(OUT, `${label}.pstrace`);
  await download.saveAs(file);
  const raw = readFileSync(file);
  const trace = parseTrace(isGzip(raw) ? gunzipSync(raw) : raw);
  const r = replayTrace(trace);
  record(`record-replay/${label}：导出`, isGzip(raw) && r.frames > 10, `${download.suggestedFilename()}，${(raw.length / 1024).toFixed(0)} KB（gzip），${r.duration.toFixed(1)} 秒、${r.frames} 帧、${r.steps} 步`);
  record(
    `record-replay/${label}：离线回放与现场逐步一致`,
    r.divergence === null && r.visionDelta === 0 && r.bursts.length >= 1,
    r.divergence ? `第 ${r.divergence.index + 1} 步起不同（${r.divergence.field}）：现场「${r.divergence.recorded.text}」回放「${r.divergence.replayed.text}」` : `视觉重算误差 ${r.visionDelta}；首次锁定 ${r.lockedAt === null ? '无（罗盘可信，直接用陀螺仪）' : r.lockedAt.toFixed(1) + 's'}，连拍 ${r.bursts.map((x) => x.toFixed(1) + 's').join('、')}`,
  );
  return file;
}

async function recordReplay(pw, base) {
  let siteFile = null;
  const errors = await withBrowser(pw, join(FIX, 'pan-to-target.mjpeg'), async (page) => {
    // 现场模式：真实照片作参考、伪造摄像头转到位、没有传感器（画面比对 + 视觉里程计，Worker 计算）
    await importPhoto(page, base);
    await page.getByRole('button', { name: '到现场照着拍' }).click();
    await page.getByRole('button', { name: '开始', exact: true }).click();
    await page.getByRole('button', { name: '开始记录' }).click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(OUT, 'recording.png'), fullPage: true });
    const rec = await page.evaluate(() => ({ badge: !document.querySelector('.g-rec')?.hidden, diag: document.querySelector('.diag')?.textContent ?? '' }));
    record('record-replay/记录中显示 REC 与诊断信息', rec.badge && /Worker/.test(rec.diag), `REC ${rec.badge ? '显示' : '未显示'}；诊断「${rec.diag}」`);
    const tl = await watch(page, 40000, (s) => s.hash.startsWith('#/review'));
    if (!tl[tl.length - 1]?.hash.startsWith('#/review')) throw new Error(`现场未连拍：${fmt(tl)}`);
    await page.waitForTimeout(800);
    await page.locator('.rv-trace').scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(OUT, 'review-trace.png') });
    siteFile = await exportAndReplay(page, 'site');

    // 模拟现场：有姿态数据，走陀螺仪一致性锁定的分支
    await page.goto(`${base}/?t=${encodeURIComponent(NOW)}#/guide/golden-hour-bridge?mode=sim&auto=1&seed=5`);
    await page.getByRole('button', { name: '开始记录' }).click();
    const tl2 = await watch(page, 40000, (s) => s.hash.startsWith('#/review'));
    if (!tl2[tl2.length - 1]?.hash.startsWith('#/review')) throw new Error(`模拟现场未连拍：${fmt(tl2)}`);
    await page.waitForTimeout(800);
    await exportAndReplay(page, 'sim');
  });
  record('record-replay/无页面错误', errors.length === 0, errors.join('; ') || '无');
  if (siteFile) {
    // 命令行工具：同一份记录，退出码 0 表示逐步一致
    let out = '';
    let code = 0;
    try {
      out = execFileSync(process.execPath, [join(ROOT, 'scripts/replay.ts'), siteFile], { encoding: 'utf8' });
    } catch (e) {
      code = e.status ?? 1;
      out = String(e.stdout ?? '');
    }
    record('record-replay/npm run replay 命令行', code === 0 && out.includes('逐步一致'), `退出码 ${code}；${out.split('\n').find((l) => l.includes('首次锁定'))?.trim() ?? ''}`);
  }
}

/** 在页面里独立测量 rAF 间隔（用户看到的卡顿），不依赖应用自己的统计 */
/** 模拟现场里由虚拟游客操作，指令文字匹配 pattern 的那一刻手动按快门（pattern 为 null 时等它自动连拍） */
async function simShot(page, base, cardId, pattern) {
  await page.goto(`${base}/?t=${encodeURIComponent(NOW)}#/guide/${cardId}?mode=sim&auto=1&seed=9`);
  let pressed = false;
  const tl = await watch(page, 60000, (s) => {
    if (pattern && !pressed && pattern.test(s.text)) {
      pressed = true;
      void page.getByRole('button', { name: '手动拍照' }).click();
    }
    return s.hash.startsWith('#/review');
  });
  if (!tl[tl.length - 1]?.hash.startsWith('#/review')) throw new Error(`${cardId} 没有进入复盘：${fmt(tl)}`);
  if (pattern && !pressed) throw new Error(`${cardId} 没有等到「${pattern.source}」就自动连拍了`);
}

const stageState = (page) =>
  page.locator('.rv-stage').evaluate((el) => ({
    view: el.dataset.view,
    fit: el.dataset.fit ?? 'cover',
    notes: Number(el.dataset.notes ?? 0),
    role: el.getAttribute('role'),
    value: Number(el.getAttribute('aria-valuenow')),
    clip: el.querySelector('.rv-ref')?.style.clipPath ?? '',
    opacity: Number(el.querySelector('.rv-ref')?.style.opacity ?? 1),
    marks: !el.querySelector('.rv-marks')?.hidden,
    shot: el.querySelector('.rv-shot')?.getAttribute('src')?.length ?? 0,
  }));

async function reviewCompare(pw, base) {
  const errors = await withBrowser(pw, null, async (page) => {
    // —— 拍对了：进场动画、拖动、叠影、键盘、只看照片、标注开关、切换连拍 ——
    await simShot(page, base, 'golden-hour-bridge', null);
    const intro = [];
    for (let i = 0; i < 14; i++) {
      intro.push((await stageState(page)).value);
      await page.waitForTimeout(90);
    }
    const settled = await stageState(page);
    const rising = intro[0] < 50 && intro.every((v, i) => i === 0 || v >= intro[i - 1]);
    record('review-compare/进场时分割线从左扫到中间', rising && settled.value === 50 && settled.view === 'split', `分割线 ${intro.join('→')}`);
    const legend = await page.locator('.rv-legend').innerText();
    record('review-compare/拍对了：没有差异读数，图例说明基本重合', settled.notes === 0 && /基本重合/.test(legend) && /示意参考图/.test(legend), legend.replace(/\n+/g, ' / '));
    await page.screenshot({ path: join(OUT, 'review-compare.png') });

    const box = await page.locator('.rv-stage').boundingBox();
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.6, { steps: 8 });
    await page.mouse.up();
    const dragged = await stageState(page);
    record('review-compare/拖动分割线：参考图露出到手指位置', dragged.value === 75 && /inset\(0(px)? 25% 0(px)? 0(px)?\)/.test(dragged.clip), `aria-valuenow ${dragged.value}，clip-path ${dragged.clip}`);

    await page.getByRole('button', { name: '叠影' }).click();
    await page.locator('.rv-stage').focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    const onion = await stageState(page);
    await page.screenshot({ path: join(OUT, 'review-compare-onion.png') });
    record('review-compare/叠影：键盘调参考图透明度', onion.view === 'onion' && onion.role === 'slider' && onion.value === 35 && Math.abs(onion.opacity - 0.35) < 1e-9 && onion.clip === 'none', `不透明度 ${onion.opacity}，aria-valuenow ${onion.value}`);

    await page.getByRole('button', { name: '只看照片' }).click();
    await page.getByRole('button', { name: '标注' }).click();
    const photo = await stageState(page);
    record('review-compare/只看照片：隐藏参考与标注，画框不再是滑块', photo.opacity === 0 && !photo.marks && photo.role === null, JSON.stringify(photo));
    // 模拟器里人和手机都静止时连拍的几张像素完全一样，所以核对「大图就是第 3 张缩略图、第 3 个按钮被选中」
    await page.getByRole('button', { name: '第 3 张' }).click();
    const shown = await page.locator('.rv-shot').getAttribute('src');
    const thumb = await page.locator('.rv-strip button').nth(2).locator('img').getAttribute('src');
    const selected = await page.locator('.rv-strip button.on').getAttribute('aria-label');
    record('review-compare/切换连拍里的另一张', shown === thumb && selected === '第 3 张' && photo.shot > 0, `选中 ${selected}，大图${shown === thumb ? '与缩略图一致' : '不一致'}`);

    // —— 拍偏了：人还离得远、偏左，箭头和读数要说出来 ——
    await simShot(page, base, 'long-legs', /往前走约 2\.\d 米/);
    await page.waitForTimeout(1300);
    const off = await stageState(page);
    const offLegend = await page.locator('.rv-legend').innerText();
    await page.getByRole('button', { name: '叠影' }).click();
    await page.waitForTimeout(250);
    await page.locator('.rv-stage').screenshot({ path: join(OUT, 'review-compare-off.png') });
    const moveShown = await page.locator('.rv-key', { hasText: '人物该挪的方向' }).isVisible();
    record('review-compare/拍偏了：标出人物太小、该往哪挪', off.notes > 0 && /人物小了 \d+%/.test(offLegend) && moveShown, offLegend.replace(/\n+/g, ' / '));

    // —— 横竖拍反：模拟器开局是横着的，马上按快门 ——
    await page.goto(`${base}/?t=${encodeURIComponent(NOW)}#/guide/long-legs?mode=sim&seed=5`);
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: '手动拍照' }).click();
    await page.waitForFunction(() => location.hash.startsWith('#/review'), null, { timeout: 20000 });
    await page.waitForTimeout(1300);
    const flipped = await stageState(page);
    const flipLegend = await page.locator('.rv-legend').innerText();
    await page.locator('.rv-stage').screenshot({ path: join(OUT, 'review-compare-flipped.png') });
    record('review-compare/横竖拍反：参考图完整显示，只提示横竖', flipped.fit === 'contain' && /横竖拍反了：这个机位要竖着拍/.test(flipLegend) && !/基本重合/.test(flipLegend), flipLegend.replace(/\n+/g, ' / '));
  });
  record('review-compare/无页面错误', errors.length === 0, errors.join('; ') || '无');
}

async function measureJank(page, ms) {
  return page.evaluate(
    (dur) =>
      new Promise((resolve) => {
        const gaps = [];
        let last = performance.now();
        const t0 = last;
        const loop = (t) => {
          gaps.push(t - last);
          last = t;
          if (t - t0 < dur) requestAnimationFrame(loop);
          else {
            gaps.sort((a, b) => a - b);
            const q = (k) => gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * k))];
            resolve({ frames: gaps.length, fps: gaps.length / (dur / 1000), p50: q(0.5), p95: q(0.95), max: gaps[gaps.length - 1], over50: gaps.filter((g) => g > 50).length });
          }
        };
        requestAnimationFrame(loop);
      }),
    ms,
  );
}

async function perfAB(pw, base) {
  const rows = {};
  for (const [label, qs] of [
    ['主线程', '&vision=inline&pose=inline'],
    ['Worker', ''],
  ]) {
    const errors = await withBrowser(pw, join(FIX, 'pan-swing.mjpeg'), async (page) => {
      await importPhoto(page, base);
      await page.getByRole('button', { name: '到现场照着拍' }).click();
      // 导入的机位存在 sessionStorage 里；带上配置参数重新载入取景页（应用从查询串读取）
      const url = new URL(page.url());
      await page.goto(`${url.origin}/?t=${encodeURIComponent(NOW)}${qs}${url.hash}`);
      // 主线程长任务（超过 50ms 的 JS 执行）：模型加载与预热在主线程时会出现一个近 3 秒的长任务
      await page.evaluate(() => {
        window.__longtasks = [];
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) window.__longtasks.push(e.duration);
        }).observe({ type: 'longtask' });
      });
      await page.getByRole('button', { name: '开始', exact: true }).click();
      // 模型加载 + 预热期间单独记：Worker 模式下它不该占用主线程
      const warm = await measureJank(page, 4000);
      const t0 = Date.now();
      while (Date.now() - t0 < 30000 && !(await page.evaluate(() => document.querySelector('.guide')?.dataset.pose?.startsWith('ready')))) await page.waitForTimeout(200);
      await page.waitForTimeout(1500);
      const steady = await measureJank(page, 5000);
      const app = JSON.parse((await page.evaluate(() => document.querySelector('.guide')?.dataset.perf)) ?? '{}');
      const pose = await page.evaluate(() => document.querySelector('.guide')?.dataset.pose);
      const longtasks = await page.evaluate(() => window.__longtasks);
      rows[label] = { warm, steady, app, pose, longtask: { count: longtasks.length, total: longtasks.reduce((x, y) => x + y, 0), max: Math.max(0, ...longtasks) } };
    });
    record(`perf/${label}：无页面错误`, errors.length === 0, errors.join('; ') || '无');
  }
  const a = rows['主线程'];
  const b = rows['Worker'];
  const fmtRow = (r) => `rAF p95 ${r.steady.p95.toFixed(0)}ms、最长 ${r.steady.max.toFixed(0)}ms、超过 50ms 的帧 ${r.steady.over50}；应用统计 每帧 p95 ${r.app.stepP95}ms、人体 ${r.app.poseP50}ms（${r.app.pose}）、视觉 ${r.app.visionP50}ms（${r.app.vision}）`;
  console.log(`      主线程：${fmtRow(a)}\n      Worker：${fmtRow(b)}`);
  record('perf/Worker 模式确实在 Worker 里运行', b.app.vision === 'worker' && b.app.pose === 'worker' && a.app.vision === 'inline' && a.app.pose === 'inline', `Worker 配置 ${b.pose}；对照配置 ${a.pose}`);
  record('perf/稳定取景时主线程每帧耗时 p95 降到三分之一以下', b.app.stepP95 * 3 < a.app.stepP95, `${a.app.stepP95}ms → ${b.app.stepP95}ms`);
  record('perf/稳定取景时画面卡顿（rAF 间隔超过 50ms 的帧）减少', b.steady.over50 < a.steady.over50 && b.steady.p95 < a.steady.p95, `超过 50ms：${a.steady.over50} → ${b.steady.over50}；rAF p95 ${a.steady.p95.toFixed(0)} → ${b.steady.p95.toFixed(0)}ms`);
  // 只断言主线程上的 JS：无头浏览器用软件渲染 WebGL，Worker 预热编译着色器时会拖住共用的 GPU 进程，
  // 合成也跟着停顿几百毫秒（没有主线程长任务），这一项随机器负载波动，只作参考输出
  record(
    'perf/模型加载预热不再占用主线程',
    b.longtask.total < a.longtask.total / 5,
    `主线程长任务 ${a.longtask.count} 个共 ${a.longtask.total.toFixed(0)}ms（最长 ${a.longtask.max.toFixed(0)}ms）→ ${b.longtask.count} 个共 ${b.longtask.total.toFixed(0)}ms；参考：加载期间最长一帧 ${a.warm.max.toFixed(0)} → ${b.warm.max.toFixed(0)}ms`,
  );
  writeFileSync(join(OUT, 'perf.json'), JSON.stringify(rows, null, 2));
}

/** 浏览页：光带、班次表、站位图。读的都是用户看得到的文字和画面像素 */
async function browse(pw, base) {
  const errors = await withBrowser(pw, null, async (page) => {
    // 翻牌字里给读屏软件的全文
    const rows = () => page.locator('.bd-row:not([hidden])').evaluateAll((els) => els.map((el) => [...el.querySelectorAll('.flap > .visually-hidden')].map((x) => x.textContent)));
    const clock = () => page.locator('.rd-time > .visually-hidden').textContent();
    const shown = () => page.locator('.rd-time .fl-cells').evaluate((el) => el.textContent);
    // 舞台左上部天空的平均颜色：用来确认画面真的跟着时间变
    const sky = () => page.locator('.scene-stage canvas').evaluate((c) => { const d = c.getContext('2d').getImageData(c.width * 0.05, c.height * 0.25, 20, 20).data; const m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) m[k] += d[i + k] / (d.length / 4); return m.map(Math.round); });
    await page.goto(`${base}/?t=${encodeURIComponent(NOW)}#/`);
    await page.locator('.bd-row').first().waitFor();
    await page.waitForTimeout(400);
    const first = await rows();
    record('browse/班次按多久能拍排序', first.length === 9 && first[0][1] === '桥塔竖构图 · 全身' && first[0][2].startsWith('还剩') && first[1][1] === '大长腿 · 大桥塔楼' && first[1][2] === '6 分钟后', first.slice(0, 3).map((r) => r.join(' ')).join('；'));
    await page.screenshot({ path: join(OUT, 'browse-home.png') });

    await page.getByRole('button', { name: /曼哈顿晨光/ }).click();
    await page.waitForTimeout(2200);
    const dawn = await sky();
    const picked = [await clock(), await page.locator('.rd-text').innerText()];
    record('browse/点一班，时间跑到那一班的正中间', picked[0] === '07:16' && (await shown()) === '07:16' && picked[1].includes('还剩') && (await page.locator('.ribbon.hit').count()) === 1, picked.join('，').replace(/\n+/g, ' '));

    // 用滚动模拟手指拨动光带：往后拨 5 小时
    await page.locator('.lr-scroll').evaluate((el) => { el.scrollLeft += 5 * 46; });
    await page.waitForTimeout(700);
    const noon = await sky();
    const later = await rows();
    const basis = await page.locator('.bd-basis').textContent();
    record('browse/拨动光带，画面与班次跟着变', /^12:1\d$/.test(await clock()) && Math.hypot(...noon.map((v, i) => v - dawn[i])) > 40 && JSON.stringify(later) !== JSON.stringify(first) && basis.includes('为准'), `${await clock()}；天空 ${dawn} → ${noon}；${basis}`);

    // 连续拨动时读数必须一直清楚：逐帧抽查，显示的字与真实时刻一致，且没有翻到一半的牌
    const blurred = await page.locator('.lr-scroll').evaluate((el) => new Promise((ok) => {
      let n = 0;
      let bad = 0;
      const step = () => {
        el.scrollLeft -= 3;
        const f = document.querySelector('.rd-time');
        if (n > 5 && (f.querySelector('.fl-cells').textContent !== f.querySelector('.visually-hidden').textContent || [...f.querySelectorAll('i')].some((c) => c.getAnimations().length))) bad++;
        if (n++ < 60) requestAnimationFrame(step);
        else ok(bad);
      };
      requestAnimationFrame(step);
    }));
    await page.waitForTimeout(400);
    record('browse/拨动过程中读数始终清楚', blurred === 0, `60 帧里 ${blurred} 帧看不清`);

    await page.locator('.lr-scroll').focus();
    const before = await clock();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    const after = await clock();
    const min = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
    record('browse/键盘可以拨时间', min(after) - min(before) === 10 && (await page.locator('.lr-scroll').getAttribute('aria-valuetext')).startsWith(after), `${before} → ${after}`);

    await page.getByRole('button', { name: '回到此刻' }).click();
    await page.waitForTimeout(1900);
    record('browse/回到此刻', (await clock()) === '15:40' && (await page.locator('.rd-when').textContent()).includes('此刻') && (await page.locator('.rd-back').isHidden()), `${await clock()} ${await page.locator('.rd-when').textContent()}`);

    await page.getByRole('button', { name: '上海', exact: true }).click();
    await page.waitForTimeout(600);
    const sh = await rows();
    record('browse/按城市筛选', sh.length === 3 && (await clock()) === '04:40', `${sh.length} 班，当地 ${await clock()}`);

    await page.getByRole('button', { name: '全部', exact: true }).click();
    await page.getByRole('button', { name: /大长腿 · 大桥塔楼/ }).click();
    await page.getByRole('link', { name: '看机位' }).click();
    await page.locator('.stg').first().waitFor();
    await page.waitForTimeout(400);
    const figure = [await page.locator('.stg').first().getAttribute('aria-label'), await page.locator('.stg-cap').last().textContent()];
    await page.getByRole('button', { name: '此刻', exact: true }).click();
    await page.waitForTimeout(1500);
    const nowLight = [await clock(), await page.locator('.rd-text').innerText()];
    record('browse/站位图与光线说明', figure[0].includes('离地 0.5 米') && figure[0].includes('1.1 米') && figure[1].startsWith('光从') && nowLight[0] === '15:40' && nowLight[1].includes('光线不对'), `${figure.join('；')}；${nowLight.join(' ')}`);
    await page.screenshot({ path: join(OUT, 'browse-card.png'), fullPage: true });

    // 窄屏：任何一页都不能横向溢出
    await page.setViewportSize({ width: 340, height: 700 });
    const over = [];
    const small = [];
    for (const hash of ['#/', '#/spot/golden-gate', '#/card/sunset-silhouette', '#/card/tower-portrait', '#/import', '#/field']) {
      await page.goto(`${base}/?t=${encodeURIComponent(NOW)}${hash}`);
      await page.waitForTimeout(350);
      const px = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      // 手指点得准的下限是 44 像素；只查新设计的三页，其余页面由 P07 统一
      if (/^#\/(spot|card|$)/.test(hash)) small.push(...(await page.evaluate(() => [...document.querySelectorAll('a, button')].filter((el) => el.checkVisibility() && el.getBoundingClientRect().height < 43.5).map((el) => `${el.textContent.trim().slice(0, 10)} ${Math.round(el.getBoundingClientRect().height)}px`))));
      if (px > 0) over.push(`${hash} 溢出 ${px}px`);
    }
    record('browse/340 像素宽不横向溢出', over.length === 0, over.join('；') || '6 个页面');
    record('browse/可点击区域不小于 44 像素', small.length === 0, small.join('；') || '首页、景点页、机位卡');
  });
  record('browse/无页面错误', errors.length === 0, errors.join('；') || '无');
}

const SCENARIOS = { browse, 'sim-autopilot': simAutopilot, 'site-pan': sitePan, 'site-off': siteOff, 'site-compass': siteCompass, 'practice-sensor': practiceSensor, lifecycle, 'record-replay': recordReplay, 'review-compare': reviewCompare, field, perf: perfAB };

prepareFixtures();
const pw = await loadPlaywright();
const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: Number(process.env.E2E_PORT ?? 5190) } });
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
try {
  for (const [name, run] of Object.entries(SCENARIOS)) {
    if (only && only !== name) continue;
    console.log(`\n== ${name} ==`);
    try {
      await run(pw, base);
    } catch (e) {
      record(`${name}/运行`, false, e instanceof Error ? e.message.split('\n')[0] : String(e));
    }
  }
} finally {
  await server.close();
}
const failed = results.filter((r) => !r.ok);
writeFileSync(join(OUT, 'report.json'), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} 项通过；截图与报告在 e2e/out/`);
process.exit(failed.length ? 1 : 0);
