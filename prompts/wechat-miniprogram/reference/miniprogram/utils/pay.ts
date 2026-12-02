// 路径: miniprogram/utils/pay.ts
import { request } from './request';

export type PayStatus = 'paid' | 'cancelled' | 'pending' | 'failed';
export interface PayResult { status: PayStatus; message?: string }
export interface PayOptions {
  pollInterval?: number; // 查单间隔（毫秒），默认 1000
  maxPolls?: number;     // 最多查单次数，默认 5
}

interface PrepayParams {
  timeStamp: string;
  nonceStr: string;
  package: string;
  signType: 'RSA';
  paySign: string;
}

// 同一订单正在支付时复用同一个流程，防止连点导致重复预下单、重复拉起收银台
const inflight = new Map<string, Promise<PayResult>>();
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function payOrder(orderId: string, options: PayOptions = {}): Promise<PayResult> {
  const running = inflight.get(orderId);
  if (running) return running;
  const task = runPayment(orderId, options).finally(() => inflight.delete(orderId));
  inflight.set(orderId, task);
  return task;
}

async function runPayment(orderId: string, { pollInterval = 1000, maxPolls = 5 }: PayOptions): Promise<PayResult> {
  // 1. 预下单与签名都在服务端完成，前端只拿到可直接传给 requestPayment 的参数
  let params: PrepayParams;
  try {
    params = await request<PrepayParams>({ url: '/pay/prepay', method: 'POST', data: { orderId } });
  } catch (e) {
    return { status: 'failed', message: (e as Error).message };
  }

  // 2. 拉起收银台
  try {
    await wx.requestPayment({ ...params });
  } catch (e) {
    const errMsg = (e as WechatMiniprogram.GeneralCallbackResult).errMsg || '';
    if (errMsg.includes('cancel')) return { status: 'cancelled' };
    return { status: 'failed', message: '支付未完成，请稍后重试' };
  }

  // 3. requestPayment 成功只代表用户完成了支付操作，是否到账以服务端回调或查单为准
  for (let i = 0; i < maxPolls; i++) {
    if (i > 0) await sleep(pollInterval);
    try {
      const { status } = await request<{ status: string }>({
        url: `/orders/${encodeURIComponent(orderId)}/pay-status`,
      });
      if (status === 'PAID') return { status: 'paid' };
    } catch {
      // 查单失败不代表支付失败，继续重试
    }
  }
  return { status: 'pending', message: '支付结果确认中，请稍后在订单中查看' };
}
