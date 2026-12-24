/** npm run dev → http://127.0.0.1:5173  (rebuilds on every reload) */
import { serve } from './serve.mjs'; import { HEAD, app, packs } from './pack.mjs';
let P = await packs(); const routes = { '/': HEAD({ body: '<script src="/app.js"></script>' }), '/app.js': async () => { P = await packs(); for (const [n, b] of Object.entries(P)) routes[`/assets/${n}.bin`] = b; return Buffer.from(await app(P)); } }; for (const [n, b] of Object.entries(P)) routes[`/assets/${n}.bin`] = b;
const s = await serve({ port: Number(process.env.PORT ?? 5173), routes }); console.log('弹指破夜 →', s.url);
