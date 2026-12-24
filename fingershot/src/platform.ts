/** The few things that differ between a page on claude.ai and a file opened by double click. */
interface Host { use(name: string): Promise<any> }
const host = (window as unknown as { claude?: Host }).claude;
/** true inside the sandbox of claude.ai, where saving files and using the camera go through the platform */
export const hosted = !!host?.use;
const downloads = hosted ? host!.use('downloads').catch(() => null) : null;

/** call it from a click; false when the player declined or nothing can be saved here */
export async function save(file: Blob, filename: string): Promise<boolean> {
  if (hosted) { const d = await downloads; if (!d) return false; try { await d.save({ filename, data: file }); return true; } catch { return false; } }
  const url = URL.createObjectURL(file), a = Object.assign(document.createElement('a'), { href: url, download: filename }); a.click(); setTimeout(() => URL.revokeObjectURL(url), 20000); return true;
}

/** claude.ai reloads the page once after the camera was allowed: remember that somebody was on the way in */
const KEY = 'poye.light';
export const errand = {
  begin(onward: boolean) { if (hosted) try { sessionStorage.setItem(KEY, `${Date.now()} ${onward ? 'on' : 'anew'}`); } catch { /* nothing to remember with */ } },
  end() { try { sessionStorage.removeItem(KEY); } catch { /* same */ } },
  /** the page was reloaded in the middle of it; anew: the player wanted a new night, not the one that was kept */
  ...(() => { try { const [t, how] = (sessionStorage.getItem(KEY) ?? '0').split(' '); sessionStorage.removeItem(KEY); return { pending: Number(t) > 0 && Date.now() - Number(t) < 120000, anew: how === 'anew' }; } catch { return { pending: false, anew: false }; } })(),
};

export const canFill = () => !!document.fullscreenEnabled;
export const fill = () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); else void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); };
