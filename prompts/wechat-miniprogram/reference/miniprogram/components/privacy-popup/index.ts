// 路径: miniprogram/components/privacy-popup/index.ts
// 需要基础库 2.32.3（onNeedPrivacyAuthorization / getPrivacySetting / openPrivacyContract）

type PrivacyResolve = (result: { event: 'agree' | 'disagree'; buttonId?: string }) => void;
// 官方类型定义把监听函数写成了 (res) => void，与实际回调参数 (resolve, eventInfo) 不一致，这里按实际签名声明
type PrivacyListener = (resolve: PrivacyResolve, eventInfo: { referrer: string }) => void;

const AGREE_BUTTON_ID = 'agree-btn';
const DEFAULT_CONTRACT_NAME = '《用户隐私保护指引》';

// resolve 是函数，不能放进 data（setData 只接受 JSON 值），按组件实例分别保存
const pendingQueues = new WeakMap<object, PrivacyResolve[]>();

Component({
  options: { styleIsolation: 'isolated', pureDataPattern: /^_/ },
  properties: {
    title: { type: String, value: '用户隐私保护提示' },
    desc: { type: String, value: '使用当前功能前，请仔细阅读' },
  },
  data: {
    visible: false,
    contractName: DEFAULT_CONTRACT_NAME,
    _referrer: '', // 触发授权的接口名，仅用于调试
  },
  lifetimes: {
    attached() {
      pendingQueues.set(this, []);
      this.takeOver();
      this.loadContractName();
    },
    detached() {
      // 组件销毁时拒绝尚未结算的请求，避免原隐私接口一直处于 pending
      this.settle('disagree');
      pendingQueues.delete(this);
    },
  },
  pageLifetimes: {
    // 监听是覆盖式注册，只有最后一次生效：页面重新显示时重新接管，保证由当前页面的弹窗响应
    show() {
      this.takeOver();
    },
  },
  methods: {
    takeOver() {
      const register = wx.onNeedPrivacyAuthorization as unknown as ((listener: PrivacyListener) => void) | undefined;
      if (typeof register !== 'function') return; // 低版本基础库：不支持则什么都不做
      register((resolve, eventInfo) => {
        pendingQueues.get(this)?.push(resolve);
        this.setData({ visible: true, _referrer: eventInfo?.referrer ?? '' });
      });
    },
    loadContractName() {
      if (typeof wx.getPrivacySetting !== 'function') return;
      wx.getPrivacySetting({
        success: (res) => {
          if (res.privacyContractName) this.setData({ contractName: res.privacyContractName });
        },
        fail: () => { /* 保留默认协议名 */ },
      });
    },
    // 同意按钮必须是 open-type="agreePrivacyAuthorization"：基础库会检查该按钮是否真的被点击过
    onAgree() {
      this.settle('agree');
    },
    onDisagree() {
      this.settle('disagree');
    },
    onOpenContract() {
      wx.openPrivacyContract({
        fail: () => wx.showToast({ title: '暂时无法打开，请稍后重试', icon: 'none' }),
      });
    },
    /** 一次性结算队列中所有等待中的隐私接口调用 */
    settle(event: 'agree' | 'disagree') {
      const queue = pendingQueues.get(this);
      if (!queue || queue.length === 0) {
        if (this.data.visible) this.setData({ visible: false });
        return;
      }
      const resolves = queue.splice(0, queue.length);
      resolves.forEach((resolve) => {
        resolve(event === 'agree' ? { buttonId: AGREE_BUTTON_ID, event } : { event });
      });
      this.setData({ visible: false });
      this.triggerEvent(event, { referrer: this.data._referrer });
    },
    noop() {},
  },
});
