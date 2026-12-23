// 最终合成：无字底片 + 光层（滤色）+ 文字层（覆盖），补黑边到 1920×1080，合入混音。
// node tools/finish.mjs [out=out/万灯长明.mp4] [crf=17] [cap=24] [preset=slow] [from=0 to=2610] [jobs=4]   成片：按剪辑点切块并行编码，再无损拼接
// 新片：PAGE=war OUT=out/war node tools/finish.mjs
// node tools/finish.mjs still=470,562 dir=/tmp                                                          抽帧审片
import fs from 'fs'; import path from 'path'; import { spawn, spawnSync } from 'child_process'; import { root } from './browser.mjs';
const A = Object.fromEntries(process.argv.slice(2).map(a => a.split('='))), WAR = process.env.PAGE === 'war', F = path.join(root, process.env.OUT || 'out/final'), DUR = WAR ? 1760 : 2610, segs = fs.readdirSync(path.join(F, 'seg')).filter(f => /^\d+\.mkv$/.test(f)).sort();
const base = ['-hide_banner', '-loglevel', 'error', '-y'], run = a => { const r = spawnSync('ffmpeg', [...base, ...a], { stdio: 'inherit' }); if (r.status) process.exit(1); };
const go = a => new Promise((ok, no) => spawn('ffmpeg', [...base, ...a], { stdio: 'inherit' }).on('close', c => c ? no(new Error('ffmpeg 退出码 ' + c)) : ok()));
const count = f => +spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', f]).stdout.toString().replace(/\D/g, '');
const start = f => +f.slice(0, 5), n5 = n => String(n).padStart(5, '0'), BT = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
// 光层是透明底的加法光，先压到黑底，再用滤色叠到底片上
const comp = 'color=black:s=1920x804:r=24,format=gbrp[k];[k][1:v]overlay=format=gbrp:shortest=1[g];[0:v]scale=1920:804:flags=bicubic:in_color_matrix=bt709:in_range=tv,format=gbrp,settb=1/24,setpts=N[p];[p][g]blend=all_mode=screen:shortest=1[l];[l][2:v]overlay=format=gbrp:shortest=1,pad=1920:1080:0:138:black';
// 「玩家自制概念 CG · 非实机画面」：写在下黑边里，片头与片尾各出现一次（时间窗必须整段落在同一块里）
const LABEL = WAR ? [[.5, 4.6], [68.4, 72.6]] : [[.5, 4.6], [104.1, 108.2]], label = (o, end) => { const w = LABEL.filter(([a, b]) => a >= o && b <= end)[0]; if (!w) return '[m]null'; const [a, b] = w.map(x => x - o); return `[3:v]format=rgba,fade=t=in:st=${a.toFixed(3)}:d=0.5:alpha=1,fade=t=out:st=${(b - .5).toFixed(3)}:d=0.5:alpha=1[f];[m][f]overlay=0:942:format=gbrp:shortest=1:enable='between(t,${a.toFixed(3)},${b.toFixed(3)})'`; };
async function chunk(a, b, out) {
  const use = segs.filter(f => start(f) >= a && start(f) < b), list = path.join(F, `list-${a}.txt`); if (!use.length || start(use[0]) !== a) throw new Error('缺底片：' + a); fs.writeFileSync(list, use.map(f => `file '${path.join(F, 'seg', f)}'`).join('\n')); const seq = d => ['-framerate', '24', '-start_number', String(a), '-i', path.join(F, d, '%05d.png')];
  await go(['-f', 'concat', '-safe', '0', '-i', list, ...seq('glow'), ...seq('text'), '-loop', '1', '-framerate', '24', '-i', path.join(F, 'label.png'), '-filter_complex', comp + '[m];' + label(a / 24, b / 24) + ',scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]', '-map', '[v]', '-frames:v', String(b - a), '-c:v', 'libx264', '-threads', '2', '-preset', A.preset || 'slow', '-tune', 'film', '-crf', A.crf || '17', '-maxrate', (A.cap || 24) + 'M', '-bufsize', (A.cap || 24) * 1.5 + 'M', '-profile:v', 'high', '-level', '4.2', '-g', '48', '-flags', '+cgop', '-video_track_timescale', '24000', ...BT, out]);
  const n = count(out); if (n !== b - a) throw new Error(`${path.basename(out)} 应有 ${b - a} 帧，实得 ${n}`); console.log(`  ${a}–${b} 完成，${(fs.statSync(out).size / 1e6).toFixed(1)} MB`);
}
if (A.still) for (const n of A.still.split(',').map(Number)) {
  const s = segs.filter(f => start(f) <= n).pop(), out = path.join(A.dir || F, `still-${n5(n)}.${A.ext || 'jpg'}`); run(['-ss', String((n - start(s)) / 24 + .001), '-i', path.join(F, 'seg', s), '-i', path.join(F, 'glow', n5(n) + '.png'), '-i', path.join(F, 'text', n5(n) + '.png'), '-filter_complex', comp + ',format=rgb24[v]', '-map', '[v]', '-frames:v', '1', '-q:v', '1', '-pix_fmt', A.ext === 'png' ? 'rgb24' : 'yuvj444p', out]); console.log(out);
} else {
  const T0 = Date.now(), from = +(A.from || 0), to = +(A.to || DUR), J = +(A.jobs || 4), out = path.resolve(root, A.out || (WAR ? 'out/永不过时.mp4' : 'out/万灯长明.mp4')), dir = fs.mkdtempSync(path.join(F, 'cut-')), cuts = (WAR ? [160, 280, 360, 480, 520, 560, 600, 680, 740, 800, 840, 880, 960, 1000, 1040, 1080, 1120, 1160, 1200, 1400, 1560] : JSON.parse(fs.readFileSync(path.join(root, 'audio/events.json'))).shots.map(s => s[1])).filter(n => n > from && n < to && n <= 2450);
  const at = [from]; for (let i = 1; i < J; i++) { const w = from + (to - from) * i / J, c = cuts.filter(n => n > at[at.length - 1]).sort((p, q) => Math.abs(p - w) - Math.abs(q - w))[0]; if (c) at.push(c); } at.push(to); // 每块从镜头切换处开始
  const parts = at.slice(0, -1).map((a, i) => [a, at[i + 1], path.join(dir, n5(a) + '.mp4')]); await Promise.all(parts.map(p => chunk(...p))); const list = path.join(dir, 'list.txt'); fs.writeFileSync(list, parts.map(p => `file '${p[2]}'`).join('\n'));
  run(['-f', 'concat', '-safe', '0', '-i', list, '-ss', String(from / 24), '-t', String((to - from) / 24), '-i', path.join(root, WAR ? 'out/war/mix.wav' : 'out/mix.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', 'volume=-1.2dB', '-c:a', 'aac', '-b:a', '320k', '-video_track_timescale', '24000', ...BT, '-movflags', '+faststart', out]);
  const n = count(out); if (n !== to - from) throw new Error('总帧数不对：' + n); fs.rmSync(dir, { recursive: true }); console.log(`${out}  ${n} 帧  ${(fs.statSync(out).size / 1e6).toFixed(1)} MB  用时 ${Math.round((Date.now() - T0) / 1000)}s`);
}
