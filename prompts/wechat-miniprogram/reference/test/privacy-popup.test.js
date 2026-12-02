// 隐私授权弹窗（标准件 C）测试：模拟 wx 隐私接口与 Component 生命周期
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const MODULE = path.resolve(__dirname, '../.out/components/privacy-popup/index.js');
const SRC = path.resolve(__dirname, '../miniprogram/components/privacy-popup');

/**
 * 挂载组件。
 * opts.supported: 是否支持 onNeedPrivacyAuthorization（模拟低版本基础库）
 * opts.settingFails: getPrivacySetting 是否失败
 */
function mount({ supported = true, settingFails = false } = {}) {
  const calls = { register: 0, events: [], openContract: 0, toast: [] };
  let listener = null;
  global.wx = {
    getPrivacySetting: (o) => (settingFails ? o.fail({ errMsg: 'getPrivacySetting:fail' }) : o.success({ needAuthorization: true, privacyContractName: '《示例小程序隐私保护指引》' })),
    openPrivacyContract: () => { calls.openContract++; },
    showToast: (o) => calls.toast.push(o.title),
  };
  if (supported) {
    global.wx.onNeedPrivacyAuthorization = (fn) => { calls.register++; listener = fn; };
  }
  let def;
  global.Component = (d) => { def = d; };
  delete require.cache[MODULE];
  require(MODULE);

  const defaults = Object.fromEntries(Object.entries(def.properties).map(([k, v]) => [k, v.value]));
  const inst = {
    data: { ...defaults, ...JSON.parse(JSON.stringify(def.data)) },
    setData(patch) { Object.assign(this.data, patch); },
    triggerEvent(name, detail) { calls.events.push({ name, detail }); },
    ...def.methods,
  };
  def.lifetimes.attached.call(inst);
  return {
    inst, def, calls,
    /** 模拟某个隐私接口触发授权，返回该接口收到的结算结果 */
    trigger(referrer) {
      const results = [];
      listener((r) => results.push(r), { referrer });
      return results;
    },
  };
}

test('触发授权 → 弹窗显示；同意 → 以 agree-btn 结算、关闭弹窗、触发 agree 事件', () => {
  const { inst, calls, trigger } = mount();
  assert.equal(inst.data.visible, false);
  const results = trigger('getLocation');
  assert.equal(inst.data.visible, true);
  assert.equal(inst.data._referrer, 'getLocation');
  inst.onAgree();
  assert.deepEqual(results, [{ buttonId: 'agree-btn', event: 'agree' }]);
  assert.equal(inst.data.visible, false);
  assert.deepEqual(calls.events, [{ name: 'agree', detail: { referrer: 'getLocation' } }]);
});

test('弹窗打开期间连续触发 3 次：同意时每个 resolve 恰好调用一次，队列清空', () => {
  const { inst, trigger } = mount();
  const r = [trigger('chooseImage'), trigger('getLocation'), trigger('button.getPhoneNumber')];
  inst.onAgree();
  r.forEach((results) => assert.deepEqual(results, [{ buttonId: 'agree-btn', event: 'agree' }]));
  inst.onAgree(); // 再次点击不应重复结算
  r.forEach((results) => assert.equal(results.length, 1));
});

test('拒绝 → 所有等待中的调用收到 disagree，触发 disagree 事件', () => {
  const { inst, calls, trigger } = mount();
  const a = trigger('chooseImage');
  const b = trigger('getLocation');
  inst.onDisagree();
  assert.deepEqual(a, [{ event: 'disagree' }]);
  assert.deepEqual(b, [{ event: 'disagree' }]);
  assert.equal(inst.data.visible, false);
  assert.equal(calls.events[0].name, 'disagree');
});

test('所在页面重新显示时重新注册监听（覆盖式注册，需重新接管）', () => {
  const { inst, def, calls } = mount();
  assert.equal(calls.register, 1);
  def.pageLifetimes.show.call(inst);
  assert.equal(calls.register, 2);
});

test('组件销毁时拒绝未结算的调用，避免原接口一直挂起', () => {
  const { inst, def, trigger } = mount();
  const results = trigger('getLocation');
  def.lifetimes.detached.call(inst);
  assert.deepEqual(results, [{ event: 'disagree' }]);
});

test('低版本基础库不支持 onNeedPrivacyAuthorization 时，挂载与页面显示都不报错', () => {
  const { inst, def, calls } = mount({ supported: false });
  assert.doesNotThrow(() => def.pageLifetimes.show.call(inst));
  assert.equal(calls.register, 0);
  assert.equal(inst.data.visible, false);
});

test('协议名：成功时使用后台配置的名称，失败时使用默认名称', () => {
  assert.equal(mount().inst.data.contractName, '《示例小程序隐私保护指引》');
  assert.equal(mount({ settingFails: true }).inst.data.contractName, '《用户隐私保护指引》');
});

test('查看协议调用 openPrivacyContract；打开失败时 toast 提示', () => {
  const { inst, calls } = mount();
  inst.onOpenContract();
  assert.equal(calls.openContract, 1);
  global.wx.openPrivacyContract = (o) => o.fail({ errMsg: 'openPrivacyContract:fail' });
  inst.onOpenContract();
  assert.deepEqual(calls.toast, ['暂时无法打开，请稍后重试']);
});

test('同意按钮使用 agreePrivacyAuthorization 且 id 与 resolve 的 buttonId 一致；WXML 事件均有实现', () => {
  const { def } = mount();
  const wxml = fs.readFileSync(path.join(SRC, 'index.wxml'), 'utf8');
  assert.match(wxml, /id="agree-btn"[\s\S]*?open-type="agreePrivacyAuthorization"/);
  const handlers = [...wxml.matchAll(/\b(?:bind|catch|mut-bind):?\w+="(\w+)"/g)].map((m) => m[1]);
  assert.ok(handlers.includes('onAgree'));
  for (const h of handlers) assert.equal(typeof def.methods[h], 'function', `缺少事件处理函数 ${h}`);
  const json = JSON.parse(fs.readFileSync(path.join(SRC, 'index.json'), 'utf8'));
  assert.equal(json.component, true);
});
