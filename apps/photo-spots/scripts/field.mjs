// 真机实测用的本地服务：npm run field
// 手机浏览器只在 HTTPS 下开放摄像头和方向传感器，所以这里用自签名证书在局域网里提供 HTTPS，不需要部署到公网。
// 证书与私钥只留在本机的 .cert/（已被 git 忽略）；手机第一次打开会提示证书不受信任，选择继续访问即可。
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DIR = join(ROOT, '.cert');
const [KEY, CERT, HOSTS] = ['key.pem', 'cert.pem', 'hosts.txt'].map((f) => join(DIR, f));
const PORT = Number(process.env.PORT ?? 5443);
const DAYS = 30;

const ips = Object.values(networkInterfaces())
  .flat()
  .filter((n) => n && n.family === 'IPv4' && !n.internal)
  .map((n) => n.address);

if (!existsSync(join(ROOT, 'public/models'))) {
  console.error('还没有人体检测模型，请先运行 npm run assets');
  process.exit(1);
}

/** 换了网络（地址变了）或快过期时重新生成：证书里写的地址必须与手机访问的一致 */
function ensureCert() {
  const want = ips.join(',');
  const fresh = existsSync(CERT) && existsSync(KEY) && existsSync(HOSTS) && readFileSync(HOSTS, 'utf8') === want && Date.now() - statSync(CERT).mtimeMs < (DAYS - 2) * 864e5;
  if (fresh) return;
  mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const san = ['DNS:localhost', 'IP:127.0.0.1', ...ips.map((ip) => `IP:${ip}`)].join(',');
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', String(DAYS), '-subj', '/CN=photo-spots field', '-addext', `subjectAltName=${san}`, '-addext', 'extendedKeyUsage=serverAuth', '-keyout', KEY, '-out', CERT], { stdio: 'pipe' });
  } catch (e) {
    console.error(e.code === 'ENOENT' ? '找不到 openssl。Windows 可以用 Git Bash 运行（自带 openssl）。' : `生成证书失败：${e.stderr ?? e.message}`);
    process.exit(1);
  }
  writeFileSync(HOSTS, want);
}

ensureCert();
const server = await createServer({ root: ROOT, server: { host: true, port: PORT, strictPort: true, https: { key: readFileSync(KEY), cert: readFileSync(CERT) } } });
await server.listen();
console.log('\n真机实测：手机与这台电脑连同一个 Wi-Fi，用浏览器打开（提示证书不受信任时选择继续访问）\n');
for (const ip of ips) console.log(`  https://${ip}:${PORT}/#/field`);
if (!ips.length) console.log('  没有找到局域网地址，请先连接 Wi-Fi');
console.log(`\n安卓手机用 USB 连接时也可以：adb reverse tcp:${PORT} tcp:${PORT}，然后打开 https://localhost:${PORT}/#/field\n按 Ctrl+C 结束。`);
