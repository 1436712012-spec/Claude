// 应用时钟：默认是真实时间；地址里带 ?t=2026-12-04T16:10:00-05:00 时从该时刻起走，
// 用于在不同时段演示（黄金时刻、蓝调）与端到端测试的可复现截图。
const params = new URLSearchParams(location.search);
const fixed = params.get('t');
const startReal = Date.now();
const startVirtual = fixed && !Number.isNaN(Date.parse(fixed)) ? Date.parse(fixed) : startReal;

export const clock = {
  now(): number {
    return startVirtual + (Date.now() - startReal);
  },
  /** 是否在用演示时间 */
  simulated: startVirtual !== startReal,
};

export const query = params;
