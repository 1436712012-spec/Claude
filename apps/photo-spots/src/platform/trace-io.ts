// 现场记录的压缩与导出。灰度帧之间变化小，gzip 后通常只剩三分之一左右。
// 导出优先用系统分享（手机上可以直接存到「文件」或发给开发者），不支持时退回下载。
// 分享和下载都必须由用户点击触发，所以压缩在停止记录时就做完，点击时直接交出文件。

/** gzip 压缩；浏览器不支持 CompressionStream 时原样返回（读取时按魔数判断） */
export async function gzip(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined') return bytes;
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export interface TraceFile {
  name: string;
  blob: Blob;
  seconds: number;
  frames: number;
}

/** 交给用户：能分享就分享（同步发起，保住点击带来的授权），否则下载 */
export function deliverFile(file: TraceFile): 'shared' | 'downloaded' {
  return deliverFiles([file]);
}

/** 多个文件一次交出：分享面板里一次选好去处；退回下载时逐个触发，浏览器可能会询问是否允许下载多个文件 */
export function deliverFiles(files: { name: string; blob: Blob }[]): 'shared' | 'downloaded' {
  const list = files.map((f) => new File([f.blob], f.name, { type: 'application/octet-stream' }));
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: list })) {
    void nav.share({ files: list, title: files[0].name }).catch(() => undefined);
    return 'shared';
  }
  for (const f of files) {
    const url = URL.createObjectURL(f.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = f.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return 'downloaded';
}

export function formatSize(bytes: number): string {
  return bytes >= 1 << 20 ? `${(bytes / (1 << 20)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
