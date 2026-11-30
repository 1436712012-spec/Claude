// 路径: miniprogram/pages/order-list/index.ts
import { request } from '../../utils/request';

interface Order { id: string; title: string; amount: number; createdAt: string } // amount 单位：分
type ViewStatus = 'loading' | 'empty' | 'error' | 'ready';
const PAGE_SIZE = 20;

Component({
  options: { pureDataPattern: /^_/ }, // _ 开头的字段不参与渲染
  data: {
    status: 'loading' as ViewStatus,
    list: [] as Order[],
    hasMore: true,
    _page: 1,
    _loading: false,
  },
  methods: {
    // 用 Component 构造页面时，页面生命周期写在 methods 中
    onLoad() {
      this.fetchList(true);
    },
    onPullDownRefresh() {
      this.fetchList(true).finally(() => wx.stopPullDownRefresh());
    },
    onReachBottom() {
      if (this.data.hasMore) this.fetchList(false);
    },
    onRetry() {
      this.setData({ status: 'loading' });
      this.fetchList(true);
    },
    onTapItem(e: WechatMiniprogram.TouchEvent) {
      const { id } = e.currentTarget.dataset as { id: string };
      wx.navigateTo({ url: `/packages/order/pages/detail/index?id=${encodeURIComponent(id)}` });
    },
    async fetchList(reset: boolean) {
      if (this.data._loading) return; // 防重复请求
      this.setData({ _loading: true });
      const page = reset ? 1 : this.data._page;
      try {
        const res = await request<{ items: Order[]; hasMore: boolean }>({
          url: '/orders', data: { page, size: PAGE_SIZE },
        });
        const offset = reset ? 0 : this.data.list.length;
        const patch: Record<string, unknown> = {
          _page: page + 1,
          _loading: false,
          hasMore: res.hasMore,
          status: offset + res.items.length === 0 ? 'empty' : 'ready',
        };
        if (reset) {
          patch.list = res.items;
        } else {
          // 追加时用路径更新，只传新增的数据
          res.items.forEach((item, i) => { patch[`list[${offset + i}]`] = item; });
        }
        this.setData(patch);
      } catch (e) {
        const hasData = this.data.list.length > 0;
        this.setData({ _loading: false, status: hasData ? 'ready' : 'error' });
        if (hasData) wx.showToast({ title: (e as Error).message, icon: 'none' });
      }
    },
  },
});
