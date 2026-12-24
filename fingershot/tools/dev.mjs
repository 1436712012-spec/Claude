/** npm run dev → http://127.0.0.1:5173  (rebuilds on every reload) */
import { serve } from './serve.mjs'; import { HEAD, app, plain, sizes } from './pack.mjs';
const routes = { '/': HEAD({ body: '<script src="/app.js"></script>' }) }, lay = async () => { const F = await plain(); for (const [n, b] of Object.entries(F)) routes[`/assets/${n}`] = b; return F; };
await lay(); routes['/app.js'] = async () => Buffer.from(await app(sizes(await lay())));
const s = await serve({ port: Number(process.env.PORT ?? 5173), routes }); console.log('弹指破夜 →', s.url);
