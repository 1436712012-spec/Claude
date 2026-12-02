// 路径: miniprogram/components/nav-bar/index.ts
// 使用此组件的页面需在页面 json 中设置 "navigationStyle": "custom"

export interface NavLayout {
  statusBarHeight: number; // 状态栏高度（px）
  navHeight: number;       // 导航内容区高度（px），与胶囊按钮垂直居中对齐
  totalHeight: number;     // 状态栏 + 内容区，页面内容需要让出的高度
  sideWidth: number;       // 左右两侧对称的避让宽度（px），右侧被胶囊占用，左侧放返回按钮
}

const FALLBACK_NAV_HEIGHT = { ios: 44, other: 48 };
// 胶囊信息缺失时的右侧避让宽度：常见胶囊宽 87px + 右边距 7px，取整留余量
const FALLBACK_SIDE_WIDTH = 96;

let cachedLayout: NavLayout | null = null;

function readPlatform(): string {
  try {
    return wx.getDeviceInfo().platform;
  } catch {
    return '';
  }
}

function readCapsule(): WechatMiniprogram.ClientRect | null {
  try {
    return wx.getMenuButtonBoundingClientRect() || null;
  } catch {
    return null; // 部分机型或 PC 端可能抛错
  }
}

/** 计算导航栏布局。同一设备上结果不变，只计算一次 */
export function computeNavLayout(): NavLayout {
  if (cachedLayout) return cachedLayout;

  const { statusBarHeight = 0, windowWidth = 375 } = wx.getWindowInfo();
  const capsule = readCapsule();
  // 胶囊返回 0 或位置在状态栏之上时视为无效（PC 端、横屏或首帧取值异常时会出现）
  const capsuleValid = !!capsule && capsule.height > 0 && capsule.left > 0 && capsule.top >= statusBarHeight;

  const navHeight = capsuleValid
    ? (capsule.top - statusBarHeight) * 2 + capsule.height
    : readPlatform() === 'ios' ? FALLBACK_NAV_HEIGHT.ios : FALLBACK_NAV_HEIGHT.other;
  const sideWidth = capsuleValid ? windowWidth - capsule.left : FALLBACK_SIDE_WIDTH;

  cachedLayout = { statusBarHeight, navHeight, totalHeight: statusBarHeight + navHeight, sideWidth };
  return cachedLayout;
}

/** 仅供测试使用：清除布局缓存，以便模拟不同设备 */
export function resetNavLayoutCache() {
  cachedLayout = null;
}

Component({
  options: { styleIsolation: 'isolated' },
  properties: {
    title: { type: String, value: '' },
    background: { type: String, value: '#ffffff' },
    color: { type: String, value: '#1f2329' },
    showBack: { type: Boolean, value: true },
    homePath: { type: String, value: '/pages/index/index' },
    homeIsTab: { type: Boolean, value: false },
    placeholder: { type: Boolean, value: true }, // 渲染等高占位块，避免页面内容被固定导航栏遮挡
  },
  data: {
    statusBarHeight: 0,
    navHeight: FALLBACK_NAV_HEIGHT.other,
    totalHeight: FALLBACK_NAV_HEIGHT.other,
    sideWidth: FALLBACK_SIDE_WIDTH,
    canGoBack: true,
  },
  lifetimes: {
    attached() {
      const layout = computeNavLayout();
      this.setData({ ...layout });
      this.triggerEvent('layout', { totalHeight: layout.totalHeight });
    },
    ready() {
      // 从分享卡片、扫码直接打开时页面栈只有一页，返回按钮改为回首页
      this.setData({ canGoBack: getCurrentPages().length > 1 });
    },
  },
  methods: {
    onBack() {
      if (getCurrentPages().length > 1) {
        wx.navigateBack({ delta: 1 });
        return;
      }
      const url = this.data.homePath;
      if (this.data.homeIsTab) wx.switchTab({ url });
      else wx.reLaunch({ url });
    },
  },
});
