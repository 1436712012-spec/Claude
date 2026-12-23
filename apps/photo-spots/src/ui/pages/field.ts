// 真机实测台：在手机上依次完成「体检 → 定标 → 四段动作 → 导出」。
// 定标是关键：先在原地拍一张当参考图，同时记下罗盘读数，之后每一段动作的正确结果就都是已知的，
// 不需要特定景点，也不靠人回忆当时的指令对不对。结果只存本机，导出由用户发起。
import { alignEdges, edgeMap, edgePoints, prepareLive } from '../../engine/align.ts';
import { DRILLS, type Drill } from '../../engine/drill.ts';
import { analyzeReference } from '../../engine/reference.ts';
import { quantizeGray } from '../../engine/vision.ts';
import { CameraError, openCamera, type CameraHandle } from '../../platform/camera.ts';
import { clearRuns, listRuns, type FieldRun } from '../../platform/field-store.ts';
import { grabGray, snapshot } from '../../platform/frames.ts';
import { OrientationSensor, requestOrientationPermission } from '../../platform/sensors.ts';
import { deliverFiles, formatSize } from '../../platform/trace-io.ts';
import { h, mount } from '../dom.ts';
import { latestFieldRef, saveImported } from '../state.ts';
import { backBar } from './browse.ts';

/** 场景独特程度低于它时，引导无法区分「对上了」和「像而已」，定标照应换一处（与 engine/fusion.ts 的 LEAD_MIN 一致） */
const LEAD_OK = 0.02;
const HEADING_LABEL = { absolute: '绝对朝向（罗盘）', relative: '相对朝向（无罗盘零点）', calibrated: '已校准', none: '没有读数' };
const time = (t: number) => new Date(t).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });

