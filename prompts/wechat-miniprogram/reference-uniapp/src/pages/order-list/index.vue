<!-- 路径: src/pages/order-list/index.vue -->
<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import { onLoad, onPullDownRefresh, onReachBottom } from '@dcloudio/uni-app';
import { request } from '../../utils/request';

interface Order { id: string; title: string; amount: number; createdAt: string } // amount 单位：分
type ViewStatus = 'loading' | 'empty' | 'error' | 'ready';
const PAGE_SIZE = 20;

const status = ref<ViewStatus>('loading');
// 列表只做整体追加，不需要深层响应式：shallowRef 不为每个订单对象创建代理
const list = shallowRef<Order[]>([]);
const hasMore = ref(true);
// 不参与渲染的状态用普通变量，修改时不触发更新
let page = 1;
let loading = false;

async function fetchList(reset: boolean) {
  if (loading) return; // 防重复请求
  loading = true;
  const current = reset ? 1 : page;
  try {
    const res = await request<{ items: Order[]; hasMore: boolean }>({
      url: '/orders', data: { page: current, size: PAGE_SIZE },
    });
    // 只追加新数据；shallowRef 需要整体赋值才会触发更新
    list.value = reset ? res.items : [...list.value, ...res.items];
    page = current + 1;
    hasMore.value = res.hasMore;
    status.value = list.value.length === 0 ? 'empty' : 'ready';
  } catch (e) {
    const hasData = list.value.length > 0;
    status.value = hasData ? 'ready' : 'error';
    if (hasData) uni.showToast({ title: (e as Error).message, icon: 'none' });
  } finally {
    loading = false;
  }
}

onLoad(() => {
  fetchList(true);
});
onPullDownRefresh(() => {
  fetchList(true).finally(() => uni.stopPullDownRefresh());
});
onReachBottom(() => {
  if (hasMore.value) fetchList(false); // ref 读取的总是最新值
});

function onRetry() {
  status.value = 'loading';
  fetchList(true);
}
function onTapItem(id: string) {
  uni.navigateTo({ url: `/packages/order/pages/detail/index?id=${encodeURIComponent(id)}` });
}
const formatYuan = (fen: number) => (fen / 100).toFixed(2);
</script>

<template>
  <view v-if="status === 'loading'" class="skeleton">
    <view v-for="n in 4" :key="n" class="skeleton__card" />
  </view>

  <view v-else-if="status === 'error'" class="state">
    <text class="state__text">加载失败，请检查网络</text>
    <button class="state__btn" size="mini" @click="onRetry">重新加载</button>
  </view>

  <view v-else-if="status === 'empty'" class="state">
    <text class="state__text">还没有订单</text>
  </view>

  <view v-else>
    <view
      v-for="order in list"
      :key="order.id"
      class="card"
      hover-class="card--active"
      @click="onTapItem(order.id)"
    >
      <text class="card__title">{{ order.title }}</text>
      <text class="card__amount">¥{{ formatYuan(order.amount) }}</text>
    </view>
    <view class="footer">{{ hasMore ? '加载中…' : '没有更多了' }}</view>
  </view>
</template>

<style lang="scss" scoped>
.card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 88rpx;
  margin: 24rpx 32rpx 0;
  padding: 32rpx;
  box-sizing: border-box;
  background: #ffffff;
  border-radius: 16rpx;

  &--active { opacity: 0.7; }
  &__title { font-size: 30rpx; color: #1f2329; }
  &__amount { font-size: 32rpx; font-weight: 600; color: #e8590c; }
}

.footer {
  padding: 32rpx 0 calc(32rpx + env(safe-area-inset-bottom));
  text-align: center;
  font-size: 24rpx;
  color: #8f959e;
}

.state {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-top: 240rpx;

  &__text { font-size: 28rpx; color: #8f959e; }
  &__btn { margin-top: 32rpx; }
}

.skeleton__card {
  height: 152rpx;
  margin: 24rpx 32rpx 0;
  border-radius: 16rpx;
  background: linear-gradient(90deg, #eceef0 25%, #f6f7f8 37%, #eceef0 63%);
  background-size: 400% 100%;
  animation: shimmer 1.4s ease infinite;
}

@keyframes shimmer {
  0% { background-position: 100% 50%; }
  100% { background-position: 0 50%; }
}
</style>
