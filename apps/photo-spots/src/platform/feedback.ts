// 语音、震动与快门声。拍照时人的视线在取景框和同伴之间来回切换，语音和震动让 TA 不必一直盯着提示文字。
const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, v: string) {
    try {
      localStorage.setItem(key, v);
    } catch {
      /* 隐私模式下写不进去也无妨 */
    }
  },
};

export class Feedback {
  voice = store.get('photo-spots.voice') !== 'off';
  private zhVoice: SpeechSynthesisVoice | null = null;
  private audio: AudioContext | null = null;
  /** 最近一次播报，测试与无语音环境下界面可展示 */
  lastSpoken = '';

  constructor() {
    if ('speechSynthesis' in window) {
      const pick = () => {
        this.zhVoice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('zh')) ?? null;
      };
      pick();
      speechSynthesis.addEventListener?.('voiceschanged', pick);
    }
  }

  setVoice(on: boolean): void {
    this.voice = on;
    store.set('photo-spots.voice', on ? 'on' : 'off');
    if (!on && 'speechSynthesis' in window) speechSynthesis.cancel();
  }

  speak(text: string): void {
    this.lastSpoken = text;
    if (!this.voice || !('speechSynthesis' in window)) return;
    // 新指令打断旧指令：念完过时的「向右转」再念「停」，人早就转过头了
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    if (this.zhVoice) u.voice = this.zhVoice;
    u.rate = 1.1;
    speechSynthesis.speak(u);
  }

  vibrate(pattern: number | number[]): void {
    navigator.vibrate?.(pattern);
  }

  /** 用 WebAudio 合成一声机械快门：一段很短的滤波噪声，两次，模拟前后帘 */
  shutter(): void {
    try {
      this.audio ??= new AudioContext();
      const ctx = this.audio;
      const len = Math.floor(ctx.sampleRate * 0.03);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      for (const delay of [0, 0.07]) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = delay ? 2400 : 1800;
        const g = ctx.createGain();
        g.gain.value = 0.5;
        src.connect(f).connect(g).connect(ctx.destination);
        src.start(ctx.currentTime + delay);
      }
    } catch {
      /* 不支持 WebAudio 时静默 */
    }
  }

  /** 进入「可以拍」状态时的提示音：两个上行的音 */
  chime(): void {
    try {
      this.audio ??= new AudioContext();
      const ctx = this.audio;
      [660, 990].forEach((freq, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = freq;
        o.type = 'sine';
        const t = ctx.currentTime + i * 0.09;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.18, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        o.connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + 0.3);
      });
    } catch {
      /* 静默 */
    }
  }
}
