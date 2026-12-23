// 实测结果的本机存储（IndexedDB）。为什么不用 sessionStorage：一段记录有几百 KB 的二进制，
// 而且在外面实测一圈，中途浏览器被系统回收是常事，结果必须还在。不上传，导出由用户自己发起。
import type { DrillId, Verdict } from '../engine/drill.ts';

export interface DeviceReport {
  userAgent: string;
  /** 摄像头实际给出的画面尺寸 */
  camera: string;
  /** absolute：罗盘朝向；relative：只有相对朝向；none：没有方向传感器或未授权 */
  heading: 'absolute' | 'relative' | 'calibrated' | 'none';
  sensorHz: number;
  wakeLock: string;
  /** 定标照上由地平线推算的仰角与重力测得的相差多少（度）：大于 6° 时，同样的照片当参考图会锁不上方向 */
  pitchError: number | null;
  /** 取景页的流畅度统计（data-perf） */
  perf: Record<string, unknown> | null;
}

export interface FieldRun {
  id: string;
  at: number;
  drill: DrillId;
  name: string;
  seconds: number;
  blob: Blob;
  verdict: Verdict;
  device: DeviceReport;
}

const STORE = 'runs';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('photo-spots-field', 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      // 等事务完成而不是请求成功：写入时空间不足会在提交阶段才报错
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const saveRun = (r: FieldRun): Promise<unknown> => run('readwrite', (s) => s.put(r));
export const clearRuns = (): Promise<unknown> => run('readwrite', (s) => s.clear());
export const listRuns = async (): Promise<FieldRun[]> => ((await run('readonly', (s) => s.getAll())) as FieldRun[]).sort((a, b) => b.at - a.at);
