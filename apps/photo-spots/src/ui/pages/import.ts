// 导入：粘贴攻略/地图链接、上传攻略截图 → 分析出机位参数 → 「照着这张拍」。
// 不抓取任何平台的内容：链接只用来识别平台和解析地图坐标；画面分析只针对用户自己上传的图片，全部在本机完成。
import type { Lens } from '../../engine/camera.ts';
import { PHONE_HEIGHT_LABEL } from '../../engine/guidance.ts';
import type { Horizon, ReferenceAnalysis } from '../../engine/reference.ts';
import { analyzeReference, targetFromReference } from '../../engine/reference.ts';
import type { LinkInfo } from '../../engine/links.ts';
import { analyzeLink, navigationLinks } from '../../engine/links.ts';
import { grayFromRGBA } from '../../engine/align.ts';
import type { Landmark } from '../../engine/pose.ts';
import { SPOTS } from '../../data/spots.ts';
import { sharedDetector } from '../../platform/pose-detector.ts';
import { h, mount } from '../dom.ts';
import { saveImported } from '../state.ts';
import { drawOverlay } from '../widgets.ts';
import { backBar } from './browse.ts';

/** 模拟的「全网攻略」：演示检索结果的样子，内容均为虚构 */
const MOCK_FEED = [
  { platform: 'YouTube', title: '布鲁克林大桥公园 · 日出机位与曝光设置', stats: '12 万次观看', card: 'manhattan-morning' },
  { platform: 'TikTok', title: '0.5x 蹲拍大长腿：大桥塔楼版', stats: '3.4 万赞', card: 'bridge-legs' },
  { platform: 'Instagram', title: '夏季日落剪影｜曼哈顿天际线', stats: '8,900 赞', card: 'sunset-silhouette' },
  { platform: 'Reddit', title: 'r/sanfrancisco：Battery Spencer 几点去光线最好？', stats: '412 条评论', card: 'golden-hour-bridge' },
  { platform: 'Pinterest', title: '金门大桥竖构图全身照合集', stats: '2,300 次收藏', card: 'tower-portrait' },
  { platform: 'YouTube', title: 'Sunrise silhouettes over San Francisco（2x 长焦）', stats: '5.6 万次观看', card: 'sunrise-city' },
];

