// 现场稳健性的测试：屏幕常亮锁在切回前台后重新申请；画面冻结与摄像头中断能被发现并自动重开；
// 重开反复失败时停下等用户操作，不无限重试。
import test from 'node:test';
import assert from 'node:assert/strict';
import type { CameraHandle } from '../src/platform/camera.ts';
import { CameraKeeper, FrameWatch, STALL_MS, WakeLockKeeper, type WakeLockSentinelLike } from '../src/platform/keepalive.ts';

const settle = async () => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r));
};

// —— 屏幕常亮 ——

class FakeDoc extends EventTarget {
  visibilityState: DocumentVisibilityState = 'visible';
  set(v: DocumentVisibilityState) {
    this.visibilityState = v;
    this.dispatchEvent(new Event('visibilitychange'));
  }
}

class FakeSentinel extends EventTarget implements WakeLockSentinelLike {
  released = false;
  async release() {
    if (this.released) return;
    this.released = true;
    this.dispatchEvent(new Event('release'));
  }
}

function fakeWakeApi(fail = 0) {
  const api = {
    requests: 0,
    sentinels: [] as FakeSentinel[],
    async request(_t: 'screen') {
      api.requests++;
      if (api.requests <= fail) throw new DOMException('denied', 'NotAllowedError');
      const s = new FakeSentinel();
      api.sentinels.push(s);
      return s;
    },
  };
  return api;
}

test('屏幕常亮：切到后台被系统释放，回到前台自动重新申请；离开页面后不再申请', async () => {
  const doc = new FakeDoc();
  const api = fakeWakeApi();
  const k = new WakeLockKeeper(api, doc);
  assert.equal(await k.acquire(), 'held');
  // 浏览器在页面隐藏时释放锁
  doc.set('hidden');
  await api.sentinels[0].release();
  assert.equal(k.state, 'off');
  doc.set('visible');
  await settle();
  assert.equal(api.requests, 2);
  assert.equal(k.state, 'held');
  k.dispose();
  assert.equal(api.sentinels[1].released, true, '离开页面时释放');
  doc.set('hidden');
  doc.set('visible');
  await settle();
  assert.equal(api.requests, 2, '离开页面后不再申请');
});

test('屏幕常亮：申请被拒（省电模式等）记为 denied，下次回到前台再试；不支持时不报错', async () => {
  const doc = new FakeDoc();
  const api = fakeWakeApi(1);
  const k = new WakeLockKeeper(api, doc);
  assert.equal(await k.acquire(), 'denied');
  doc.set('hidden');
  doc.set('visible');
  await settle();
  assert.equal(k.state, 'held');
  const none = new WakeLockKeeper(null, doc);
  assert.equal(await none.acquire(), 'unsupported');
});

test('屏幕常亮：页面在后台时不申请（必然失败），等回到前台再申请', async () => {
  const doc = new FakeDoc();
  doc.visibilityState = 'hidden';
  const api = fakeWakeApi();
  const k = new WakeLockKeeper(api, doc);
  await k.acquire();
  assert.equal(api.requests, 0);
  doc.set('visible');
  await settle();
  assert.equal(api.requests, 1);
  assert.equal(k.state, 'held');
});

// —— 画面冻结 ——

test('冻结检测：新帧持续到来时不报；超过 2.5 秒没有新帧才报；重新计时后给出恢复时间', () => {
  const w = new FrameWatch(0);
  for (let t = 0; t <= 10000; t += 33) {
    w.frame(t);
    assert.equal(w.stalled(t + 10), false);
  }
  assert.equal(w.stalled(10000 + STALL_MS - 100), false);
  assert.equal(w.stalled(10000 + STALL_MS + 100), true);
  w.restart(20000);
  assert.equal(w.stalled(21000), false);
});

// —— 摄像头守护 ——

interface FakeCam extends CameraHandle {
  track: { readyState: MediaStreamTrackState };
  stopped: boolean;
  id: number;
}

let camId = 0;
function fakeCam(opts: { frameCallback?: boolean } = {}): FakeCam {
  const track = { readyState: 'live' as MediaStreamTrackState };
  const video: { currentTime: number; requestVideoFrameCallback?: (cb: () => void) => number; pending?: (() => void) | null } = { currentTime: 0 };
  if (opts.frameCallback) {
    video.pending = null;
    video.requestVideoFrameCallback = (cb) => {
      video.pending = cb;
      return 1;
    };
  }
  const cam = {
    id: ++camId,
    track,
    stopped: false,
    video: video as unknown as HTMLVideoElement,
    stream: { getVideoTracks: () => [track] } as unknown as MediaStream,
    zoomRange: null,
    setZoom: async () => false,
    aspect: () => 4 / 3,
    stop() {
      cam.stopped = true;
      track.readyState = 'ended';
    },
  };
  return cam;
}

