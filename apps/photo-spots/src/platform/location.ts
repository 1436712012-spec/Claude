// 定位：watchPosition 包装。景区 GPS 误差常有 5~20 米，所以「到达机位」的判定半径取机位半径与定位精度中较大的值。
import type { LatLng } from '../engine/geo.ts';

export interface Fix {
  at: LatLng;
  /** 定位精度（米，68% 置信半径） */
  accuracy: number;
  time: number;
}

export class LocationWatcher {
  private id: number | null = null;
  latest: Fix | null = null;
  error: string | null = null;

  start(onFix?: (f: Fix) => void): boolean {
    if (!('geolocation' in navigator)) {
      this.error = '当前浏览器不支持定位';
      return false;
    }
    this.id = navigator.geolocation.watchPosition(
      (p) => {
        this.latest = { at: { lat: p.coords.latitude, lng: p.coords.longitude }, accuracy: p.coords.accuracy, time: p.timestamp };
        this.error = null;
        onFix?.(this.latest);
      },
      (e) => {
        this.error = e.code === e.PERMISSION_DENIED ? '没有定位权限' : '暂时无法定位';
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 },
    );
    return true;
  }

  stop(): void {
    if (this.id !== null) navigator.geolocation.clearWatch(this.id);
    this.id = null;
  }
}