export function importPage(root: HTMLElement) {
  let link: LinkInfo | null = null;
  let useCoords = true;
  // 分享文本通常是「标题 + 链接 + 话术」，用 text 而不是 url 类型，避免整段文字被判为无效；inputmode 仍弹出网址键盘
  const linkInput = h('input', { type: 'text', inputmode: 'url', autocomplete: 'off', class: 'input', placeholder: '粘贴 Instagram / TikTok / YouTube / 小红书 链接，或 Google / Apple 地图链接', 'aria-label': '攻略或地图链接' });
  const linkResult = h('div', { class: 'link-result' });
  const recognise = () => {
    link = analyzeLink(linkInput.value);
    linkResult.replaceChildren(...linkView(link, (v) => (useCoords = v)));
  };
  // 边输入边识别：停顿 250ms 再解析，粘贴时立即解析
  let typing = 0;
  linkInput.addEventListener('input', () => {
    clearTimeout(typing);
    typing = window.setTimeout(recognise, 250);
  });
  linkInput.addEventListener('paste', () => setTimeout(recognise, 0));

  // —— 截图分析 ——
  const file = h('input', { type: 'file', accept: 'image/*', id: 'ref-file', class: 'visually-hidden' });
  const drop = h('label', { class: 'drop', for: 'ref-file' }, h('strong', null, '上传攻略截图或照片'), h('span', null, '识别人物姿势、地平线和手机高度，生成可以照着拍的机位'));
  const work = h('div', { class: 'import-work' });
  file.addEventListener('change', () => {
    const f = file.files?.[0];
    if (f) void analyzeFile(f);
  });

  async function analyzeFile(f: File) {
    work.replaceChildren(h('p', { class: 'muted' }, '正在读取图片…'));
    const img = await loadImage(f);
    const long = 1080;
    const k = Math.min(1, long / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = h('canvas', { class: 'imp-canvas', width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    work.replaceChildren(h('p', { class: 'muted' }, '正在识别人物姿势…'));
    let pose: Landmark[] | null = null;
    try {
      const det = await sharedDetector('IMAGE');
      pose = det.detectImage(canvas);
    } catch {
      work.append(h('p', { class: 'warn' }, '人体识别模型加载失败，只分析地平线与场景轮廓。'));
    }
    // 分析用的小图：长边 200 像素
    const sw = canvas.width >= canvas.height ? 200 : Math.round((200 * canvas.width) / canvas.height);
    const sh = canvas.width >= canvas.height ? Math.round((200 * canvas.height) / canvas.width) : 200;
    const small = h('canvas', { width: sw, height: sh });
    const sctx = small.getContext('2d', { willReadFrequently: true })!;
    sctx.drawImage(canvas, 0, 0, sw, sh);
    const gray = grayFromRGBA(sctx.getImageData(0, 0, sw, sh).data, sw, sh);
    let lens: Lens = 1;
    let horizon: Horizon | null | undefined;
    let r: ReferenceAnalysis = analyzeReference(gray, pose, lens);
    const overlay = h('canvas', { class: 'imp-overlay', width: canvas.width, height: canvas.height });
    const params = h('div', { class: 'imp-params' });
    const title = h('input', { class: 'input', value: link?.platform ? `${link.platform.name} 上的机位` : '我导入的机位', 'aria-label': '机位名称' });

    const redraw = () => {
      const target = targetFromReference(r, lens);
      drawOverlay(overlay.getContext('2d')!, overlay.width, overlay.height, target, { thirds: true, ghost: true, box: true, horizon: r.horizon?.y ?? null });
      params.replaceChildren(
        row('画面', r.orientation === 'portrait' ? '竖拍' : '横拍'),
        row('人物', r.subject ? `已识别 · 占画面高 ${Math.round((r.subject.feetBottom - r.subject.headTop) * 100)}%` : '未识别'),
        row('地平线', r.horizon ? `距顶部 ${Math.round(r.horizon.y * 100)}%${Math.abs(r.horizon.angle) > 0.4 ? ` · 倾斜 ${r.horizon.angle.toFixed(1)}°` : ''}` : '未找到（可在图上拖动设定）'),
        row('镜头俯仰', r.pitch === null ? '—' : `${r.pitch > 0 ? '上仰' : '下俯'} ${Math.abs(r.pitch).toFixed(1)}°`),
        row('手机高度', r.cameraHeight === null ? '无法推算' : `约 ${r.cameraHeight.toFixed(2)} 米 · ${PHONE_HEIGHT_LABEL[r.phoneHeight!]}`),
        h(
          'div',
          { class: 'imp-row' },
          h('span', null, '镜头'),
          h(
            'div',
            { class: 'chips' },
            ...([0.5, 1, 2, 3] as Lens[]).map((l) =>
              h('button', {
                class: l === lens ? 'chip on' : 'chip',
                onclick: () => {
                  lens = l;
                  r = analyzeReference(gray, pose, lens, horizon);
                  redraw();
                },
              }, `${l}x`),
            ),
          ),
        ),
        h('ul', { class: 'notes' }, ...r.notes.map((n) => h('li', null, n))),
      );
    };
    // 拖动设定地平线：城市街景常常没有横贯画面的地平线
    let dragging = false;
    const setHorizon = (e: PointerEvent) => {
      const rect = overlay.getBoundingClientRect();
      const y = Math.min(0.98, Math.max(0.02, (e.clientY - rect.top) / rect.height));
      horizon = { y, angle: 0, coverage: 1 };
      r = analyzeReference(gray, pose, lens, horizon);
      redraw();
    };
    overlay.addEventListener('pointerdown', (e) => {
      dragging = true;
      overlay.setPointerCapture(e.pointerId);
      setHorizon(e);
    });
    overlay.addEventListener('pointermove', (e) => dragging && setHorizon(e));
    overlay.addEventListener('pointerup', () => (dragging = false));
    redraw();

    // 两个入口共用一次保存：同一张参考图不因为先练习、后到现场而存成两份
    let savedId: string | null = null;
    const save = (): string | null => {
      if (savedId) return savedId;
      const id = `imp-${Date.now().toString(36)}`;
      const thumb = h('canvas', { width: Math.round(canvas.width * 0.5), height: Math.round(canvas.height * 0.5) });
      thumb.getContext('2d')!.drawImage(canvas, 0, 0, thumb.width, thumb.height);
      const ok = saveImported({
        id,
        title: title.value.trim() || '我导入的机位',
        image: thumb.toDataURL('image/jpeg', 0.8),
        link: link?.url ?? null,
        platform: link?.platform?.name ?? null,
        lens,
        analysis: { ...r, sceneEdges: Array.from(r.sceneEdges) },
        stand: useCoords && link?.coords ? link.coords.at : null,
      });
      if (!ok) {
        alert('浏览器存储已满，无法保存导入的机位');
        return null;
      }
      savedId = id;
      return id;
    };
    const open = (mode: 'site' | 'demo') => {
      const id = save();
      if (id) location.hash = `#/guide/${id}?mode=${mode}`;
    };
    // 现场：比对参考图的背景轮廓，确认方向；练习：不比对背景，只练人物和手机角度
    const go = h('button', { class: 'btn', onclick: () => open('site') }, '到现场照着拍');
    const practice = h('button', { class: 'btn ghost', onclick: () => open('demo') }, '先就地练习');

    work.replaceChildren(
      h('div', { class: `imp-stage ${r.orientation}` }, canvas, overlay),
      h('p', { class: 'muted small' }, '虚线人形是要还原的姿势与位置，绿色虚线是地平线（可拖动）。'),
      params,
      h('label', { class: 'imp-row' }, h('span', null, '名称'), title),
      h('div', { class: 'btn-row' }, go, practice),
    );
  }

  mount(
    root,
    h(
      'main',
      { class: 'page import' },
      backBar('#/', '首页'),
      h('header', null, h('div', { class: 'eyebrow' }, '导入'), h('h1', null, '把别人的好照片，变成你的机位'), h('p', { class: 'lede' }, '看到喜欢的打卡照：先存链接，再上传截图。我们从图里读出姿势、地平线和手机高度，现场一步步带你还原。')),
      h('section', { class: 'panel' }, h('h3', null, '1 · 链接'), linkInput, linkResult),
      h('section', { class: 'panel' }, h('h3', null, '2 · 截图'), file, drop, work),
      h(
        'section',
        { class: 'panel feed' },
        h('h3', null, '全网攻略', h('span', { class: 'tag warn' }, '模拟数据')),
        h('p', { class: 'muted small' }, '示意检索结果的呈现方式，条目为虚构。正式接入将通过各平台的官方接口检索（例如 YouTube Data API），并遵守平台条款，不抓取页面。'),
        h(
          'ul',
          { class: 'feed-list' },
          ...MOCK_FEED.map((m) => {
            const spot = SPOTS.find((sp) => sp.cards.some((c) => c.id === m.card));
            return h('li', null, h('span', { class: 'plat' }, m.platform), h('div', null, h('strong', null, m.title), h('span', { class: 'muted small' }, `${spot?.name ?? ''} · ${m.stats}`)), h('a', { class: 'btn small ghost', href: `#/card/${m.card}` }, '对应机位'));
          }),
        ),
      ),
    ),
  );
}

function row(label: string, value: string) {
  return h('div', { class: 'imp-row' }, h('span', null, label), h('strong', null, value));
}

function linkView(info: LinkInfo | null, onCoords: (v: boolean) => void): Node[] {
  if (!info) return [h('p', { class: 'muted small' }, '没有识别到链接')];
  const out: Node[] = [h('div', { class: 'plat-line' }, h('span', { class: 'plat' }, info.platform?.name ?? info.host), h('span', { class: 'muted small' }, kindText(info)))];
  if (info.coords) {
    const nav = navigationLinks(info.coords.at);
    const cb = h('input', { type: 'checkbox', checked: true });
    cb.addEventListener('change', () => onCoords(cb.checked));
    out.push(
      h('p', { class: 'mono' }, `${info.coords.at.lat.toFixed(6)}, ${info.coords.at.lng.toFixed(6)}`),
      h('p', { class: 'muted small' }, info.coords.precision === 'pin' ? '来自地点标记，位置可靠' : info.coords.precision === 'query' ? '来自链接里的坐标参数' : '这是地图视野的中心，可能与地点有几十米偏差'),
      h('label', { class: 'switch' }, cb, h('span', null, '设为这个机位的站位点（现场模式会带你走过去）')),
      h('div', { class: 'btn-row' }, h('a', { class: 'btn small', href: nav.google, target: '_blank', rel: 'noopener' }, 'Google 地图步行导航'), h('a', { class: 'btn small ghost', href: nav.apple, target: '_blank', rel: 'noopener' }, 'Apple 地图')),
    );
  } else if (info.shortMapLink) {
    out.push(h('p', { class: 'warn small' }, '这是地图短链接，坐标在跳转后的地址里：在浏览器里打开它，再复制地址栏里的完整链接粘贴到这里。'));
  } else if (info.platform?.kind === 'map') {
    out.push(h('p', { class: 'muted small' }, '链接里没有坐标：在地图上点住机位位置，用「分享」复制带坐标的链接。'));
  } else {
    out.push(h('p', { class: 'muted small' }, '已记下链接。平台内容不会被抓取：请在下面上传这条攻略的截图，我们从图里分析机位。'));
  }
  return out;
}

function kindText(info: LinkInfo): string {
  switch (info.platform?.kind) {
    case 'video':
      return '短视频 / 视频';
    case 'social':
      return '社交平台帖子';
    case 'map':
      return '地图';
    case 'review':
      return '点评';
    default:
      return '其他网站';
  }
}

function loadImage(f: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('无法读取这张图片'));
    img.src = URL.createObjectURL(f);
  });
}
