// 路径: src/pages/order-list/index.tsx
import { memo, useCallback, useRef, useState } from 'react';
import Taro, { useLoad, usePullDownRefresh, useReachBottom } from '@tarojs/taro';
import { Button, Text, View } from '@tarojs/components';
import { request } from '../../utils/request';
import './index.scss';

interface Order { id: string; title: string; amount: number; createdAt: string } // amount 单位：分
type ViewStatus = 'loading' | 'empty' | 'error' | 'ready';
const PAGE_SIZE = 20;

const formatYuan = (fen: number) => (fen / 100).toFixed(2);

// memo：追加数据时已渲染的卡片 props 不变，不会重新渲染
const OrderCard = memo(function OrderCard({ order, onTap }: { order: Order; onTap: (id: string) => void }) {
  return (
    <View className="card" hoverClass="card--active" onClick={() => onTap(order.id)}>
      <Text className="card__title">{order.title}</Text>
      <Text className="card__amount">¥{formatYuan(order.amount)}</Text>
    </View>
  );
});

export default function OrderList() {
  const [status, setStatus] = useState<ViewStatus>('loading');
  const [list, setList] = useState<Order[]>([]);
  const [hasMore, setHasMore] = useState(true);
  // 不参与渲染的状态放在 ref 中，修改时不触发重新渲染
  const pageRef = useRef(1);
  const loadingRef = useRef(false);
  const countRef = useRef(0);
  // 触底回调读 ref 而不是 state：setHasMore 之后、重新渲染之前触发的触底事件，
  // 执行的仍是上一次渲染的回调，读到的 hasMore 是旧值；ref 同步更新，不受影响
  const hasMoreRef = useRef(true);

  const fetchList = useCallback(async (reset: boolean) => {
    if (loadingRef.current) return; // 防重复请求
    loadingRef.current = true;
    const page = reset ? 1 : pageRef.current;
    try {
      const res = await request<{ items: Order[]; hasMore: boolean }>({
        url: '/orders', data: { page, size: PAGE_SIZE },
      });
      const total = (reset ? 0 : countRef.current) + res.items.length;
      countRef.current = total;
      pageRef.current = page + 1;
      // 只追加新数据，不替换整个数组，已渲染的节点保持不变
      setList((prev) => (reset ? res.items : [...prev, ...res.items]));
      hasMoreRef.current = res.hasMore;
      setHasMore(res.hasMore);
      setStatus(total === 0 ? 'empty' : 'ready');
    } catch (e) {
      const hasData = countRef.current > 0;
      setStatus(hasData ? 'ready' : 'error');
      if (hasData) Taro.showToast({ title: (e as Error).message, icon: 'none' });
    } finally {
      loadingRef.current = false;
    }
  }, []);

  useLoad(() => {
    fetchList(true);
  });
  usePullDownRefresh(() => {
    fetchList(true).finally(() => Taro.stopPullDownRefresh());
  });
  useReachBottom(() => {
    if (hasMoreRef.current) fetchList(false);
  });

  const onRetry = () => {
    setStatus('loading');
    fetchList(true);
  };
  const onTapItem = useCallback((id: string) => {
    Taro.navigateTo({ url: `/packages/order/pages/detail/index?id=${encodeURIComponent(id)}` });
  }, []);

  if (status === 'loading') {
    return (
      <View className="skeleton">
        {[1, 2, 3, 4].map((n) => <View key={n} className="skeleton__card" />)}
      </View>
    );
  }
  if (status === 'error') {
    return (
      <View className="state">
        <Text className="state__text">加载失败，请检查网络</Text>
        <Button className="state__btn" size="mini" onClick={onRetry}>重新加载</Button>
      </View>
    );
  }
  if (status === 'empty') {
    return (
      <View className="state">
        <Text className="state__text">还没有订单</Text>
      </View>
    );
  }
  return (
    <View>
      {list.map((order) => <OrderCard key={order.id} order={order} onTap={onTapItem} />)}
      <View className="footer">{hasMore ? '加载中…' : '没有更多了'}</View>
    </View>
  );
}