export function fieldPage(root: HTMLElement): () => void {
  let disposed = false;
  let cam: CameraHandle | null = null;
  let sensor: OrientationSensor | null = null;
  let timer = 0;

  // —— 第一步：体检与定标 ——
  const view = h('div', { class: 'fd-view' });
  const checks = h('div', { class: 'fd-checks' });
  const hint = h('p', { class: 'muted small' });
  const openBtn = h('button', { class: 'btn', onclick: () => void begin() }, '打开摄像头体检');
  const snapBtn = h('button', { class: 'btn', hidden: true, onclick: () => capture() }, '拍下定标照');
  const drillList = h('div', { class: 'fd-drills' });
  const results = h('div');

  const row = (label: string, ok: boolean | null, text: string) => h('div', { class: `fd-check ${ok === null ? '' : ok ? 'ok' : 'bad'}` }, h('span', null, label), h('b', null, text));

  function stop() {
    clearInterval(timer);
    cam?.stop();
    sensor?.stop();
    cam = null;
    sensor = null;
  }

  async function begin() {
    openBtn.setAttribute('disabled', '');
    hint.textContent = '';
    // iOS 的方向传感器权限必须在点击事件里申请
    const orientationOk = await requestOrientationPermission();
    try {
      cam = await openCamera();
    } catch (e) {
      hint.textContent = e instanceof CameraError ? e.message : String(e);
      openBtn.removeAttribute('disabled');
      return;
    }
    if (disposed) return stop();
    if (orientationOk) {
      sensor = new OrientationSensor(0);
      sensor.start();
    }
    view.replaceChildren(cam.video);
    openBtn.hidden = true;
    openBtn.removeAttribute('disabled');
    snapBtn.hidden = false;
    hint.textContent = '找一处轮廓清楚、远一些的景（楼群、树和天空的边界），横拿竖拿都行，拍下定标照。之后四段动作都站在这个位置、用同样的拿法。';
    timer = window.setInterval(inspect, 400);
    inspect();
  }

  function inspect() {
    if (!cam) return;
    const r = sensor?.read() ?? null;
    const hz = sensor?.rate() ?? 0;
    const nav = navigator as Navigator & { wakeLock?: unknown };
    checks.replaceChildren(
      row('摄像头', true, `${cam.video.videoWidth}×${cam.video.videoHeight}`),
      row('方向传感器', !!r, r ? `${HEADING_LABEL[r.source]}，每秒 ${hz} 次` : HEADING_LABEL.none),
      row('当前朝向', r ? r.trusted : null, r ? `${Math.round(r.attitude.heading)}° 仰角 ${Math.round(r.attitude.pitch)}°` : '—'),
      row('屏幕常亮', !!nav.wakeLock, nav.wakeLock ? '支持' : '不支持，实测时请把自动锁屏调长'),
      row('后台计算', typeof Worker !== 'undefined', typeof Worker !== 'undefined' ? '支持' : '不支持，会在主线程计算'),
    );
  }

  function capture() {
    if (!cam) return;
    const aspect = cam.aspect();
    const gray = grabGray(cam.video, aspect >= 1 ? 200 : Math.round(200 * aspect), aspect);
    // 与取景页分析用的画面同样大小：在这一帧上自己比自己，看这处景在同一画面里有没有势均力敌的「替身」
    const live = grabGray(cam.video, 96, aspect);
    if (!gray || !live) return;
    quantizeGray(live);
    const self = alignEdges(edgePoints(edgeMap(live), live.w, live.h), prepareLive(live));
    const lead = self.lead ?? 0;
    const analysis = analyzeReference(gray, null, 1);
    const points = analysis.sceneEdges.length / 2;
    if (points < 60 || lead < LEAD_OK) {
      hint.textContent = points < 60 ? '画面里的轮廓太少，引导没有东西可比。换一处有清楚边界的景再拍。' : '这处景有很多重复的结构（例如整面相同的窗户），引导分不清对准了哪一格。换一处再拍。';
      hint.className = 'warn small';
      return;
    }
    const r = sensor?.read() ?? null;
    // 重力给出了真实仰角：既能检查地平线有没有认错，也用它代替推算值，免得一处误认让四段动作全部作废
    const pitchError = r && analysis.pitch !== null ? analysis.pitch - r.attitude.pitch : null;
    const at = Date.now();
    const saved = saveImported({
      id: `imp-${at.toString(36)}`,
      title: `定标照 ${time(at)}`,
      image: snapshot(cam.video, aspect, 640).toDataURL('image/jpeg', 0.8),
      link: null,
      platform: null,
      lens: 1,
      analysis: { ...analysis, pitch: r ? r.attitude.pitch : analysis.pitch, sceneEdges: Array.from(analysis.sceneEdges) },
      stand: null,
      field: { truthHeading: r && r.source !== 'relative' ? r.attitude.heading : null, lead, pitchError },
    });
    if (!saved) {
      hint.textContent = '浏览器存储已满，无法保存定标照';
      return;
    }
    stop();
    showRef();
    void renderDrills();
  }

  function showRef(): boolean {
    const ref = latestFieldRef();
    if (!ref) return false;
    view.replaceChildren(h('img', { src: ref.image, alt: '定标照' }));
    const t = ref.field!.truthHeading;
    const pe = ref.field!.pitchError;
    checks.replaceChildren(
      row('定标照', true, ref.title.replace('定标照 ', '')),
      row('场景独特程度', true, ref.field!.lead >= LEAD_OK * 2 ? '高' : '够用'),
      row('正确方向', t === null ? null : true, t === null ? '手机不给罗盘读数，只核对动作的对错' : `罗盘 ${Math.round(t)}°，用来核对锁定的方向`),
      row('地平线推算', pe === null ? null : Math.abs(pe) <= 6, pe === null ? '没有地平线或没有传感器，不核对' : Math.abs(pe) <= 3 ? `与重力一致（差 ${Math.abs(pe).toFixed(1)}°）` : `与重力差 ${Math.abs(pe).toFixed(1)}°${Math.abs(pe) > 6 ? '，可能认错了地平线' : ''}`),
    );
    hint.className = 'muted small';
    hint.textContent = '换了位置就要重新定标。';
    snapBtn.hidden = true;
    openBtn.hidden = false;
    openBtn.textContent = '重新定标';
    openBtn.classList.add('ghost');
    return true;
  }

  // —— 第二步：四段动作 ——
  let runs: FieldRun[] = [];

  async function renderDrills() {
    try {
      runs = await listRuns();
    } catch {
      runs = [];
    }
    if (disposed) return;
    const ref = latestFieldRef();
    drillList.replaceChildren(...DRILLS.map((d, i) => drillCard(d, i, ref?.id ?? null)));
    renderResults();
  }

  function drillCard(d: Drill, i: number, refId: string | null) {
    const mine = runs.filter((r) => r.drill === d.id);
    const last = mine[0];
    return h(
      'article',
      { class: `fd-drill ${last ? (last.verdict.pass ? 'pass' : 'fail') : ''}`, 'data-drill': d.id },
      h('header', null, h('span', { class: 'fd-no' }, String(i + 1)), h('strong', null, d.title), last ? h('em', null, last.verdict.pass ? '通过' : '不通过') : null),
      h('ol', null, ...d.steps.map((s) => h('li', null, s))),
      h('p', { class: 'muted small' }, `正确的结果：${d.expect}。`),
      last
        ? h(
            'ul',
            { class: 'fd-verdict' },
            ...last.verdict.checks.map((c) => h('li', { class: c.ok ? 'ok' : 'bad' }, `${c.name}：${c.detail}`)),
          )
        : null,
      refId
        ? h('a', { class: last ? 'btn small ghost' : 'btn small', href: `#/guide/${refId}?mode=site&drill=${d.id}` }, last ? `再做一次（已做 ${mine.length} 次）` : '开始这一段')
        : h('span', { class: 'muted small' }, '先完成第一步的定标'),
    );
  }

  // —— 第三步：导出 ——
  function summaryText(): string {
    const d = runs[0].device;
    const p = d.perf ?? {};
    const lines = [
      `设备：${d.userAgent}`,
      `摄像头 ${d.camera}；${HEADING_LABEL[d.heading]}，每秒 ${d.sensorHz} 次；常亮 ${d.wakeLock}；地平线推算误差 ${d.pitchError === null ? '—' : `${d.pitchError.toFixed(1)}°`}`,
      `每帧 p95 ${p.stepP95 ?? '—'}ms；视觉 ${p.visionP50 ?? '—'}ms（${p.vision ?? '—'}）；人体 ${p.poseP50 ?? '—'}ms（${p.pose ?? '—'}）`,
      '',
    ];
    for (const r of [...runs].reverse()) {
      const m = r.verdict.metrics;
      const title = DRILLS.find((x) => x.id === r.drill)?.title ?? r.drill;
      lines.push(`${time(r.at)} ${title}：${r.verdict.pass ? '通过' : '不通过'}；锁定 ${m.lockedAt === null ? '无' : `${m.lockedAt.toFixed(1)}s`}${m.lockError === null ? '' : `，误差 ${m.lockError.toFixed(1)}°`}`);
      for (const c of r.verdict.checks) if (!c.ok) lines.push(`  不通过：${c.name}：${c.detail}`);
    }
    return lines.join('\n');
  }

  function renderResults() {
    if (!runs.length) {
      results.replaceChildren(h('p', { class: 'muted' }, '做完任意一段后，这里可以导出。'));
      return;
    }
    const size = runs.reduce((s, r) => s + r.blob.size, 0);
    const passed = DRILLS.filter((d) => runs.find((r) => r.drill === d.id)?.verdict.pass).length;
    const pre = h('pre', { class: 'fd-summary' }, summaryText());
    const copy = h('button', { class: 'btn ghost' }, '复制小结');
    copy.addEventListener('click', () => {
      navigator.clipboard?.writeText(pre.textContent ?? '').then(
        () => (copy.textContent = '已复制'),
        () => (copy.textContent = '复制失败，请长按选择下方文字'),
      );
    });
    let armed = false;
    const clear = h('button', { class: 'btn ghost' }, '清空结果');
    clear.addEventListener('click', () => {
      // 记录只存在这台手机上，删掉就没了：点两次才执行
      if (!armed) {
        armed = true;
        clear.textContent = '再点一次确认清空';
        setTimeout(() => ((armed = false), (clear.textContent = '清空结果')), 3000);
        return;
      }
      void clearRuns().then(renderDrills);
    });
    const report = () => ({
      name: 'photo-spots-field-report.json',
      blob: new Blob([JSON.stringify(runs.map(({ blob: _b, ...r }) => r), null, 2)]),
    });
    results.replaceChildren(
      h('p', null, `四段动作里 ${passed} 段最近一次通过；共 ${runs.length} 份记录，${formatSize(size)}。`),
      h('div', { class: 'btn-row' }, h('button', { class: 'btn', onclick: () => deliverFiles([...runs.map((r) => ({ name: r.name, blob: r.blob })), report()]) }, '导出全部记录'), copy, clear),
      pre,
      h('p', { class: 'muted small' }, '记录里有低分辨率的黑白画面（96 像素宽）和传感器读数，没有声音和位置。放进 traces/ 目录后，npm run regress 会用它检查以后的每一次改动。'),
    );
  }

  mount(
    root,
    h(
      'main',
      { class: 'page field' },
      backBar('#/', '首页'),
      h('header', { class: 'fd-head' }, h('div', { class: 'eyebrow' }, 'Field Test'), h('h1', null, '真机实测'), h('p', { class: 'lede' }, '大约五分钟，不需要去景点：窗边、楼下、公园都可以。先拍一张定标照，再按四段动作各做一遍，手机当场判定引导对不对。')),
      h('section', { class: 'panel' }, h('h3', null, '一、体检与定标'), view, checks, hint, h('div', { class: 'btn-row' }, openBtn, snapBtn)),
      h('section', { class: 'panel' }, h('h3', null, '二、四段动作'), drillList),
      h('section', { class: 'panel' }, h('h3', null, '三、导出'), results),
    ),
  );
  showRef();
  void renderDrills();
  return () => {
    disposed = true;
    stop();
  };
}