function keeperWith(first: FakeCam, opens: Array<FakeCam | Error>) {
  let t = 0;
  const sleeps: number[] = [];
  const replaced: FakeCam[] = [];
  const statuses: string[] = [];
  const k = new CameraKeeper(first, {
    open: async () => {
      const next = opens.shift();
      if (!next || next instanceof Error) throw next ?? new Error('no camera');
      return next;
    },
    now: () => t,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    onReplace: (c) => replaced.push(c as FakeCam),
    onStatus: (s, r) => statuses.push(`${s}:${r}`),
  });
  return { k, sleeps, replaced, statuses, tick: (ms: number) => (t += ms) };
}

test('摄像头守护：track 被系统结束（来电、别的应用占用）时自动重开，换上新画面', async () => {
  const first = fakeCam();
  const second = fakeCam();
  const { k, replaced, statuses } = keeperWith(first, [second]);
  first.video.currentTime = 1;
  assert.equal(k.check(true), true);
  first.track.readyState = 'ended';
  assert.equal(k.check(true), false, '中断的这一帧不可用');
  await settle();
  assert.equal(k.status, 'live');
  assert.equal(k.handle, second);
  assert.deepEqual(replaced, [second]);
  assert.deepEqual(statuses, ['recovering:摄像头被系统中断', 'live:摄像头被系统中断']);
  assert.equal(k.recoveries, 1);
});

test('摄像头守护：track 仍是 live 但画面停住超过 2.5 秒（iOS 切回前台常见），视为冻结并重开', async () => {
  const first = fakeCam();
  const second = fakeCam();
  const { k, tick, statuses } = keeperWith(first, [second]);
  for (let i = 0; i < 30; i++) {
    tick(100);
    first.video.currentTime += 0.1;
    assert.equal(k.check(true), true);
  }
  // 画面停住：播放时间不再前进
  tick(2000);
  assert.equal(k.check(true), true, '2 秒还在容忍范围内');
  tick(600);
  assert.equal(k.check(true), false);
  await settle();
  assert.equal(k.handle, second);
  assert.equal(statuses[0], 'recovering:画面停止更新');
  assert.equal(first.stopped, true, '旧摄像头要先释放');
});

test('摄像头守护：支持逐帧回调时以回调计帧；回调持续到来就不算冻结', async () => {
  const cam = fakeCam({ frameCallback: true });
  const { k, tick } = keeperWith(cam, []);
  const v = cam.video as unknown as { pending: (() => void) | null };
  for (let i = 0; i < 100; i++) {
    tick(100);
    v.pending?.();
    assert.equal(k.check(true), true, `第 ${i} 帧`);
  }
  tick(STALL_MS + 100);
  assert.equal(k.check(true), false, '回调停了就是冻结');
});

test('摄像头守护：页面在后台时不判冻结；回到前台后重新计时，给摄像头恢复的时间', () => {
  const cam = fakeCam();
  const { k, tick } = keeperWith(cam, []);
  tick(60000);
  assert.equal(k.check(false), true, '后台没有帧是正常的');
  k.resumed();
  tick(1500);
  assert.equal(k.check(true), true);
});

test('摄像头守护：重开连续失败 3 次后停下等用户点「重新打开」，不无限重试；手动重试成功后恢复', async () => {
  const first = fakeCam();
  const later = fakeCam();
  const opens: Array<FakeCam | Error> = [new Error('busy'), new Error('busy'), new Error('busy')];
  const { k, sleeps, statuses } = keeperWith(first, opens);
  first.track.readyState = 'ended';
  k.check(true);
  await settle();
  assert.equal(k.status, 'failed');
  assert.deepEqual(sleeps, [800, 2000], '第一次立即重试，之后逐渐拉长');
  assert.equal(statuses.at(-1), 'failed:摄像头被系统中断');
  assert.equal(k.check(true), false, '失败后不再自动重试');
  await settle();
  assert.equal(opens.length, 0);
  // 用户关掉了占用摄像头的应用，点「重新打开」
  opens.push(later);
  assert.equal(await k.recover('用户重试'), true);
  assert.equal(k.handle, later);
  assert.equal(k.status, 'live');
});

test('摄像头守护：离开页面时正在重开，新打开的摄像头立即关掉，不在后台占用', async () => {
  const first = fakeCam();
  const late = fakeCam();
  let release: (c: FakeCam) => void = () => undefined;
  const k = new CameraKeeper(first, { open: () => new Promise<CameraHandle>((r) => (release = r)), sleep: async () => undefined, now: () => 0 });
  first.track.readyState = 'ended';
  k.check(true);
  await settle();
  k.dispose();
  release(late);
  await settle();
  assert.equal(late.stopped, true);
  assert.notEqual(k.handle, late);
});
