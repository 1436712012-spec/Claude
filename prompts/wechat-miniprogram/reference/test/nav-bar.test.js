// 自定义导航栏（标准件 E）测试：模拟不同设备的胶囊信息与页面栈
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const MODULE = path.resolve(__dirname, '../.out/components/nav-bar/index.js');
const SRC = path.resolve(__dirname, '../miniprogram/components/nav-bar');
const IPHONE_CAPSULE = { top: 51, height: 32, left: 281, right: 368, bottom: 83, width: 87 };

/**
 * opts.capsule: 胶囊信息；传 'throw' 模拟接口抛错
 * opts.platform: 设备平台
 * opts.stack: 页面栈长度
 */
function setup({ capsule = IPHONE_CAPSULE, platform = 'ios', statusBarHeight = 47, windowWidth = 375, stack = 2 } = {}) {
  const calls = { windowInfo: 0, capsule: 0, navigateBack: 0, switchTab: [], reLaunch: [], events: [] };
  global.wx = {
    getWindowInfo: () => { calls.windowInfo++; return { statusBarHeight, windowWidth }; },
    getMenuButtonBoundingClientRect: () => {
      calls.capsule++;
      if (capsule === 'throw') throw new Error('getMenuButtonBoundingClientRect:fail');
      return capsule;
    },
    getDeviceInfo: () => ({ platform }),
    navigateBack: () => { calls.navigateBack++; },
    switchTab: (o) => calls.switchTab.push(o.url),
    reLaunch: (o) => calls.reLaunch.push(o.url),
  };
  global.getCurrentPages = () => Array.from({ length: stack }, () => ({}));
  let def;
  global.Component = (d) => { def = d; };
  delete require.cache[MODULE];
  const mod = require(MODULE);
  mod.resetNavLayoutCache();
  return { mod, def, calls };
}

/** 挂载组件实例并依次执行 attached、ready */
function mount(def, props = {}, calls) {
  const defaults = Object.fromEntries(Object.entries(def.properties).map(([k, v]) => [k, v.value]));
  const inst = {
    data: { ...defaults, ...JSON.parse(JSON.stringify(def.data)), ...props },
    setData(patch) { Object.assign(this.data, patch); },
    triggerEvent(name, detail) { calls.events.push({ name, detail }); },
    ...def.methods,
  };
  def.lifetimes.attached.call(inst);
  def.lifetimes.ready.call(inst);
  return inst;
}

test('正常胶囊数据：内容区高度与避让宽度计算正确', () => {
  const { mod } = setup();
  assert.deepEqual(mod.computeNavLayout(), { statusBarHeight: 47, navHeight: 40, totalHeight: 87, sideWidth: 94 });
});

test('胶囊接口抛错：iOS 用 44、Android 和鸿蒙用 48，且不报错', () => {
  for (const [platform, expected] of [['ios', 44], ['android', 48], ['ohos', 48]]) {
    const { mod } = setup({ capsule: 'throw', platform, statusBarHeight: 24 });
    const layout = mod.computeNavLayout();
    assert.equal(layout.navHeight, expected, platform);
    assert.equal(layout.totalHeight, 24 + expected);
    assert.equal(layout.sideWidth, 96);
  }
});

test('胶囊各字段为 0、返回空值、位置在状态栏之上：都走兜底', () => {
  const zero = { top: 0, height: 0, left: 0, right: 0, bottom: 0, width: 0 };
  for (const capsule of [zero, null, { ...IPHONE_CAPSULE, top: 10 }]) {
    const { mod } = setup({ capsule, platform: 'android' });
    assert.equal(mod.computeNavLayout().navHeight, 48);
  }
});

test('布局结果缓存：多次调用只读取一次系统信息；重置后重新计算', () => {
  const { mod, calls } = setup();
  const a = mod.computeNavLayout();
  const b = mod.computeNavLayout();
  assert.equal(a, b);
  assert.equal(calls.windowInfo, 1);
  assert.equal(calls.capsule, 1);
  mod.resetNavLayoutCache();
  mod.computeNavLayout();
  assert.equal(calls.windowInfo, 2);
});

test('挂载时写入布局并触发 layout 事件，totalHeight 正确', () => {
  const { def, calls } = setup();
  const inst = mount(def, {}, calls);
  assert.deepEqual(calls.events, [{ name: 'layout', detail: { totalHeight: 87 } }]);
  assert.equal(inst.data.navHeight, 40);
  assert.equal(inst.data.sideWidth, 94);
});

test('返回：页面栈 > 1 时 navigateBack', () => {
  const { def, calls } = setup({ stack: 2 });
  const inst = mount(def, {}, calls);
  assert.equal(inst.data.canGoBack, true);
  inst.onBack();
  assert.equal(calls.navigateBack, 1);
  assert.equal(calls.reLaunch.length + calls.switchTab.length, 0);
});

test('返回：只有一页且首页是 tab 页时 switchTab；非 tab 页时 reLaunch；图标切换为首页', () => {
  let s = setup({ stack: 1 });
  let inst = mount(s.def, { homePath: '/pages/home/index', homeIsTab: true }, s.calls);
  assert.equal(inst.data.canGoBack, false);
  inst.onBack();
  assert.deepEqual(s.calls.switchTab, ['/pages/home/index']);
  assert.equal(s.calls.navigateBack, 0);

  s = setup({ stack: 1 });
  inst = mount(s.def, {}, s.calls);
  inst.onBack();
  assert.deepEqual(s.calls.reLaunch, ['/pages/index/index']);
});

test('WXML 事件均有实现；左右避让宽度对称，保证标题居中且不压住胶囊', () => {
  const { def } = setup();
  const wxml = fs.readFileSync(path.join(SRC, 'index.wxml'), 'utf8');
  const handlers = [...wxml.matchAll(/\b(?:bind|catch|mut-bind):?\w+="(\w+)"/g)].map((m) => m[1]);
  assert.ok(handlers.length > 0);
  for (const h of handlers) assert.equal(typeof def.methods[h], 'function', `缺少事件处理函数 ${h}`);
  assert.equal((wxml.match(/class="nav__side" style="width: \{\{sideWidth\}\}px;"/g) || []).length, 2);
  const json = JSON.parse(fs.readFileSync(path.join(SRC, 'index.json'), 'utf8'));
  assert.equal(json.component, true);
});
